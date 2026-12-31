import QRCode from "qrcode";

const OPTIONS = {
  errorCorrectionLevel: "M",
  // The quiet zone scanners need around the code, in modules.
  margin: 4,
  color: { dark: "#000000", light: "#ffffff" },
} as const;

export interface QrCode {
  svgDataUrl: string;
  pngDataUrl: string;
}

export async function createQrCode(content: string): Promise<QrCode> {
  const [svg, pngDataUrl] = await Promise.all([
    QRCode.toString(content, { ...OPTIONS, type: "svg" }),
    QRCode.toDataURL(content, { ...OPTIONS, type: "image/png", width: 1024 }),
  ]);
  return { svgDataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`, pngDataUrl };
}
