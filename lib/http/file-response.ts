import { attachmentDisposition } from "@/lib/http/content-disposition";

interface FileDetails {
  name: string;
  mimeType: string;
  sizeBytes: number;
}

/** Sends an uploaded file so that a browser never opens it as a page of this site. */
export function fileResponse(
  content: ReadableStream<Uint8Array>,
  { name, mimeType, sizeBytes }: FileDetails,
): Response {
  return new Response(content, {
    headers: {
      "Content-Type": mimeType,
      "Content-Length": String(sizeBytes),
      // Always a download when opened directly. The viewer loads the same URL
      // through <img> and fetch, which ignore this header.
      "Content-Disposition": attachmentDisposition(name),
      // No caching, so a deleted or expired file cannot be served again.
      "Cache-Control": "private, no-store",
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; sandbox",
      "Cross-Origin-Resource-Policy": "same-origin",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex",
    },
  });
}
