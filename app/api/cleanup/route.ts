import { getEnv } from "@/lib/env";
import { runCleanup } from "@/lib/files/cleanup";
import { apiError } from "@/lib/http/api-error";
import { hashToken, tokenMatchesHash } from "@/lib/security/tokens";

/** For a cron service: POST with "Authorization: Bearer <CLEANUP_TOKEN>". */
export async function POST(request: Request): Promise<Response> {
  const expected = getEnv().CLEANUP_TOKEN;
  if (!expected) return apiError(503, "Cleanup is not configured.");

  const token = /^Bearer (\S+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!token || !tokenMatchesHash(token, hashToken(expected))) {
    return apiError(401, "The cleanup token is missing or not correct.", {
      "WWW-Authenticate": "Bearer",
    });
  }

  try {
    const result = await runCleanup();
    const hasFailures = Object.values(result).some(({ failed }) => failed > 0);
    return Response.json(result, {
      status: hasFailures ? 500 : 200,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    console.error("Cleanup failed", error);
    return apiError(500, "Cleanup failed.");
  }
}
