import { getEnv } from "@/lib/env";

/**
 * Next.js only logs errors thrown during instrumentation and then answers every
 * request with a 500, so exit explicitly when the configuration is invalid.
 */
export function validateEnvOrExit() {
  try {
    getEnv();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}
