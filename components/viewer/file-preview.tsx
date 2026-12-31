"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { ImageViewer } from "@/components/viewer/image-viewer";
import { PREVIEW_FAILED, PreviewMessage } from "@/components/viewer/preview-message";
import { isTooManyRequests } from "@/components/viewer/request-status";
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
  /** Called instead of showing the failure when the server refuses more downloads. */
  onLimitReached?: () => void;
}

export function handlePreviewFailure(
  error: unknown,
  { onLimitReached, onFailed }: { onLimitReached?: () => void; onFailed: () => void },
) {
  if (onLimitReached && isTooManyRequests(error)) onLimitReached();
  else onFailed();
}

export function FilePreview({
  url,
  name,
  mimeType,
  failureMessage = PREVIEW_FAILED,
  onLimitReached,
}: FilePreviewProps) {
  const [hasFailed, setHasFailed] = useState(false);
  const onFailure = (error: unknown) =>
    handlePreviewFailure(error, { onLimitReached, onFailed: () => setHasFailed(true) });

  if (hasFailed) return <PreviewMessage>{failureMessage}</PreviewMessage>;
  switch (previewKindFromMimeType(mimeType)) {
    case "image":
      return <ImageViewer url={url} name={name} onFailure={onFailure} />;
    case "pdf":
      return <PdfViewer url={url} name={name} onFailure={onFailure} />;
    case "model":
      return <ModelViewer url={url} name={name} mimeType={mimeType} onFailure={onFailure} />;
    case "none":
      return <PreviewMessage>There is no preview for this file type.</PreviewMessage>;
  }
}
