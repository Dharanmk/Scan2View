"use client";

import { useEffect, useRef } from "react";
import { formatBytes } from "@/lib/format-bytes";
import type { ImageVersion, ProcessResult } from "@/lib/processing/options";

interface DraftSummaryProps {
  file: File;
  isImage: boolean;
  review: ProcessResult | null;
  keepsOriginal: boolean;
}

function describeChange(before: number, after: number): string {
  const percent = Math.round(Math.abs(1 - after / before) * 100);
  if (percent === 0) return "about the same";
  return after < before ? `${percent}% smaller` : `${percent}% larger`;
}

function VersionSize({ label, version }: { label: string; version: ImageVersion }) {
  return (
    <div>
      <dt className="text-[15px] text-muted">{label}</dt>
      <dd className="font-medium tabular-nums">
        {formatBytes(version.sizeBytes)}
        <span className="block text-[15px] font-normal text-muted">
          {version.width} x {version.height}
        </span>
      </dd>
    </div>
  );
}

function ImageReview({ review }: { review: ProcessResult }) {
  if (review.outcome === "unchanged") {
    return (
      <p>
        {review.reason === "animated"
          ? "This image is animated, so it will be published unchanged to keep all frames. Any metadata in it stays readable for visitors."
          : `These options would not make the file smaller, so the original (${formatBytes(review.original.sizeBytes)}) will be used.`}
      </p>
    );
  }
  const { original, result } = review;
  return (
    <>
      <dl className="flex flex-wrap gap-x-10 gap-y-3">
        <VersionSize label="Original" version={original} />
        <VersionSize label="New" version={result} />
      </dl>
      <p className="mt-3 text-[15px] text-muted">
        The new file is {describeChange(original.sizeBytes, result.sizeBytes)}. Visitors view and
        download this version, and the original is deleted.
      </p>
    </>
  );
}

/** Shows what is about to be published. Replaces the file picker after the upload. */
export function DraftSummary({ file, isImage, review, keepsOriginal }: DraftSummaryProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  // The upload button has changed its meaning, so start the reader at the summary.
  useEffect(() => headingRef.current?.focus(), []);

  return (
    <div>
      <h2 ref={headingRef} tabIndex={-1} className="text-xl font-semibold tracking-tight outline-none">
        Check before publishing
      </h2>
      <p className="mt-1 text-muted wrap-anywhere">{file.name}</p>
      <div role="status" className="mt-4">
        {!isImage && <p>{formatBytes(file.size)}. The file will be published unchanged.</p>}
        {isImage && keepsOriginal && (
          <p>
            {formatBytes(file.size)}. The original will be published unchanged, including any
            metadata such as location.
          </p>
        )}
        {isImage && !keepsOriginal && review && <ImageReview review={review} />}
        {isImage && !keepsOriginal && !review && (
          <p>Calculate the new size to see the result of these options.</p>
        )}
      </div>
      <p className="mt-3 text-[15px] text-muted">
        Nobody else can open the file yet. If you do not continue, it expires after one hour.
      </p>
    </div>
  );
}
