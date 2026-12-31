import { UploadWorkspace } from "@/components/upload/upload-workspace";

export default function HomePage() {
  return (
    <div className="page-container py-12 sm:py-16">
      <UploadWorkspace
        intro={
          <>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">
              Share a file with a QR code
            </h1>
            <p className="mt-4 max-w-2xl text-muted">
              Upload a drawing, image, or 3D model. Anyone who scans the code can
              preview it in the browser until the file expires.
            </p>
          </>
        }
      />
    </div>
  );
}
