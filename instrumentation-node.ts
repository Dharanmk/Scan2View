import { getEnv } from "@/lib/env";

/**
 * Next.js only logs errors thrown during instrumentation and then answers every
 * request with a 500, so exit explicitly when the configuration is invalid.
 */
export function validateEnvOrExit() {
  try {
    const env = getEnv();
    if (process.env.NODE_ENV === "production" && !env.TRUSTED_CLIENT_IP_HEADER) {
      console.warn(
        "TRUSTED_CLIENT_IP_HEADER is not set, so all visitors share one upload and one download limit. See .env.example.",
      );
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
