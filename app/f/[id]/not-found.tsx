import Link from "next/link";
import { buttonClass } from "@/components/button";
import { StatusMessage } from "@/components/status-message";

/** Unknown, expired, and deleted files look the same, so nothing leaks about them. */
export default function FileExpired() {
  return (
    <StatusMessage
      title="This file has expired"
      description="A link printed on a QR code stays valid only until the expiry date chosen by the uploader. This file has expired, was deleted, or never existed."
    >
      <Link href="/" className={buttonClass()}>
        Go to the upload page
      </Link>
    </StatusMessage>
  );
}
