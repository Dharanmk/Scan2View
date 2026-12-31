import { processDraft, readProcessedImage } from "@/lib/files/drafts";
import { apiError } from "@/lib/http/api-error";
import { fileResponse } from "@/lib/http/file-response";
import { readJson } from "@/lib/http/json-body";
import { ImageProcessingError } from "@/lib/processing/image";
import { QueueFullError } from "@/lib/processing/queue";
import { enforceDownloadLimit, enforceProcessingLimit } from "@/lib/rate-limit/upload-limit";
import { processRequestSchema } from "@/lib/validation/upload-request";

const NOT_FOUND = "This upload has expired or does not exist.";

/** Returns the processed copy for the uploader's preview. Changes nothing. */
export async function GET(
  request: Request,
  { params }: RouteContext<"/api/files/[id]/process">,
): Promise<Response> {
  try {
    const refusal = await enforceDownloadLimit(request.headers);
    if (refusal) return refusal;

    const token = request.headers.get("x-draft-token") ?? "";
    const image = await readProcessedImage((await params).id, token);
    return image ? fileResponse(image.content, image) : apiError(404, NOT_FOUND);
  } catch (error) {
    console.error("Reading the processed image failed", error);
    return apiError(500, "The image could not be loaded. Try again in a few minutes.");
  }
}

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
    if (!result) return apiError(404, NOT_FOUND);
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
