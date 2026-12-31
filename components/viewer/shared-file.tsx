"use client";

import { Download } from "lucide-react";
import { type ReactNode, useState } from "react";
import { buttonClass } from "@/components/button";
import { FilePreview } from "@/components/viewer/file-preview";
import { PreviewMessage, TOO_MANY_DOWNLOADS } from "@/components/viewer/preview-message";

interface SharedFileProps {
  url: string;
  name: string;
  mimeType: string;
  /** The title and details of the file. */
  children: ReactNode;
}

export function SharedFile(props: SharedFileProps) {
  const [isLimited, setIsLimited] = useState(false);
  return <SharedFileView {...props} isLimited={isLimited} onLimitReached={() => setIsLimited(true)} />;
}

interface SharedFileViewProps extends SharedFileProps {
  isLimited: boolean;
  onLimitReached: () => void;
}

export function SharedFileView({
  url,
  name,
  mimeType,
  children,
  isLimited,
  onLimitReached,
}: SharedFileViewProps) {
  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">{children}</div>
        {/* The limit covers previews and downloads, so the button would fail too. */}
        {!isLimited && (
          <a href={url} download className={`${buttonClass()} shrink-0`}>
            <Download aria-hidden="true" className="size-4" />
            Download
          </a>
        )}
      </div>
      <div className="mt-6 overflow-hidden rounded-card border border-border bg-surface">
        {isLimited ? (
          <PreviewMessage>{TOO_MANY_DOWNLOADS}</PreviewMessage>
        ) : (
          <FilePreview url={url} name={name} mimeType={mimeType} onLimitReached={onLimitReached} />
        )}
      </div>
    </>
  );
}
