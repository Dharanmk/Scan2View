import type { ReactNode } from "react";

/** Layout for the privacy and terms pages. Remove the banner only after a legal review. */
export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="page-container py-12 sm:py-16">
      <div className="max-w-2xl">
        <p role="note" className="rounded-card border border-warning bg-surface p-4 font-medium text-warning">
          Draft. Must be reviewed by a lawyer before launch.
        </p>
        <h1 className="mt-8 text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h1>
        {children}
      </div>
    </div>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
      <div className="mt-3 space-y-3 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5">{children}</div>
    </section>
  );
}
