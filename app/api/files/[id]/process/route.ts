import { processDraft } from "@/lib/files/drafts";
import { apiError } from "@/lib/http/api-error";
import { readJson } from "@/lib/http/json-body";
import { ImageProcessingError } from "@/lib/processing/image";
import { QueueFullError } from "@/lib/processing/queue";
import { enforceProcessingLimit } from "@/lib/rate-limit/upload-limit";
import { processRequestSchema } from "@/lib/validation/upload-request";

export async function POST(
  request: Request,
  { params }: RouteContext<"/api/files/[id]/process">,
): Promise<Response> {
  try {
    const refusal = await enforceProcessingLimit(request.headers);
    if (refusal) return refusal;

    const parsed = processRequestSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return apiError(400, parsed.error.issues[0]?.message ?? "The request is not valid.");
    }

    const token = request.headers.get("x-draft-token") ?? "";
    const result = await processDraft((await params).id, token, parsed.data);
    if (!result) return apiError(404, "This upload has expired or does not exist.");
    return Response.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof ImageProcessingError) return apiError(422, error.message);
    if (error instanceof QueueFullError) {
      return apiError(503, "The server is busy. Try again in a moment.", { "Retry-After": "10" });
    }
    console.error("Processing failed", error);
    return apiError(500, "The image could not be processed. Try again in a few minutes.");
  }
}
