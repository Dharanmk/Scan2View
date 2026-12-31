import { NextRequest } from "next/server";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { describe, expect, it } from "vitest";
import { contentSecurityPolicy } from "@/lib/security/csp";
import nextConfig from "@/next.config";
import { config, proxy } from "@/proxy";

const production = contentSecurityPolicy("abc", false);

describe("contentSecurityPolicy", () => {
  it("allows no inline or evaluated code in production", () => {
    expect(production).not.toContain("unsafe");
    expect(production).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic';");
    expect(production).toContain("frame-ancestors 'none'");
  });

  it.each([
    ["QR code and image size reading", "img-src 'self' data: blob:"],
    ["embedded glTF buffers and textures", "connect-src 'self' data: blob:;"],
    ["the pdf.js worker", "worker-src 'self'"],
  ])("keeps %s working", (_label, directive) => {
    expect(production).toContain(directive);
  });
});

describe("proxy", () => {
  const run = () => proxy(new NextRequest("http://localhost/"));

  it("sends a new nonce with every response", () => {
    const [first, second] = [run(), run()].map((response) =>
      response.headers.get("content-security-policy"),
    );
    expect(first).toMatch(/'nonce-[A-Za-z0-9+/]{22}=='/);
    expect(first).not.toBe(second);
  });

  it.each([
    ["/", true],
    ["/f/abc", true],
    ["/apiary", true],
    ["/api/files", false],
    ["/api/files/abc", false],
    ["/_next/static/chunk.js", false],
  ])("runs for %s: %s", (url, expected) => {
    expect(unstable_doesMiddlewareMatch({ config, nextConfig, url })).toBe(expected);
  });

  it("also covers prefetched pages", () => {
    const headers = { purpose: "prefetch", "next-router-prefetch": "1" };
    expect(unstable_doesMiddlewareMatch({ config, nextConfig, url: "/", headers })).toBe(true);
  });
});

it("sends the general security headers for every path", async () => {
  const rules = await nextConfig.headers?.();
  expect(rules).toHaveLength(1);
  expect(rules?.[0]?.source).toBe("/:path*");
  expect(rules?.[0]?.headers).toEqual(
    expect.arrayContaining([
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "same-origin" },
      { key: "X-Frame-Options", value: "DENY" },
    ]),
  );
});
