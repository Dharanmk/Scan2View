import type { Draft, DraftVersion, PublishedFile } from "@/lib/files/types";
import type { ApiErrorBody } from "@/lib/http/api-error";
import type { ImageOptions, ProcessResult } from "@/lib/processing/options";
import type { RetentionDays } from "@/lib/validation/upload-policy";

const NETWORK_ERROR = "The connection was interrupted. Check your network and try again.";
const UNKNOWN_ERROR = "Something went wrong. Try again in a few minutes.";

/** Carries a message for the user. The status is absent when no response arrived. */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
  }
}

function toApiError(status: number, responseText: string): ApiError {
  try {
    const { error } = JSON.parse(responseText) as Partial<ApiErrorBody>;
    return new ApiError(error ?? UNKNOWN_ERROR, status);
  } catch {
    return new ApiError(UNKNOWN_ERROR, status);
  }
}

async function send(path: string, init: RequestInit): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new ApiError(NETWORK_ERROR);
  }
  if (!response.ok) throw toApiError(response.status, await response.text());
  return response;
}

async function postToDraft<T>(draft: Draft, action: string, body: object): Promise<T> {
  const response = await send(`/api/files/${draft.id}/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-draft-token": draft.token },
    body: JSON.stringify(body),
  });
  return (await response.json()) as T;
}

/** Uses XMLHttpRequest because fetch cannot report upload progress. */
export function uploadDraft(file: File, onProgress: (percent: number) => void): Promise<Draft> {
  const body = new FormData();
  body.set("file", file);

  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    request.onload = () => {
      if (request.status === 201) resolve(JSON.parse(request.responseText) as Draft);
      else reject(toApiError(request.status, request.responseText));
    };
    request.onerror = () => reject(new ApiError(NETWORK_ERROR));
    request.open("POST", "/api/files");
    request.send(body);
  });
}

export function processDraft(draft: Draft, options: ImageOptions): Promise<ProcessResult> {
  return postToDraft(draft, "process", options);
}

/** The token travels in a header, so an image element cannot load this by itself. */
export async function fetchProcessedImage(draft: Draft, signal: AbortSignal): Promise<Blob> {
  const response = await send(`/api/files/${draft.id}/process`, {
    headers: { "x-draft-token": draft.token },
    signal,
  });
  return response.blob();
}

export function publishDraft(
  draft: Draft,
  request: { retentionDays: RetentionDays; version: DraftVersion },
): Promise<PublishedFile> {
  return postToDraft(draft, "publish", request);
}

export async function deleteUploadedFile(id: string, token: string): Promise<void> {
  await send(`/api/files/${id}`, { method: "DELETE", headers: { "x-delete-token": token } });
}
