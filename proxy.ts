import { randomBytes } from "node:crypto";
import { type NextRequest, NextResponse } from "next/server";
import { contentSecurityPolicy } from "@/lib/security/csp";

const CSP_HEADER = "Content-Security-Policy";

export function proxy(request: NextRequest) {
  const nonce = randomBytes(16).toString("base64");
  const policy = contentSecurityPolicy(nonce, process.env.NODE_ENV === "development");

  // Next.js reads the nonce from the request header and adds it to its scripts.
  const headers = new Headers(request.headers);
  headers.set(CSP_HEADER, policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set(CSP_HEADER, policy);
  return response;
}

export const config = {
  // API routes must stay excluded: requests that pass through a proxy have
  // their body cut off at 10 MB. Prefetches are included on purpose, because
  // the browser may show a prefetched page later.
  matcher: "/((?!api/|_next/static/|_next/image).*)",
};
