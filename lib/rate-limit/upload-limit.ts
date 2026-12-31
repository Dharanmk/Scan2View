import { getEnv } from "@/lib/env";
import { apiError } from "@/lib/http/api-error";
import { clientIpFromHeaders } from "@/lib/rate-limit/client-ip";
import { MemoryRateLimitStore } from "@/lib/rate-limit/memory-store";
import type { RateLimitStore } from "@/lib/rate-limit/types";

// Kept on globalThis so development reloads do not forget the counts.
const globalStore = globalThis as typeof globalThis & { uploadLimits?: RateLimitStore };

/** Changing settings and recalculating is normal, so it gets a higher limit. */
const PROCESSING_ATTEMPTS_PER_UPLOAD = 5;

function getStore(): RateLimitStore {
  globalStore.uploadLimits ??= new MemoryRateLimitStore();
  return globalStore.uploadLimits;
}

function describeWait(seconds: number): string {
  const minutes = Math.ceil(seconds / 60);
  return minutes === 1 ? "1 minute" : `${minutes} minutes`;
}

async function enforceLimit(
  headers: Headers,
  scope: "upload" | "process",
  max: number,
  message: string,
): Promise<Response | null> {
  const env = getEnv();
  // Requests without a trustworthy address share one limit, so omitting or
  // forging the header can never be a way around it.
  const client = clientIpFromHeaders(headers, env.TRUSTED_CLIENT_IP_HEADER) ?? "unknown";
  const window = await getStore().increment(
    `${scope}:${client}`,
    env.UPLOAD_RATE_LIMIT_WINDOW_SECONDS * 1000,
  );
  if (window.count <= max) return null;

  const retryAfter = Math.max(1, Math.ceil((window.resetsAt - Date.now()) / 1000));
  return apiError(429, `${message} Try again in ${describeWait(retryAfter)}.`, {
    "Retry-After": String(retryAfter),
  });
}

/** Counts one upload attempt. Returns the 429 response to send, or null to continue. */
export function enforceUploadLimit(headers: Headers): Promise<Response | null> {
  return enforceLimit(headers, "upload", getEnv().UPLOAD_RATE_LIMIT_MAX, "Too many uploads.");
}

/** Like enforceUploadLimit, for image processing. */
export function enforceProcessingLimit(headers: Headers): Promise<Response | null> {
  const max = getEnv().UPLOAD_RATE_LIMIT_MAX * PROCESSING_ATTEMPTS_PER_UPLOAD;
  return enforceLimit(headers, "process", max, "Too many size calculations.");
}
