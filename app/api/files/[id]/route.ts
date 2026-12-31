import { z } from "zod";
import { deleteFile, findReadableFile } from "@/lib/files/service";
import { apiError } from "@/lib/http/api-error";
import { fileResponse } from "@/lib/http/file-response";
import { enforceDownloadLimit } from "@/lib/rate-limit/upload-limit";
import { getStorage } from "@/lib/storage";

const EXPIRED = "This file has expired or does not exist.";
const tokenSchema = z.string().min(1).max(128);

export async function GET(
  request: Request,
  { params }: RouteContext<"/api/files/[id]">,
): Promise<Response> {
  try {
    // Before the lookup, so requests for unknown files count too.
    const refusal = await enforceDownloadLimit(request.headers);
    if (refusal) return refusal;

    // Drafts need their token. It travels in a header because URLs end up in
    // logs and browser history.
    const draftToken = tokenSchema.safeParse(request.headers.get("x-draft-token")).data;
    const file = await findReadableFile((await params).id, draftToken);
    const content = file && (await getStorage().get(file.storageKey));
    if (!content) return apiError(404, EXPIRED);

    const { originalName: name, mimeType, sizeBytes } = file;
    return fileResponse(content, { name, mimeType, sizeBytes });
  } catch (error) {
    console.error("Download failed", error);
    return apiError(500, "The file could not be loaded. Try again in a few minutes.");
  }
}

export async function DELETE(
  request: Request,
  { params }: RouteContext<"/api/files/[id]">,
): Promise<Response> {
  const token = tokenSchema.safeParse(request.headers.get("x-delete-token"));
  if (!token.success) return apiError(400, "The delete token is missing or not valid.");

  try {
    const outcome = await deleteFile((await params).id, token.data);
    if (outcome === "not-found") return apiError(404, EXPIRED);
    return new Response(null, { status: 204 });
  } catch (error) {
    console.error("Delete failed", error);
    return apiError(500, "The file could not be deleted. Try again in a few minutes.");
  }
}
