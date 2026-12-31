import { existsSync } from "node:fs";

/**
 * For code that runs outside Next.js, which loads these files itself. Same
 * precedence: real variables, then .env.local, then .env.
 */
export function loadEnvFiles() {
  for (const file of [".env.local", ".env"]) {
    if (existsSync(file)) process.loadEnvFile(file);
  }
}
