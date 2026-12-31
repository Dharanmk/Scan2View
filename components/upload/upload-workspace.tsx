"use client";

import type { ReactNode } from "react";
import { PreviewPanel } from "@/components/upload/preview-panel";
import { UploadForm } from "@/components/upload/upload-form";
import { UploadResult } from "@/components/upload/upload-result";
import { useDraftUpload } from "@/components/upload/use-draft-upload";

/** The preview next to the form. On narrow screens the preview comes first. */
export function UploadWorkspace({ intro }: { intro: ReactNode }) {
  const upload = useDraftUpload();

  if (upload.published) {
    return (
      <>
        {intro}
        <div className="mt-8">
          <UploadResult result={upload.published} onReset={upload.startOver} />
        </div>
      </>
    );
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_26rem] lg:items-start lg:gap-6">
      {/* Without a file, narrow screens show no preview and no gap for it. */}
      <div className={`min-w-0 lg:sticky lg:top-6 ${upload.file ? "" : "max-lg:hidden"}`}>
        <PreviewPanel upload={upload} />
      </div>
      <div className="min-w-0 max-w-2xl">
        {intro}
        <div className="mt-8">
          <UploadForm upload={upload} />
        </div>
      </div>
    </div>
  );
}
