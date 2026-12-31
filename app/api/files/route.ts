import { createDraft } from "@/lib/files/drafts";
import { apiError } from "@/lib/http/api-error";
import { BodyTooLargeError, InvalidFormDataError, readFormData } from "@/lib/http/form-data";
import { enforceUploadLimit } from "@/lib/rate-limit/upload-limit";
import { checkFileContent } from "@/lib/validation/file-content";
import { formatFromFileName } from "@/lib/validation/file-formats";
import { MAX_UPLOAD_BYTES, MAX_UPLOAD_MB, precheckFile } from "@/lib/validation/upload-policy";
import { sanitizeFileName, uploadRequestSchema } from "@/lib/validation/upload-request";

/** Room for multipart boundaries and the other fields around the file. */
const FORM_OVERHEAD_BYTES = 64 * 1024;

/** Stores the upload as a draft. It becomes public through /api/files/[id]/publish. */
export async function POST(request: Request): Promise<Response> {
  try {
    // Before the body is read, so refused uploads cost almost nothing.
    const refusal = await enforceUploadLimit(request.headers);
    if (refusal) return refusal;

    const formData = await readFormData(request, MAX_UPLOAD_BYTES + FORM_OVERHEAD_BYTES);
    const parsed = uploadRequestSchema.safeParse(Object.fromEntries(formData));
    if (!parsed.success) {
      return apiError(400, parsed.error.issues[0]?.message ?? "The request is not valid.");
    }

    const { file } = parsed.data;
    const name = sanitizeFileName(file.name);
    const problem = precheckFile({ name, size: file.size });
    if (problem) {
      const status = !formatFromFileName(name) ? 415 : file.size === 0 ? 400 : 413;
      return apiError(status, problem);
    }

    const content = new Uint8Array(await file.arrayBuffer());
    const check = checkFileContent(name, content);
    if (!check.ok) return apiError(415, check.message);

    const draft = await createDraft({ name, mimeType: check.mimeType, content });
    return Response.json(draft, { status: 201, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof BodyTooLargeError) {
      return apiError(413, `This file is larger than ${MAX_UPLOAD_MB} MB. Choose a smaller file.`);
    }
    if (error instanceof InvalidFormDataError) {
      return apiError(400, "The upload was incomplete or not valid. Try again.");
    }
    console.error("Upload failed", error);
    return apiError(500, "The file could not be saved. Try again in a few minutes.");
  }
}
