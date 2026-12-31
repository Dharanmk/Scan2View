import { type ComponentProps, createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ResponseException } from "pdfjs-dist/legacy/build/pdf.mjs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { handlePreviewFailure } from "@/components/viewer/file-preview";
import { PREVIEW_FAILED } from "@/components/viewer/preview-message";
import { findRequestError, RequestError } from "@/components/viewer/request-status";
import { SharedFileView } from "@/components/viewer/shared-file";
import { apiError } from "@/lib/http/api-error";

afterEach(() => vi.unstubAllGlobals());

function outcomeOf(error: unknown): string {
  let outcome = "";
  handlePreviewFailure(error, {
    onLimitReached: () => (outcome += "limited"),
    onFailed: () => (outcome += "failed"),
  });
  return outcome;
}

function page(isLimited: boolean): string {
  const file = { url: "/api/files/1", name: "a.png", mimeType: "image/png" };
  // The type requires children as a prop, while lint wants them as an argument.
  const props = { ...file, isLimited, onLimitReached() {} } as ComponentProps<typeof SharedFileView>;
  return renderToStaticMarkup(createElement(SharedFileView, props, "a.png"));
}

describe("when the download limit is reached", () => {
  it.each([
    ["3D models", new RequestError(429)],
    ["PDFs", new ResponseException("refused", 429, false)],
  ])("recognizes it for %s", (_type, error) => {
    expect(outcomeOf(error)).toBe("limited");
  });

  it("recognizes it for images, which report no reason themselves", async () => {
    vi.stubGlobal("fetch", async () => apiError(429, "Too many downloads."));
    expect(outcomeOf(await findRequestError("/api/files/1"))).toBe("limited");
  });

  it("shows the message and no download button", () => {
    const html = page(true);
    expect(html).toContain("Too many downloads. Try again later.");
    expect(html).not.toContain("<a ");
    expect(html).not.toContain(PREVIEW_FAILED);
  });
});

describe("when a preview really fails", () => {
  it.each([
    ["a damaged file", new Error("Invalid PDF structure.")],
    ["an expired file", new RequestError(404)],
    ["a server problem", new ResponseException("error", 500, false)],
  ])("keeps the normal failure for %s", (_reason, error) => {
    expect(outcomeOf(error)).toBe("failed");
  });

  it("keeps it for a damaged image that downloads correctly, without reading it again", async () => {
    const cancel = vi.fn();
    vi.stubGlobal("fetch", async () => new Response(new ReadableStream({ cancel })));
    expect(outcomeOf(await findRequestError("/api/files/1"))).toBe("failed");
    expect(cancel).toHaveBeenCalledOnce();
  });

  it("keeps it when the network fails", async () => {
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("Failed to fetch")));
    expect(outcomeOf(await findRequestError("/api/files/1"))).toBe("failed");
  });

  it("keeps the wording and the download button", () => {
    expect(PREVIEW_FAILED).toBe(
      "This preview could not be shown. You can still download the file.",
    );
    expect(page(false)).toMatch(/<a href="\/api\/files\/1" download/);
  });
});
