"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
// The legacy build also supports the older browsers found on phones.
import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentProxy,
  RenderingCancelledException,
} from "pdfjs-dist/legacy/build/pdf.mjs";
import { useEffect, useRef, useState } from "react";
import { buttonClass } from "@/components/button";
import { PREVIEW_FAILED, PreviewMessage } from "@/components/viewer/preview-message";

GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

/** Shows one page at a time, which keeps memory use low for long documents. */
export default function PdfViewer({ url, name }: { url: string; name: string }) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [hasFailed, setHasFailed] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let isCurrent = true;
    const task = getDocument({ url });
    task.promise.then(
      (document) => isCurrent && setPdf(document),
      () => isCurrent && setHasFailed(true),
    );
    return () => {
      isCurrent = false;
      void task.destroy();
    };
  }, [url]);

  useEffect(() => {
    if (!pdf) return;
    let isCurrent = true;
    let cancelRender = () => {};

    async function renderPage(document: PDFDocumentProxy) {
      const page = await document.getPage(pageNumber);
      const canvas = canvasRef.current;
      if (!isCurrent || !canvas) return;

      const availableWidth = canvas.parentElement?.clientWidth ?? 800;
      const pixelRatio = Math.min(window.devicePixelRatio, 2);
      const scale = (availableWidth * pixelRatio) / page.getViewport({ scale: 1 }).width;
      const viewport = page.getViewport({ scale });
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);

      const render = page.render({ canvas, viewport });
      cancelRender = () => render.cancel();
      await render.promise;
    }

    renderPage(pdf).catch((error: unknown) => {
      if (isCurrent && !(error instanceof RenderingCancelledException)) setHasFailed(true);
    });
    return () => {
      isCurrent = false;
      cancelRender();
    };
  }, [pdf, pageNumber]);

  if (hasFailed) return <PreviewMessage>{PREVIEW_FAILED}</PreviewMessage>;
  if (!pdf) return <PreviewMessage>Loading preview</PreviewMessage>;

  return (
    <div>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={`${name}, page ${pageNumber}`}
        className="block w-full bg-white"
      />
      <div className="flex items-center justify-center gap-3 border-t border-border p-3">
        <button
          type="button"
          aria-label="Previous page"
          disabled={pageNumber <= 1}
          onClick={() => setPageNumber((current) => current - 1)}
          className={buttonClass("secondary")}
        >
          <ChevronLeft aria-hidden="true" className="size-4" />
        </button>
        <p role="status" className="text-[15px]">
          Page {pageNumber} of {pdf.numPages}
        </p>
        <button
          type="button"
          aria-label="Next page"
          disabled={pageNumber >= pdf.numPages}
          onClick={() => setPageNumber((current) => current + 1)}
          className={buttonClass("secondary")}
        >
          <ChevronRight aria-hidden="true" className="size-4" />
        </button>
      </div>
    </div>
  );
}
