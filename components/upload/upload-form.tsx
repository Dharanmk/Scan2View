"use client";

import type { FormEvent } from "react";
import { buttonClass } from "@/components/button";
import { DraftSummary } from "@/components/upload/draft-summary";
import { FilePicker } from "@/components/upload/file-picker";
import { OptionsPanel } from "@/components/upload/options-panel";
import { RetentionSelector } from "@/components/upload/retention-selector";
import { UploadResult } from "@/components/upload/upload-result";
import { type UploadPhase, useDraftUpload } from "@/components/upload/use-draft-upload";

const ERROR_ID = "upload-error";

const BUSY_LABELS: Record<Exclude<UploadPhase, "idle">, string> = {
  uploading: "Uploading",
  processing: "Calculating",
  publishing: "Creating QR code",
};

export function UploadForm() {
  const upload = useDraftUpload();
  const { file, draft, phase, progress } = upload;
  const isBusy = phase !== "idle";

  if (upload.published) {
    return <UploadResult result={upload.published} onReset={upload.startOver} />;
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    void upload.submit();
  }

  function submitLabel(): string {
    if (phase !== "idle") return BUSY_LABELS[phase];
    if (!draft) return "Upload and review";
    return upload.isReadyToPublish ? "Create QR code" : "Calculate new size";
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-2xl rounded-card border border-border bg-surface p-4 sm:p-6"
    >
      {file && draft ? (
        <DraftSummary
          file={file}
          isImage={upload.isImage}
          review={upload.review}
          keepsOriginal={upload.keepsOriginal}
        />
      ) : (
        <FilePicker file={file} disabled={isBusy} errorId={ERROR_ID} onSelect={upload.selectFiles} />
      )}

      {file && upload.settings && !upload.keepsOriginal && (
        <OptionsPanel
          settings={upload.settings}
          original={upload.dimensions}
          isPng={file.name.toLowerCase().endsWith(".png")}
          disabled={isBusy}
          onChange={upload.setSettings}
        />
      )}
      <RetentionSelector
        value={upload.retentionDays}
        disabled={isBusy}
        onChange={upload.setRetentionDays}
      />

      <p id={ERROR_ID} role="alert" className="text-[15px] text-error not-empty:mt-6">
        {upload.error}
      </p>

      <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <button type="submit" disabled={!upload.canSubmit} className={buttonClass()}>
          {submitLabel()}
        </button>
        {draft && upload.hasProcessingFailed && !upload.keepsOriginal && (
          <button
            type="button"
            disabled={isBusy}
            onClick={upload.keepOriginal}
            className={buttonClass("secondary")}
          >
            Use the original unchanged
          </button>
        )}
        {draft && (
          <button
            type="button"
            disabled={isBusy}
            onClick={upload.startOver}
            className={buttonClass("secondary")}
          >
            Choose another file
          </button>
        )}
      </div>

      {phase === "uploading" && (
        <div className="mt-4">
          <progress
            value={progress}
            max={100}
            aria-label="Upload progress"
            className="block h-2 w-full accent-accent"
          />
          <p role="status" className="mt-2 text-[15px] text-muted">
            {progress < 100 ? "Uploading your file" : "Checking and saving your file"}
          </p>
        </div>
      )}
      {phase === "processing" && (
        <p role="status" className="mt-4 text-[15px] text-muted">
          Processing the image. Large images can take several seconds.
        </p>
      )}
    </form>
  );
}
