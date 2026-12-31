import type { Metadata } from "next";
import Link from "next/link";
import { buttonClass } from "@/components/button";
import { StatusMessage } from "@/components/status-message";

export const metadata: Metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <StatusMessage
      title="Page not found"
      description="The address may be mistyped, or the page may have moved."
    >
      <Link href="/" className={buttonClass()}>
        Go to the upload page
      </Link>
    </StatusMessage>
  );
}
