import { getEnv } from "@/lib/env";
import { apiError } from "@/lib/http/api-error";
import { clientIpFromHeaders } from "@/lib/rate-limit/client-ip";
import { MemoryRateLimitStore } from "@/lib/rate-limit/memory-store";
import type { RateLimitStore } from "@/lib/rate-limit/types";

// Kept on globalThis so development reloads do not forget the counts.
const globalStore = globalThis as typeof globalThis & {
  uploadLimits?: RateLimitStore;
  downloadLimits?: RateLimitStore;
};

type Scope = "upload" | "process" | "download";

/** Changing settings and recalculating is normal, so it gets a higher limit. */
const PROCESSING_ATTEMPTS_PER_UPLOAD = 5;

/**
 * Downloads are counted separately. A full memory store drops its oldest
 * entries, so many downloads could otherwise make it forget upload counts.
 */
function getStore(scope: Scope): RateLimitStore {
  if (scope === "download") {
    globalStore.downloadLimits ??= new MemoryRateLimitStore();
    return globalStore.downloadLimits;
  }
  globalStore.uploadLimits ??= new MemoryRateLimitStore();
  return globalStore.uploadLimits;
}

function describeWait(seconds: number): string {
  const minutes = Math.ceil(seconds / 60);
  return minutes === 1 ? "1 minute" : `${minutes} minutes`;
}

async function enforceLimit(
  headers: Headers,
  scope: Scope,
  { max, windowSeconds }: { max: number; windowSeconds: number },
  message: string,
): Promise<Response | null> {
  // Requests without a trustworthy address share one limit, so omitting or
  // forging the header can never be a way around it.
  const client = clientIpFromHeaders(headers, getEnv().TRUSTED_CLIENT_IP_HEADER) ?? "unknown";
  const window = await getStore(scope).increment(`${scope}:${client}`, windowSeconds * 1000);
  if (window.count <= max) return null;

  const retryAfter = Math.max(1, Math.ceil((window.resetsAt - Date.now()) / 1000));
  return apiError(429, `${message} Try again in ${describeWait(retryAfter)}.`, {
    "Retry-After": String(retryAfter),
  });
}

/** Counts one upload attempt. Returns the 429 response to send, or null to continue. */
export function enforceUploadLimit(headers: Headers): Promise<Response | null> {
  const { UPLOAD_RATE_LIMIT_MAX: max, UPLOAD_RATE_LIMIT_WINDOW_SECONDS: windowSeconds } = getEnv();
  return enforceLimit(headers, "upload", { max, windowSeconds }, "Too many uploads.");
}

/** Like enforceUploadLimit, for image processing. */
export function enforceProcessingLimit(headers: Headers): Promise<Response | null> {
  const { UPLOAD_RATE_LIMIT_MAX, UPLOAD_RATE_LIMIT_WINDOW_SECONDS: windowSeconds } = getEnv();
  const max = UPLOAD_RATE_LIMIT_MAX * PROCESSING_ATTEMPTS_PER_UPLOAD;
  return enforceLimit(headers, "process", { max, windowSeconds }, "Too many size calculations.");
}

/** Like enforceUploadLimit, for reading files. Opening a preview counts as one download. */
export function enforceDownloadLimit(headers: Headers): Promise<Response | null> {
  const { DOWNLOAD_RATE_LIMIT_MAX: max, DOWNLOAD_RATE_LIMIT_WINDOW_SECONDS: windowSeconds } =
    getEnv();
  return enforceLimit(headers, "download", { max, windowSeconds }, "Too many downloads.");
}
