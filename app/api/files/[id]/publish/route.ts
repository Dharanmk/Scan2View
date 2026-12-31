import { publishDraft } from "@/lib/files/drafts";
import { apiError } from "@/lib/http/api-error";
import { readJson } from "@/lib/http/json-body";
import { publishRequestSchema } from "@/lib/validation/upload-request";

export async function POST(
  request: Request,
  { params }: RouteContext<"/api/files/[id]/publish">,
): Promise<Response> {
  try {
    const parsed = publishRequestSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      return apiError(400, parsed.error.issues[0]?.message ?? "The request is not valid.");
    }

    const token = request.headers.get("x-draft-token") ?? "";
    const outcome = await publishDraft((await params).id, token, parsed.data);
    if (outcome === "not-found") {
      return apiError(404, "This upload has expired or does not exist.");
    }
    if (outcome === "not-processed") {
      return apiError(409, "The image has not been processed yet. Calculate the new size first.");
    }
    return Response.json(outcome, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Publishing failed", error);
    return apiError(500, "The QR code could not be created. Try again in a few minutes.");
  }
}
