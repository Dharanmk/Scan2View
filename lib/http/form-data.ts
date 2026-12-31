export class BodyTooLargeError extends Error {}
export class InvalidFormDataError extends Error {}

/** Passes a body through until it exceeds maxBytes, then fails the stream. */
export function limitBody(
  body: ReadableStream<Uint8Array>,
  maxBytes: number,
  onExceeded?: () => void,
): ReadableStream<Uint8Array> {
  let received = 0;
  return body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        received += chunk.byteLength;
        if (received > maxBytes) {
          onExceeded?.();
          controller.error(new BodyTooLargeError());
        } else {
          controller.enqueue(chunk);
        }
      },
    }),
  );
}

/**
 * Parses multipart form data without ever buffering more than maxBytes.
 * Content-Length alone is not trusted: it can be absent.
 */
export async function readFormData(request: Request, maxBytes: number): Promise<FormData> {
  if (Number(request.headers.get("content-length")) > maxBytes) throw new BodyTooLargeError();
  if (!request.body) throw new InvalidFormDataError();

  let isTooLarge = false;
  const limited = limitBody(request.body, maxBytes, () => {
    isTooLarge = true;
  });
  try {
    const headers = { "content-type": request.headers.get("content-type") ?? "" };
    return await new Response(limited, { headers }).formData();
  } catch {
    throw isTooLarge ? new BodyTooLargeError() : new InvalidFormDataError();
  }
}
