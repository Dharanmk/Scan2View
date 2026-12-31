import { z } from "zod";

export const DEFAULT_DATABASE_URL = "file:./data/scan2view.db";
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
    .string()
    .startsWith("file:", { error: "must start with file: (SQLite)" })
    .default(DEFAULT_DATABASE_URL),
  STORAGE_LOCAL_DIR: z
    .string()
    .min(1, { error: "must not be empty" })
    .default(DEFAULT_STORAGE_LOCAL_DIR),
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
