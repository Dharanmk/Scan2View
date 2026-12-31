import { getEnv } from "@/lib/env";
import { apiError } from "@/lib/http/api-error";
import { clientIpFromHeaders } from "@/lib/rate-limit/client-ip";
import { MemoryRateLimitStore } from "@/lib/rate-limit/memory-store";
import type { RateLimitStore } from "@/lib/rate-limit/types";

// Kept on globalThis so development reloads do not forget the counts.
const globalStore = globalThis as typeof globalThis & { uploadLimits?: RateLimitStore };

function getStore(): RateLimitStore {
  globalStore.uploadLimits ??= new MemoryRateLimitStore();
  return globalStore.uploadLimits;
}

function describeWait(seconds: number): string {
  const minutes = Math.ceil(seconds / 60);
  return minutes === 1 ? "1 minute" : `${minutes} minutes`;
}

/** Counts one upload attempt. Returns the 429 response to send, or null to continue. */
export async function enforceUploadLimit(headers: Headers): Promise<Response | null> {
  const env = getEnv();
  // Requests without a trustworthy address share one limit, so omitting or
  // forging the header can never be a way around it.
  const client = clientIpFromHeaders(headers, env.TRUSTED_CLIENT_IP_HEADER) ?? "unknown";
  const window = await getStore().increment(
    `upload:${client}`,
    env.UPLOAD_RATE_LIMIT_WINDOW_SECONDS * 1000,
  );
  if (window.count <= env.UPLOAD_RATE_LIMIT_MAX) return null;

  const retryAfter = Math.max(1, Math.ceil((window.resetsAt - Date.now()) / 1000));
  return apiError(429, `Too many uploads. Try again in ${describeWait(retryAfter)}.`, {
    "Retry-After": String(retryAfter),
  });
}
