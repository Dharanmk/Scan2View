import { limitBody } from "@/lib/http/form-data";

const MAX_JSON_BYTES = 10 * 1024;

/** Returns undefined for a missing, oversized, or malformed body, for zod to reject. */
export async function readJson(request: Request): Promise<unknown> {
  if (!request.body) return undefined;
  try {
    return await new Response(limitBody(request.body, MAX_JSON_BYTES)).json();
  } catch {
    return undefined;
  }
}
