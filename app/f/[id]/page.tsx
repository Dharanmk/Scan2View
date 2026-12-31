import { Download } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { buttonClass } from "@/components/button";
import { LocalTime } from "@/components/local-time";
import { FilePreview } from "@/components/viewer/file-preview";
import { findAvailableFile } from "@/lib/files/service";
import { formatBytes } from "@/lib/format-bytes";

// The link itself grants access, so keep it out of search engines and referrers.
export const metadata: Metadata = {
  title: "Shared file",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function ViewerPage({ params }: PageProps<"/f/[id]">) {
  const file = await findAvailableFile((await params).id);
  if (!file) notFound();

  const url = `/api/files/${file.id}`;
  return (
    <div className="page-container py-8 sm:py-12">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">
            {file.originalName}
          </h1>
          <p className="mt-2 text-[15px] text-muted">
            {formatBytes(file.sizeBytes)}. Uploaded{" "}
            <LocalTime iso={file.createdAt.toISOString()} />. Expires{" "}
            <LocalTime iso={file.expiresAt.toISOString()} />.
          </p>
        </div>
        <a href={url} download className={`${buttonClass()} shrink-0`}>
          <Download aria-hidden="true" className="size-4" />
          Download
        </a>
      </div>
      <div className="mt-6 overflow-hidden rounded-card border border-border bg-surface">
        <FilePreview url={url} name={file.originalName} mimeType={file.mimeType} />
      </div>
    </div>
  );
}
