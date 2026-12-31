"use client";

import { useEffect } from "react";
import { buttonClass } from "@/components/button";
import { StatusMessage } from "@/components/status-message";

interface ErrorPageProps {
  error: unknown;
  retry: () => void;
}

export default function ErrorPage({ error, retry }: ErrorPageProps) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <StatusMessage
      title="Something went wrong"
      description="This page could not be loaded. Try again, and if the problem continues, come back in a few minutes."
    >
      <button type="button" onClick={() => retry()} className={buttonClass()}>
        Try again
      </button>
    </StatusMessage>
  );
}
