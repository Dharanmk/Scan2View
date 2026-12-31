import type { ReactNode } from "react";

/** Text shown in place of a preview while loading, or when there is none. */
export function PreviewMessage({ children }: { children: ReactNode }) {
  return (
    <p role="status" className="px-4 py-16 text-center text-muted">
      {children}
    </p>
  );
}

export const TOO_MANY_DOWNLOADS = "Too many downloads. Try again later.";
export const PREVIEW_FAILED = "This preview could not be shown. You can still download the file.";
