import { z } from "zod";

const DEFAULT_STORAGE_LOCAL_DIR = "./data/uploads";

const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "[::1]"]);

function isBareOrigin(value: string): boolean {
  return URL.canParse(value) && new URL(value).origin === value;
}

function isSecureOrLocal(value: string): boolean {
  if (!URL.canParse(value)) return false;
  const { protocol, hostname } = new URL(value);
  return (
    protocol === "https:" ||
    (protocol === "http:" && LOCAL_HOSTNAMES.has(hostname))
  );
}

function isPostgresUrl(value: string): boolean {
  return URL.canParse(value) && ["postgres:", "postgresql:"].includes(new URL(value).protocol);
}

const ENCRYPTED_SSL_MODES = new Set(["require", "verify-ca", "verify-full"]);

function isEncryptedOrLocal(value: string): boolean {
  const { hostname, searchParams } = new URL(value);
  return LOCAL_HOSTNAMES.has(hostname) || ENCRYPTED_SSL_MODES.has(searchParams.get("sslmode") ?? "");
}

/** Lets optional variables be left blank in .env files. */
const emptyAsUnset = (value: unknown) => (value === "" ? undefined : value);

const positiveInteger = (max: number) =>
  z.coerce
    .number({ error: "must be a whole number" })
    .int({ error: "must be a whole number" })
    .min(1, { error: "must be at least 1" })
    .max(max, { error: `must be at most ${max}` });

// Visitors can put anything in these, and proxies often append instead of replacing.
const SPOOFABLE_IP_HEADERS = new Set(["x-forwarded-for", "forwarded"]);

const envSchema = z.object({
  APP_URL: z
    .string({ error: "is required" })
    .refine(isBareOrigin, {
      error: "must be an origin such as https://example.com, with no path or trailing slash",
      abort: true,
    })
    .refine(isSecureOrLocal, {
      error: "must use https (http is allowed for localhost only)",
    }),
  DATABASE_URL: z
    .string({ error: "is required" })
    .refine(isPostgresUrl, {
      error: "must be a PostgreSQL address such as postgres://user:password@host/database",
      abort: true,
    })
    .refine(isEncryptedOrLocal, {
      error: "must include sslmode=require or stricter (optional for localhost only)",
    }),
  STORAGE_LOCAL_DIR: z
    .string()
    .min(1, { error: "must not be empty" })
    .default(DEFAULT_STORAGE_LOCAL_DIR),
  UPLOAD_RATE_LIMIT_MAX: z.preprocess(emptyAsUnset, positiveInteger(100_000).default(20)),
  UPLOAD_RATE_LIMIT_WINDOW_SECONDS: z.preprocess(
    emptyAsUnset,
    positiveInteger(24 * 60 * 60).default(60 * 60),
  ),
  TRUSTED_CLIENT_IP_HEADER: z.preprocess(
    emptyAsUnset,
    z
      .string()
      .toLowerCase()
      .regex(/^[a-z0-9-]+$/, { error: "must be a single header name" })
      .refine((name) => !SPOOFABLE_IP_HEADERS.has(name), {
        error: "must be a header your host overwrites; X-Forwarded-For can be forged",
      })
      .optional(),
  ),
  CLEANUP_TOKEN: z.preprocess(
    emptyAsUnset,
    z.string().min(32, { error: "must be at least 32 characters" }).optional(),
  ),
});

export type Env = z.infer<typeof envSchema>;

/** Validates raw variables. Error messages name the variable, never its value. */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (result.success) return result.data;

  const details = result.error.issues
    .map((issue) => `  - ${issue.path.join(".")} ${issue.message}`)
    .join("\n");
  throw new Error(
    `Invalid environment variables:\n${details}\nSee .env.example for the expected values.`,
  );
}

let cached: Env | undefined;

/** Server-only. Read lazily so that `next build` does not need runtime secrets. */
export function getEnv(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
