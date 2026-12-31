"use client";

import { useEffect, useState } from "react";
import { fetchProcessedImage } from "@/components/upload/api-client";
import type { Draft } from "@/lib/files/types";
import type { ProcessResult } from "@/lib/processing/options";

type ResultImage = Blob | "loading" | "failed";

/** Downloads the processed image of a draft. Pass a null review to load nothing. */
export function useResultImage(draft: Draft | null, review: ProcessResult | null): ResultImage {
  const [loaded, setLoaded] = useState<{ review: ProcessResult; image: Blob | "failed" } | null>(
    null,
  );

  useEffect(() => {
    if (!draft || !review) return;
    const abort = new AbortController();
    fetchProcessedImage(draft, abort.signal).then(
      (image) => !abort.signal.aborted && setLoaded({ review, image }),
      () => !abort.signal.aborted && setLoaded({ review, image: "failed" }),
    );
    return () => abort.abort();
  }, [draft, review]);

  return loaded && loaded.review === review ? loaded.image : "loading";
}
