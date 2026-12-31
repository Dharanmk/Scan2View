import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="border-t border-border">
      <nav aria-label="Legal" className="page-container flex gap-6 py-6 text-[15px] text-muted">
        <Link href="/privacy" className="underline-offset-4 hover:underline">
          Privacy
        </Link>
        <Link href="/terms" className="underline-offset-4 hover:underline">
          Terms
        </Link>
      </nav>
    </footer>
  );
}
