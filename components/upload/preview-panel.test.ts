import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { PreviewPanel, SelectedFilePreview } from "@/components/upload/preview-panel";
import type { DraftUpload } from "@/components/upload/use-draft-upload";
import { FilePreview } from "@/components/viewer/file-preview";
import { formatBytes } from "@/lib/format-bytes";

it("asks for a file when none is chosen", () => {
  const upload = { file: null } as DraftUpload;
  expect(renderToStaticMarkup(createElement(PreviewPanel, { upload }))).toContain(
    "Choose a file to see a preview here.",
  );
});

const NOTE = "Preview shows the original. The published file may have metadata removed.";
const previewOf = (name: string, isImage: boolean) => {
  const file = new File(["x".repeat(2048)], name);
  const upload = { file, isImage, draft: null, review: null, keepsOriginal: false } as DraftUpload;
  return renderToStaticMarkup(createElement(SelectedFilePreview, { file, upload }));
};

it.each(["part.step", "part.stp", "part.3mf", "part.dxf"])(
  "shows a message, the name, and the size for %s",
  (name) => {
    const html = previewOf(name, false);
    expect(html).toContain("No preview for this file type");
    expect(html).toContain(name);
    expect(html).toContain(formatBytes(2048));
    expect(html).not.toContain(NOTE);
  },
);

it("mentions metadata only for images that can have it removed", () => {
  expect(previewOf("photo.jpg", true)).toContain(NOTE);
  expect(previewOf("drawing.svg", false)).not.toContain(NOTE);
});

it("shows an SVG only through an image element, where its scripts cannot run", () => {
  const url = "blob:http://localhost/1";
  const html = renderToStaticMarkup(
    createElement(FilePreview, { url, name: "drawing.svg", mimeType: "image/svg+xml" }),
  );
  expect(html).toMatch(new RegExp(`<img[^>]* src="${url}"`));
  // React may also add a preload hint, which only downloads the image.
  const users = html.match(/<[^>]*blob:[^>]*>/g) ?? [];
  expect(users.every((tag) => /^<img |^<link rel="preload" as="image" /.test(tag))).toBe(true);
  expect(html).not.toMatch(/<(iframe|object|embed|script|use)\b/);
});
