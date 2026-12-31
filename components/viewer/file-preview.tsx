"use client";

import dynamic from "next/dynamic";
import { ImageViewer } from "@/components/viewer/image-viewer";
import { PreviewMessage } from "@/components/viewer/preview-message";
import { previewKindFromMimeType } from "@/lib/validation/file-formats";

const loading = () => <PreviewMessage>Loading preview</PreviewMessage>;
// Loaded on demand, so visitors download pdf.js or three.js only when needed.
const PdfViewer = dynamic(() => import("@/components/viewer/pdf-viewer"), { ssr: false, loading });
const ModelViewer = dynamic(() => import("@/components/viewer/model-viewer"), {
  ssr: false,
  loading,
});

interface FilePreviewProps {
  url: string;
  name: string;
  mimeType: string;
  /** Replaces the default text, which refers to the download button. */
  failureMessage?: string;
}

export function FilePreview({ url, name, mimeType, failureMessage }: FilePreviewProps) {
  switch (previewKindFromMimeType(mimeType)) {
    case "image":
      return <ImageViewer url={url} name={name} failureMessage={failureMessage} />;
    case "pdf":
      return <PdfViewer url={url} name={name} failureMessage={failureMessage} />;
    case "model":
      return (
        <ModelViewer url={url} name={name} mimeType={mimeType} failureMessage={failureMessage} />
      );
    case "none":
      return <PreviewMessage>There is no preview for this file type.</PreviewMessage>;
  }
}
