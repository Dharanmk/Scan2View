import { parseS3Settings, type S3Settings } from "@/lib/env";

type Variables = Record<string, string | undefined>;

const PREFIX = "TEST_";
const NAMES = [
  "S3_BUCKET",
  "S3_REGION",
  "S3_ENDPOINT",
  "S3_ACCESS_KEY_ID",
  "S3_SECRET_ACCESS_KEY",
] as const;

/**
 * The bucket for integration tests, or null when none is configured. Refuses
 * anything that could be the real bucket. `app` holds the app's own settings.
 */
export function readTestBucket(test: Variables, app: Variables): S3Settings | null {
  const values = Object.fromEntries(NAMES.map((name) => [name, test[PREFIX + name]]));
  if (Object.values(values).every((value) => !value)) return null;

  const settings = parseS3Settings(values, PREFIX);
  if (!settings.S3_BUCKET.endsWith("-test")) {
    throw new Error('Integration tests refuse to run: TEST_S3_BUCKET must end in "-test".');
  }
  if (settings.S3_BUCKET === app.S3_BUCKET) {
    throw new Error("Integration tests refuse to run: TEST_S3_BUCKET is the app's own bucket.");
  }
  return settings;
}
