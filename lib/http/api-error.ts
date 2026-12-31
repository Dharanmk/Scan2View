export interface ApiErrorBody {
  error: string;
}

/** The message is shown to users, so it must never contain internal details. */
export function apiError(status: number, message: string): Response {
  const body: ApiErrorBody = { error: message };
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}
