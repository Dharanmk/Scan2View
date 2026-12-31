"use client";

import { useRef, useState } from "react";
import {
  ApiError,
  deleteUploadedFile,
  processDraft,
  publishDraft,
  uploadDraft,
} from "@/components/upload/api-client";
import {
  defaultImageSettings,
  type ImageSettings,
  readImageDimensions,
  toImageOptions,
} from "@/components/upload/image-settings";
import type { Draft, PublishedFile } from "@/lib/files/types";
import type { Dimensions } from "@/lib/processing/dimensions";
import {
  isProcessable,
  type ProcessableMimeType,
  type ProcessResult,
} from "@/lib/processing/options";
import { FILE_FORMATS, formatFromFileName } from "@/lib/validation/file-formats";
import {
  DEFAULT_RETENTION_DAYS,
  precheckFile,
  type RetentionDays,
} from "@/lib/validation/upload-policy";

export type DraftUpload = ReturnType<typeof useDraftUpload>;
export type UploadPhase = "idle" | "uploading" | "processing" | "publishing";

/** A calculated size, together with the options it was calculated for. */
interface Review {
  optionsKey: string;
  result: ProcessResult;
}

/** Returns null for files that have no image options. */
function imageTypeOf(file: File): ProcessableMimeType | null {
  const format = formatFromFileName(file.name);
  const mimeType = format && FILE_FORMATS[format].mimeType;
  return mimeType && isProcessable(mimeType) ? mimeType : null;
}

/**
 * Drives the upload: choose a file, upload it as a private draft, calculate the
 * new image size as often as needed, then publish exactly the reviewed version.
 */
export function useDraftUpload() {
  const [file, setFile] = useState<File | null>(null);
  const [dimensions, setDimensions] = useState<Dimensions | null>(null);
  const [settings, setSettings] = useState<ImageSettings | null>(null);
  const [retentionDays, setRetentionDays] = useState<RetentionDays>(DEFAULT_RETENTION_DAYS);
  const [phase, setPhase] = useState<UploadPhase>("idle");
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [hasProcessingFailed, setHasProcessingFailed] = useState(false);
  const [keepsOriginal, setKeepsOriginal] = useState(false);
  const [published, setPublished] = useState<(PublishedFile & { token: string }) | null>(null);
  const latestFile = useRef<File | null>(null);

  /** Only images have settings. */
  const isImage = settings !== null;
  const options = settings && toImageOptions(settings, dimensions);
  const optionsKey = JSON.stringify(options);
  const currentReview = review?.optionsKey === optionsKey ? review.result : null;
  const needsProcessing = isImage && !keepsOriginal && !currentReview;
  const isReadyToPublish = draft !== null && !needsProcessing;
  const canSubmit = file !== null && phase === "idle" && !(needsProcessing && !options);

  function clearDraft() {
    setDraft(null);
    setReview(null);
    setHasProcessingFailed(false);
    setKeepsOriginal(false);
  }

  function selectFiles(files: File[]) {
    const [candidate] = files;
    if (!candidate || phase !== "idle") return;

    const problem = files.length > 1 ? "Choose one file at a time." : precheckFile(candidate);
    const accepted = problem ? null : candidate;
    latestFile.current = accepted;
    clearDraft();
    setFile(accepted);
    setError(problem);
    setDimensions(null);
    const imageType = accepted && imageTypeOf(accepted);
    setSettings(imageType && defaultImageSettings(imageType));

    if (accepted && imageType) {
      void readImageDimensions(accepted).then((size) => {
        // Another file may have been chosen while this one was being read.
        if (latestFile.current !== accepted || !size) return;
        setDimensions(size);
        setSettings((current) => current && { ...current, ...size });
      });
    }
  }

  function handleFailure(cause: unknown) {
    const isGone = cause instanceof ApiError && cause.status === 404;
    if (isGone) {
      clearDraft();
      setError("This upload has expired. Upload the file again.");
    } else {
      setError(cause instanceof ApiError ? cause.message : "Something went wrong. Try again.");
    }
  }

  async function publish(currentDraft: Draft) {
    setPhase("publishing");
    const usesProcessed = !keepsOriginal && currentReview?.outcome === "processed";
    const version = usesProcessed ? "processed" : "original";
    const result = await publishDraft(currentDraft, { retentionDays, version });
    setPublished({ ...result, token: currentDraft.token });
  }

  async function uploadAndProcess() {
    let currentDraft = draft;
    if (!currentDraft && file) {
      setPhase("uploading");
      setProgress(0);
      currentDraft = await uploadDraft(file, setProgress);
      setDraft(currentDraft);
    }
    if (!currentDraft || !options) return;

    setPhase("processing");
    setHasProcessingFailed(false);
    try {
      setReview({ optionsKey, result: await processDraft(currentDraft, options) });
    } catch (cause) {
      setHasProcessingFailed(true);
      throw cause;
    }
  }

  async function submit() {
    if (!canSubmit) return;
    setError(null);
    try {
      if (draft && isReadyToPublish) await publish(draft);
      else await uploadAndProcess();
    } catch (cause) {
      handleFailure(cause);
    } finally {
      setPhase("idle");
    }
  }

  function startOver() {
    // Unpublished drafts expire on their own, so a failure here is harmless.
    if (draft && !published) void deleteUploadedFile(draft.id, draft.token).catch(() => {});
    latestFile.current = null;
    clearDraft();
    setFile(null);
    setDimensions(null);
    setSettings(null);
    setRetentionDays(DEFAULT_RETENTION_DAYS);
    setError(null);
    setPublished(null);
  }

  function keepOriginal() {
    setError(null);
    setKeepsOriginal(true);
  }

  return {
    file,
    isImage,
    dimensions,
    settings,
    setSettings,
    retentionDays,
    setRetentionDays,
    phase,
    progress,
    error,
    draft,
    review: currentReview,
    hasProcessingFailed,
    keepsOriginal,
    published,
    isReadyToPublish,
    canSubmit,
    selectFiles,
    submit,
    startOver,
    keepOriginal,
  };
}
