"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { buttonClass } from "@/components/button";

export function CopyButton({ text }: { text: string }) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
  }

  const Icon = status === "copied" ? Check : Copy;
  return (
    <>
      <button type="button" onClick={copy} className={buttonClass("secondary")}>
        <Icon aria-hidden="true" className="size-4" />
        {status === "copied" ? "Copied" : "Copy link"}
      </button>
      <p role="status" className="w-full text-[15px] text-muted empty:hidden">
        {status === "failed" && "Copying is blocked by the browser. Select the link and copy it."}
      </p>
    </>
  );
}
