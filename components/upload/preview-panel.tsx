"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { buttonClass } from "@/components/button";
import { useObjectUrl } from "@/components/upload/object-url";
import type { DraftUpload } from "@/components/upload/use-draft-upload";
import { useIsWide } from "@/components/upload/use-is-wide";
import { useResultImage } from "@/components/upload/use-result-image";
import { FilePreview } from "@/components/viewer/file-preview";
import { PreviewMessage } from "@/components/viewer/preview-message";
import { formatBytes } from "@/lib/format-bytes";
import type { ProcessResult } from "@/lib/processing/options";
import {
  FILE_FORMATS,
  formatFromFileName,
  previewKindFromMimeType,
} from "@/lib/validation/file-formats";

const CARD = "overflow-hidden rounded-card border border-border bg-surface";
const CONTENT_ID = "preview-content";
const FAILED = "This preview could not be shown. The file may be damaged or of another type.";

function mimeTypeOf(file: File): string {
  const format = formatFromFileName(file.name);
  return format ? FILE_FORMATS[format].mimeType : "";
}

interface LocalPreviewProps {
  source: Blob;
  name: string;
  mimeType: string;
}

/** Shows a file from the browser's memory in the same viewers as the public page. */
export function LocalPreview({ source, name, mimeType }: LocalPreviewProps) {
  if (previewKindFromMimeType(mimeType) === "none") {
    return <PreviewMessage>No preview for this file type</PreviewMessage>;
  }
  return <ObjectUrlPreview source={source} name={name} mimeType={mimeType} />;
}

function ObjectUrlPreview({ source, name, mimeType }: LocalPreviewProps) {
  const url = useObjectUrl(source, mimeType);
  if (!url) return <PreviewMessage>Loading preview</PreviewMessage>;
  // The key gives every file a fresh viewer, without the previous zoom or error.
  return (
    <FilePreview key={url} url={url} name={name} mimeType={mimeType} failureMessage={FAILED} />
  );
}

export function PreviewDetails({ name, details, note }: { name: string; details: string; note: string | null }) {
  return (
    <div className="border-t border-border p-4">
      <p className="font-medium wrap-anywhere">{name}</p>
      <p className="text-[15px] text-muted tabular-nums">{details}</p>
      {note && <p className="mt-2 text-[15px] text-muted">{note}</p>}
    </div>
  );
}

function VersionToggle({ showsResult, onChange }: { showsResult: boolean; onChange: (showsResult: boolean) => void }) {
  return (
    <div
      role="group"
      aria-label="Version to preview"
      className="flex justify-center gap-2 border-b border-border p-2 sm:p-3"
    >
      {[false, true].map((isResult) => (
        <button
          key={String(isResult)}
          type="button"
          aria-pressed={showsResult === isResult}
          onClick={() => onChange(isResult)}
          className="h-10 cursor-pointer rounded-button border border-border px-4 text-[15px] transition-colors hover:bg-background aria-pressed:border-accent aria-pressed:text-accent"
        >
          {isResult ? "Result" : "Original"}
        </button>
      ))}
    </div>
  );
}

export function SelectedFilePreview({ file, upload }: { file: File; upload: DraftUpload }) {
  const { draft, isImage, keepsOriginal } = upload;
  const review = keepsOriginal ? null : upload.review;
  const processed = review?.outcome === "processed" ? review : null;
  const resultImage = useResultImage(draft, processed);
  // Remembers the review it was chosen for, so a new result is shown first.
  const [originalChosenFor, setOriginalChosenFor] = useState<ProcessResult | null>(null);
  const showsResult = processed !== null && originalChosenFor !== processed;

  const mimeType = mimeTypeOf(file);
  const isPublishedUnchanged = keepsOriginal || review?.outcome === "unchanged";

  function preview() {
    if (!showsResult) return <LocalPreview source={file} name={file.name} mimeType={mimeType} />;
    if (resultImage === "loading") return <PreviewMessage>Loading preview</PreviewMessage>;
    if (resultImage === "failed") {
      return (
        <PreviewMessage>
          The new version could not be shown. You can still create the QR code.
        </PreviewMessage>
      );
    }
    return <LocalPreview source={resultImage} name={file.name} mimeType={mimeType} />;
  }

  function note(): string | null {
    if (showsResult) return "Preview shows the new version that will be published.";
    if (!isImage || isPublishedUnchanged) return null;
    return "Preview shows the original. The published file may have metadata removed.";
  }

  return (
    <div className={CARD}>
      {processed && (
        <VersionToggle
          showsResult={showsResult}
          onChange={(isResult) => setOriginalChosenFor(isResult ? null : processed)}
        />
      )}
      {preview()}
      <PreviewDetails
        name={file.name}
        details={formatBytes(showsResult ? processed.result.sizeBytes : file.size)}
        note={note()}
      />
    </div>
  );
}

/**
 * Previews the chosen file without uploading it. On narrow screens it starts
 * collapsed, and the viewer is loaded only when opened.
 */
export function PreviewPanel({ upload }: { upload: DraftUpload }) {
  const { file } = upload;
  const isWide = useIsWide();
  const [isOpen, setIsOpen] = useState(false);

  if (!file) {
    return (
      <section aria-label="Preview" className={`${CARD} grid min-h-96 place-items-center`}>
        <p className="px-4 text-center text-muted">Choose a file to see a preview here.</p>
      </section>
    );
  }

  const isShown = isWide || isOpen;
  const Icon = isOpen ? EyeOff : Eye;
  return (
    <section aria-label="Preview">
      <button
        type="button"
        aria-expanded={isOpen}
        aria-controls={CONTENT_ID}
        onClick={() => setIsOpen(!isOpen)}
        className={`${buttonClass("secondary")} w-full lg:hidden`}
      >
        <Icon aria-hidden="true" className="size-4" />
        {isOpen ? "Hide preview" : "Show preview"}
      </button>
      <div id={CONTENT_ID} className="not-empty:mt-3 lg:not-empty:mt-0">
        {isShown && <SelectedFilePreview file={file} upload={upload} />}
      </div>
    </section>
  );
}
