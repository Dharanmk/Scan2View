export type PreviewKind = "image" | "pdf" | "model" | "none";

interface FileFormat {
  extensions: readonly string[];
  mimeType: string;
  preview: PreviewKind;
}

export const FILE_FORMATS = {
  pdf: { extensions: [".pdf"], mimeType: "application/pdf", preview: "pdf" },
  png: { extensions: [".png"], mimeType: "image/png", preview: "image" },
  jpeg: { extensions: [".jpg", ".jpeg"], mimeType: "image/jpeg", preview: "image" },
  webp: { extensions: [".webp"], mimeType: "image/webp", preview: "image" },
  svg: { extensions: [".svg"], mimeType: "image/svg+xml", preview: "image" },
  stl: { extensions: [".stl"], mimeType: "model/stl", preview: "model" },
  obj: { extensions: [".obj"], mimeType: "model/obj", preview: "model" },
  glb: { extensions: [".glb"], mimeType: "model/gltf-binary", preview: "model" },
  gltf: { extensions: [".gltf"], mimeType: "model/gltf+json", preview: "model" },
  step: { extensions: [".step", ".stp"], mimeType: "model/step", preview: "none" },
  "3mf": { extensions: [".3mf"], mimeType: "model/3mf", preview: "none" },
  dxf: { extensions: [".dxf"], mimeType: "image/vnd.dxf", preview: "none" },
} as const satisfies Record<string, FileFormat>;

export type FormatId = keyof typeof FILE_FORMATS;

const entries = Object.entries(FILE_FORMATS) as [FormatId, FileFormat][];

export const ACCEPTED_EXTENSIONS: readonly string[] = entries.flatMap(
  ([, format]) => format.extensions,
);

export function formatFromFileName(name: string): FormatId | null {
  const lowerName = name.toLowerCase();
  const match = entries.find(([, format]) =>
    format.extensions.some((extension) => lowerName.endsWith(extension)),
  );
  return match?.[0] ?? null;
}

export function previewKindFromMimeType(mimeType: string): PreviewKind {
  return entries.find(([, format]) => format.mimeType === mimeType)?.[1].preview ?? "none";
}
