export class BodyTooLargeError extends Error {}
export class InvalidFormDataError extends Error {}

/**
 * Parses multipart form data without ever buffering more than maxBytes.
 * Content-Length alone is not trusted: it can be absent.
 */
export async function readFormData(request: Request, maxBytes: number): Promise<FormData> {
  if (Number(request.headers.get("content-length")) > maxBytes) throw new BodyTooLargeError();
  if (!request.body) throw new InvalidFormDataError();

  let received = 0;
  const limited = request.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        received += chunk.byteLength;
        if (received > maxBytes) controller.error(new BodyTooLargeError());
        else controller.enqueue(chunk);
      },
    }),
  );

  try {
    const headers = { "content-type": request.headers.get("content-type") ?? "" };
    return await new Response(limited, { headers }).formData();
  } catch {
    throw received > maxBytes ? new BodyTooLargeError() : new InvalidFormDataError();
  }
}
