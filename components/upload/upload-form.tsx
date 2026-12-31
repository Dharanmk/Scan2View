"use client";

import { FileUp } from "lucide-react";
import { type ChangeEvent, type DragEvent, type FormEvent, useState } from "react";
import { buttonClass } from "@/components/button";
import { uploadFile } from "@/components/upload/api-client";
import { UploadResult } from "@/components/upload/upload-result";
import type { UploadResult as Result } from "@/lib/files/types";
import { formatBytes } from "@/lib/format-bytes";
import {
  DEFAULT_RETENTION_DAYS,
  FILE_INPUT_ACCEPT,
  MAX_UPLOAD_MB,
  precheckFile,
  RETENTION_DAYS,
  type RetentionDays,
} from "@/lib/validation/upload-policy";

export function UploadForm() {
  const [file, setFile] = useState<File | null>(null);
  const [retentionDays, setRetentionDays] = useState<RetentionDays>(DEFAULT_RETENTION_DAYS);
  const [isDragging, setIsDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Upload percentage, or null when no upload is running. */
  const [progress, setProgress] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const isUploading = progress !== null;

  function selectFiles(files: File[]) {
    const [candidate] = files;
    if (!candidate || isUploading) return;

    const problem =
      files.length > 1 ? "Choose one file at a time." : precheckFile(candidate);
    setFile(problem ? null : candidate);
    setError(problem);
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    selectFiles(Array.from(event.target.files ?? []));
    // Lets the same file be chosen again after an error.
    event.target.value = "";
  }

  function handleDragOver(event: DragEvent) {
    event.preventDefault();
    setIsDragging(true);
  }

  function handleDrop(event: DragEvent) {
    event.preventDefault();
    setIsDragging(false);
    selectFiles(Array.from(event.dataTransfer.files));
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!file || isUploading) return;

    setError(null);
    setProgress(0);
    try {
      setResult(await uploadFile(file, retentionDays, setProgress));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The upload failed. Try again.");
    } finally {
      setProgress(null);
    }
  }

  function reset() {
    setResult(null);
    setFile(null);
    setRetentionDays(DEFAULT_RETENTION_DAYS);
  }

  if (result) return <UploadResult result={result} onReset={reset} />;

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-2xl rounded-card border border-border bg-surface p-4 sm:p-6"
    >
      <label
        onDragOver={handleDragOver}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`flex cursor-pointer flex-col items-center rounded-card border border-dashed px-4 py-10 text-center transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent ${
          isDragging ? "border-accent bg-background" : "border-muted hover:bg-background"
        }`}
      >
        <input
          type="file"
          accept={FILE_INPUT_ACCEPT}
          onChange={handleChange}
          disabled={isUploading}
          aria-describedby="upload-hint upload-error"
          className="sr-only"
        />
        <FileUp aria-hidden="true" className="size-6 text-muted" />
        <span className="mt-3 max-w-full font-medium wrap-anywhere">
          {file ? file.name : "Drop a file here, or click to browse"}
        </span>
        {file && (
          <span className="mt-1 text-[15px] text-muted">
            {formatBytes(file.size)}. Click or drop to replace.
          </span>
        )}
      </label>

      <p id="upload-hint" className="mt-3 text-[15px] text-muted">
        PDF, PNG, JPG, WEBP, SVG, STL, OBJ, GLB, GLTF, STEP, 3MF, or DXF. Up to {MAX_UPLOAD_MB} MB.
      </p>
      <p id="upload-error" role="alert" className="text-[15px] text-error not-empty:mt-3">
        {error}
      </p>

      <fieldset disabled={isUploading} className="mt-6">
        <legend className="font-medium">Delete the file after</legend>
        <div className="mt-3 flex flex-wrap gap-2">
          {RETENTION_DAYS.map((days) => (
            <label
              key={days}
              className="flex h-10 cursor-pointer items-center gap-2 rounded-button border border-border px-4 text-[15px] transition-colors hover:bg-background has-checked:border-accent"
            >
              <input
                type="radio"
                name="retentionDays"
                value={days}
                checked={retentionDays === days}
                onChange={() => setRetentionDays(days)}
                className="accent-accent"
              />
              {days === 1 ? "1 day" : `${days} days`}
            </label>
          ))}
        </div>
      </fieldset>

      <button
        type="submit"
        disabled={!file || isUploading}
        className={`${buttonClass()} mt-6 w-full sm:w-auto`}
      >
        {isUploading ? "Uploading" : "Upload file"}
      </button>
      {isUploading && (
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
    </form>
  );
}
