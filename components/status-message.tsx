import type { ReactNode } from "react";

interface StatusMessageProps {
  title: string;
  description: string;
  children?: ReactNode;
}

/** Full-page message for error, not-found, and similar states. */
export function StatusMessage({ title, description, children }: StatusMessageProps) {
  return (
    <div className="page-container py-16 sm:py-24">
      <div className="max-w-xl">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        <p className="mt-4 text-muted">{description}</p>
        {children && <div className="mt-8 flex flex-wrap gap-3">{children}</div>}
      </div>
    </div>
  );
}
