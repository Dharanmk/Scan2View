import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LocalTime } from "@/components/local-time";
import { SharedFile } from "@/components/viewer/shared-file";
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

  return (
    <div className="page-container py-8 sm:py-12">
      <SharedFile url={`/api/files/${file.id}`} name={file.originalName} mimeType={file.mimeType}>
        <h1 className="text-2xl font-semibold tracking-tight wrap-anywhere">{file.originalName}</h1>
        <p className="mt-2 text-[15px] text-muted">
          {formatBytes(file.sizeBytes)}. Uploaded <LocalTime iso={file.createdAt.toISOString()} />.
          Expires <LocalTime iso={file.expiresAt.toISOString()} />.
        </p>
      </SharedFile>
    </div>
  );
}
