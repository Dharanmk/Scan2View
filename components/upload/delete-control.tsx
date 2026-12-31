"use client";

import { Trash2 } from "lucide-react";
import { useState } from "react";
import { buttonClass } from "@/components/button";
import { deleteUploadedFile } from "@/components/upload/api-client";

interface DeleteControlProps {
  id: string;
  token: string;
  onDeleted: () => void;
}

export function DeleteControl({ id, token, onDeleted }: DeleteControlProps) {
  const [step, setStep] = useState<"idle" | "confirm" | "deleting">("idle");
  const [error, setError] = useState<string | null>(null);

  async function confirmDelete() {
    setStep("deleting");
    setError(null);
    try {
      await deleteUploadedFile(id, token);
      onDeleted();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The file could not be deleted.");
      setStep("confirm");
    }
  }

  if (step === "idle") {
    return (
      <button type="button" onClick={() => setStep("confirm")} className={buttonClass("secondary")}>
        <Trash2 aria-hidden="true" className="size-4" />
        Delete now
      </button>
    );
  }

  return (
    <div role="group" aria-labelledby="delete-question">
      <p id="delete-question" className="font-medium">
        Delete this file permanently?
      </p>
      <p className="mt-1 text-[15px] text-muted">
        The link and every printed copy of the QR code will stop working.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          // Focus moves to the safe choice, since "Delete now" has just disappeared.
          autoFocus
          disabled={step === "deleting"}
          onClick={() => setStep("idle")}
          className={buttonClass("secondary")}
        >
          Keep file
        </button>
        <button
          type="button"
          disabled={step === "deleting"}
          onClick={confirmDelete}
          className={buttonClass("danger")}
        >
          {step === "deleting" ? "Deleting" : "Delete file"}
        </button>
      </div>
      <p role="alert" className="text-[15px] text-error not-empty:mt-3">
        {error}
      </p>
    </div>
  );
}
