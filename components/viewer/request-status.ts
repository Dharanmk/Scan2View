/** Thrown when the server refuses a file. pdf.js errors carry a status in the same way. */
export class RequestError extends Error {
  constructor(readonly status: number) {
    super(`Unexpected status ${status}`);
  }
}

export function isTooManyRequests(error: unknown): boolean {
  return typeof error === "object" && error !== null && "status" in error && error.status === 429;
}

/**
 * An image element does not say why it failed, so this asks the server once
 * more. Resolves to undefined when the request itself works.
 */
export async function findRequestError(url: string): Promise<unknown> {
  try {
    const response = await fetch(url);
    // Only the status matters, so the file is not downloaded again.
    await response.body?.cancel();
    return response.ok ? undefined : new RequestError(response.status);
  } catch (error) {
    return error;
  }
}
