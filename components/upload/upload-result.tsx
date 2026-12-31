"use client";

import { Download } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { buttonClass } from "@/components/button";
import { LocalTime } from "@/components/local-time";
import { CopyButton } from "@/components/upload/copy-button";
import { DeleteControl } from "@/components/upload/delete-control";
import type { PublishedFile } from "@/lib/files/types";
import { createQrCode, type QrCode } from "@/lib/qr/qr";

interface UploadResultProps {
  result: PublishedFile & { token: string };
  onReset: () => void;
}

export function UploadResult({ result, onReset }: UploadResultProps) {
  const [qrCode, setQrCode] = useState<QrCode | null>(null);
  const [qrFailed, setQrFailed] = useState(false);
  const [isDeleted, setIsDeleted] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    let isCurrent = true;
    createQrCode(result.viewerUrl).then(
      (code) => isCurrent && setQrCode(code),
      () => isCurrent && setQrFailed(true),
    );
    return () => {
      isCurrent = false;
    };
  }, [result.viewerUrl]);

  // The control that had focus is gone, so announce the new state instead.
  useEffect(() => headingRef.current?.focus(), [isDeleted]);

  const downloadName = `${result.fileName.replace(/\.[^.]+$/, "")}-qr`;

  return (
    <section className="max-w-2xl rounded-card border border-border bg-surface p-4 sm:p-6">
      <h2 ref={headingRef} tabIndex={-1} className="text-xl font-semibold tracking-tight outline-none">
        {isDeleted ? "File deleted" : "Your QR code is ready"}
      </h2>
      <p className="mt-1 text-muted wrap-anywhere">{result.fileName}</p>

      {isDeleted ? (
        <p className="mt-4">The link and the QR code no longer work.</p>
      ) : (
        <>
          <div className="mt-6 flex flex-col gap-6 sm:flex-row">
            <div className="size-48 shrink-0 overflow-hidden rounded-card border border-border bg-white">
              {qrCode && (
                // eslint-disable-next-line @next/next/no-img-element -- a data URL needs no optimization
                <img src={qrCode.svgDataUrl} alt="QR code for the viewer link" className="size-full" />
              )}
            </div>
            <div className="min-w-0">
              <h3 className="font-medium">Viewer link</h3>
              <a href={result.viewerUrl} className="mt-1 block text-[15px] underline wrap-anywhere">
                {result.viewerUrl}
              </a>
              <h3 className="mt-4 font-medium">Expires</h3>
              <p className="mt-1 text-[15px]">
                <LocalTime iso={result.expiresAt} />
              </p>
            </div>
          </div>

          {qrFailed && (
            <p role="alert" className="mt-4 text-[15px] text-error">
              The QR code could not be created. The viewer link still works.
            </p>
          )}

          <div className="mt-6 flex flex-wrap gap-2">
            {qrCode && (
              <>
                <a href={qrCode.pngDataUrl} download={`${downloadName}.png`} className={buttonClass()}>
                  <Download aria-hidden="true" className="size-4" />
                  Download PNG
                </a>
                <a
                  href={qrCode.svgDataUrl}
                  download={`${downloadName}.svg`}
                  className={buttonClass("secondary")}
                >
                  <Download aria-hidden="true" className="size-4" />
                  Download SVG
                </a>
              </>
            )}
            <CopyButton text={result.viewerUrl} />
          </div>

          <div className="mt-6 border-t border-border pt-6">
            <DeleteControl
              id={result.id}
              token={result.token}
              onDeleted={() => setIsDeleted(true)}
            />
            <p className="mt-3 text-[15px] text-muted">
              You can delete the file early only from this page. After you leave, it stays available
              until it expires.
            </p>
          </div>
        </>
      )}

      <button type="button" onClick={onReset} className={`${buttonClass("secondary")} mt-6`}>
        Upload another file
      </button>
    </section>
  );
}
