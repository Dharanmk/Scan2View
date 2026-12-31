"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
// The legacy build also supports the older browsers found on phones.
import {
  getDocument,
  GlobalWorkerOptions,
  type PDFDocumentProxy,
  type PDFPageProxy,
  RenderingCancelledException,
} from "pdfjs-dist/legacy/build/pdf.mjs";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { PreviewMessage } from "@/components/viewer/preview-message";
import { useElementWidth } from "@/components/viewer/use-element-width";
import { ToolButton, ViewerToolbar } from "@/components/viewer/viewer-toolbar";
import { canvasScale, fitWidthScale, keepCenter } from "@/components/viewer/zoom";
import { ZoomControls } from "@/components/viewer/zoom-controls";

GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/legacy/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

/**
 * Decoders for scanned documents, and data for fonts that are not embedded.
 * pdf.js downloads single files from here only when a document needs them.
 * scripts/copy-pdfjs-assets.mjs puts them in place.
 */
const PDFJS_ASSETS = {
  wasmUrl: "/pdfjs/wasm/",
  cMapUrl: "/pdfjs/cmaps/",
  standardFontDataUrl: "/pdfjs/standard_fonts/",
  iccUrl: "/pdfjs/iccs/",
};

/** PDF sizes are in points, 72 per inch. CSS has 96 pixels per inch. */
const PIXELS_PER_POINT = 96 / 72;

interface PdfViewerProps {
  url: string;
  name: string;
  onFailure: (error: unknown) => void;
}

/** Shows one page at a time, which keeps memory use low for long documents. */
export default function PdfViewer({ url, name, onFailure }: PdfViewerProps) {
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [page, setPage] = useState<PDFPageProxy | null>(null);
  const [zoom, setZoom] = useState<"width" | number>("width");
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const shownPage = useRef<PDFPageProxy | null>(null);
  const availableWidth = useElementWidth(containerRef);
  // Lets the effects report a failure without running again when the callback changes.
  const reportFailure = useEffectEvent(onFailure);

  useEffect(() => {
    let isCurrent = true;
    const task = getDocument({ url, ...PDFJS_ASSETS });
    task.promise.then(
      (document) => isCurrent && setPdf(document),
      (error: unknown) => isCurrent && reportFailure(error),
    );
    return () => {
      isCurrent = false;
      void task.destroy();
    };
  }, [url]);

  useEffect(() => {
    let isCurrent = true;
    pdf?.getPage(pageNumber).then(
      (loaded) => isCurrent && setPage(loaded),
      (error: unknown) => isCurrent && reportFailure(error),
    );
    return () => {
      isCurrent = false;
    };
  }, [pdf, pageNumber]);

  const pageWidth = page ? page.getViewport({ scale: PIXELS_PER_POINT }).width : null;
  const fitWidth =
    pageWidth !== null && availableWidth > 0 ? fitWidthScale(pageWidth, availableWidth) : null;
  const scale = zoom === "width" ? fitWidth : zoom;

  useEffect(() => {
    const container = containerRef.current;
    const host = canvasHostRef.current;
    if (!page || !scale || !container || !host) return;

    const size = page.getViewport({ scale: PIXELS_PER_POINT * scale });
    const density = canvasScale(size.width, size.height, Math.min(window.devicePixelRatio, 2));
    const viewport = page.getViewport({ scale: PIXELS_PER_POINT * scale * density });
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.floor(viewport.width));
    canvas.height = Math.max(1, Math.floor(viewport.height));
    canvas.className = "mx-auto block max-w-none bg-white";
    canvas.style.width = `${size.width}px`;
    canvas.style.height = `${size.height}px`;

    let isCurrent = true;
    const render = page.render({ canvas, viewport });
    render.promise.then(
      () => {
        if (!isCurrent) return;
        // The previous canvas stays visible until now, so nothing flickers.
        if (shownPage.current === page) {
          keepCenter(container, () => host.replaceChildren(canvas));
        } else {
          host.replaceChildren(canvas);
          container.scrollTo(0, 0);
          shownPage.current = page;
        }
      },
      (error: unknown) => {
        if (isCurrent && !(error instanceof RenderingCancelledException)) reportFailure(error);
      },
    );
    return () => {
      isCurrent = false;
      render.cancel();
    };
  }, [page, scale]);

  function reset() {
    setZoom("width");
    containerRef.current?.scrollTo(0, 0);
  }

  return (
    <div>
      <ViewerToolbar>
        <ToolButton
          icon={ChevronLeft}
          label="Previous page"
          disabled={pageNumber <= 1}
          onClick={() => setPageNumber((current) => current - 1)}
        />
        <p role="status" className="min-w-24 text-center text-[15px] tabular-nums">
          {pdf && `Page ${pageNumber} of ${pdf.numPages}`}
        </p>
        <ToolButton
          icon={ChevronRight}
          label="Next page"
          disabled={!pdf || pageNumber >= pdf.numPages}
          onClick={() => setPageNumber((current) => current + 1)}
        />
        <ZoomControls
          scale={scale}
          isFitToWidth={zoom === "width"}
          onZoom={setZoom}
          onFitWidth={() => setZoom("width")}
          onReset={reset}
        />
      </ViewerToolbar>
      <div
        ref={containerRef}
        role="region"
        aria-label="PDF preview"
        tabIndex={0}
        className="max-h-[80vh] overflow-auto [scrollbar-gutter:stable] focus-visible:-outline-offset-2"
      >
        {!page && <PreviewMessage>Loading preview</PreviewMessage>}
        <div ref={canvasHostRef} role="img" aria-label={`${name}, page ${pageNumber}`} />
      </div>
    </div>
  );
}
