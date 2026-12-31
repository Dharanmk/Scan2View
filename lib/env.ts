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

const rateLimitWindow = z.preprocess(
  emptyAsUnset,
  positiveInteger(24 * 60 * 60).default(60 * 60),
);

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
  STORAGE_DRIVER: z.preprocess(
    emptyAsUnset,
    z.enum(["local", "s3"], { error: 'must be "local" or "s3"' }).default("local"),
  ),
  STORAGE_LOCAL_DIR: z
    .string()
    .min(1, { error: "must not be empty" })
    .default(DEFAULT_STORAGE_LOCAL_DIR),
  UPLOAD_RATE_LIMIT_MAX: z.preprocess(emptyAsUnset, positiveInteger(100_000).default(20)),
  UPLOAD_RATE_LIMIT_WINDOW_SECONDS: rateLimitWindow,
  DOWNLOAD_RATE_LIMIT_MAX: z.preprocess(emptyAsUnset, positiveInteger(100_000).default(300)),
  DOWNLOAD_RATE_LIMIT_WINDOW_SECONDS: rateLimitWindow,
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

const requiredText = z.preprocess(emptyAsUnset, z.string({ error: "is required" }));

const s3Schema = z.object({
  S3_BUCKET: requiredText.pipe(
    z.string().regex(/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/, { error: "must be a valid bucket name" }),
  ),
  S3_REGION: requiredText,
  /** Unset for AWS, which has its own address for each region. */
  S3_ENDPOINT: z.preprocess(
    emptyAsUnset,
    z
      .string()
      .refine(isBareOrigin, {
        error: "must be an origin such as https://example.com, without the bucket name",
        abort: true,
      })
      .refine(isSecureOrLocal, { error: "must use https (http is allowed for localhost only)" })
      .optional(),
  ),
  S3_ACCESS_KEY_ID: requiredText,
  S3_SECRET_ACCESS_KEY: requiredText,
});

export type S3Settings = z.infer<typeof s3Schema>;
/** `s3` is set only when that driver is selected. */
export type Env = z.infer<typeof envSchema> & { s3: S3Settings | null };

type Variables = Record<string, string | undefined>;

/** Error messages name the variable, never its value. */
function invalidVariables(issues: z.core.$ZodIssue[], prefix = ""): Error {
  const details = issues
    .map((issue) => `  - ${prefix}${issue.path.join(".")} ${issue.message}`)
    .join("\n");
  return new Error(
    `Invalid environment variables:\n${details}\nSee .env.example for the expected values.`,
  );
}

/** The prefix is only used in error messages. */
export function parseS3Settings(source: Variables, prefix = ""): S3Settings {
  const result = s3Schema.safeParse(source);
  if (!result.success) throw invalidVariables(result.error.issues, prefix);
  return result.data;
}

/** Validates raw variables, including those of the selected storage driver. */
export function parseEnv(source: Variables): Env {
  const base = envSchema.safeParse(source);
  const s3 = source.STORAGE_DRIVER === "s3" ? s3Schema.safeParse(source) : null;
  if (base.success && (!s3 || s3.success)) return { ...base.data, s3: s3?.data ?? null };
  throw invalidVariables([...(base.error?.issues ?? []), ...(s3?.error?.issues ?? [])]);
}

let cached: Env | undefined;

/** Server-only. Read lazily so that `next build` does not need runtime secrets. */
export function getEnv(): Env {
  cached ??= parseEnv(process.env);
  return cached;
}
