import type { UploadResult } from "@/lib/files/types";
import type { ApiErrorBody } from "@/lib/http/api-error";
import type { RetentionDays } from "@/lib/validation/upload-policy";

const NETWORK_ERROR = "The connection was interrupted. Check your network and try again.";
const UNKNOWN_ERROR = "Something went wrong. Try again in a few minutes.";

function errorMessage(responseText: string): string {
  try {
    return (JSON.parse(responseText) as Partial<ApiErrorBody>).error ?? UNKNOWN_ERROR;
  } catch {
    return UNKNOWN_ERROR;
  }
}

/** Uses XMLHttpRequest because fetch cannot report upload progress. */
export function uploadFile(
  file: File,
  retentionDays: RetentionDays,
  onProgress: (percent: number) => void,
): Promise<UploadResult> {
  const body = new FormData();
  body.set("file", file);
  body.set("retentionDays", String(retentionDays));

  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onload = () => {
      if (request.status === 201) resolve(JSON.parse(request.responseText) as UploadResult);
      else reject(new Error(errorMessage(request.responseText)));
    };
    request.onerror = () => reject(new Error(NETWORK_ERROR));
    request.open("POST", "/api/files");
    request.send(body);
  });
}

export async function deleteUploadedFile(id: string, token: string): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`/api/files/${id}`, {
      method: "DELETE",
      headers: { "x-delete-token": token },
    });
  } catch {
    throw new Error(NETWORK_ERROR);
  }
  if (!response.ok) throw new Error(errorMessage(await response.text()));
}
