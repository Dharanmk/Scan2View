import Link from "next/link";
import { MotionToggle } from "@/components/background/motion-toggle";
import { ThemeToggle } from "@/components/theme-toggle";

export function SiteHeader() {
  return (
    <header className="border-b border-border bg-surface">
      <div className="page-container flex h-16 items-center justify-between">
        <Link href="/" className="text-lg font-semibold tracking-tight">
          Scan2View
        </Link>
        <div className="flex gap-2">
          <MotionToggle />
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
