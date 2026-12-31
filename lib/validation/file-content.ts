import { FILE_FORMATS, type FormatId, formatFromFileName } from "@/lib/validation/file-formats";

export type ContentCheck =
  | { ok: true; mimeType: string }
  | { ok: false; message: string };

const UNSUPPORTED = "This file type is not supported.";
const EXTERNAL_FILES =
  "This glTF model refers to separate files, which cannot be uploaded with it. Export it as a single GLB file instead.";

function startsWith(bytes: Buffer, signature: string | number[], offset = 0): boolean {
  const expected =
    typeof signature === "string" ? Buffer.from(signature, "latin1") : Buffer.from(signature);
  return bytes.subarray(offset, offset + expected.length).equals(expected);
}

/** Decodes as text, or returns null for binary data. Latin-1 never fails on odd comments. */
function asText(bytes: Buffer): string | null {
  if (bytes.includes(0)) return null;
  const hasBom = startsWith(bytes, [0xef, 0xbb, 0xbf]);
  return bytes.toString("latin1", hasBom ? 3 : 0);
}

function isSvg(bytes: Buffer): boolean {
  let rest = asText(bytes)?.trimStart();
  if (rest === undefined) return false;
  // Skip the XML declaration, comments, and doctype that may precede the root element.
  for (;;) {
    const end: number | undefined = rest.startsWith("<!--")
      ? rest.indexOf("-->") + 3
      : rest.startsWith("<?")
        ? rest.indexOf("?>") + 2
        : /^<!doctype svg[^>[]*>/i.exec(rest)?.[0].length;
    if (end === undefined) return /^<svg[\s>]/.test(rest);
    if (end < 4) return false;
    rest = rest.slice(end).trimStart();
  }
}

function isStl(bytes: Buffer): boolean {
  // Binary STL has no signature, but its triangle count must explain its exact size.
  if (bytes.length > 84 && bytes.length === 84 + bytes.readUInt32LE(80) * 50) return true;
  const text = asText(bytes);
  return text !== null && /^\s*solid\b/i.test(text) && /\bfacet\s+normal\b/i.test(text);
}

const OBJ_STATEMENT =
  /^(?:#|(?:v|vt|vn|vp|f|l|p|o|g|s|mg|mtllib|usemtl|usemap|maplib|cstype|deg|surf|curv|curv2|parm|trim|hole|end|bevel|c_interp|d_interp|lod)(?:\s|$))/;

function isObj(bytes: Buffer): boolean {
  const text = asText(bytes);
  if (text === null || !/^[ \t]*v[ \t]+[-+.\d]/m.test(text)) return false;
  const firstLines = text.slice(0, 16_384).split(/\r?\n/).slice(0, 100);
  return firstLines
    .slice(0, text.length > 16_384 ? -1 : undefined)
    .map((line) => line.trim())
    .every((line) => line === "" || OBJ_STATEMENT.test(line));
}

type GltfCheck = "valid" | "invalid" | "external";

function checkGltfJson(json: string): GltfCheck {
  let document: unknown;
  try {
    document = JSON.parse(json);
  } catch {
    return "invalid";
  }
  if (typeof document !== "object" || document === null) return "invalid";

  const { asset, buffers, images } = document as Record<string, unknown>;
  const version = (asset as { version?: unknown } | null | undefined)?.version;
  if (typeof version !== "string" || !version.startsWith("2.")) return "invalid";

  const resources = [buffers, images].flatMap((list) => (Array.isArray(list) ? list : []));
  const hasExternal = resources.some((resource: { uri?: unknown } | null) => {
    const uri = resource?.uri;
    return uri !== undefined && !(typeof uri === "string" && /^data:/i.test(uri));
  });
  return hasExternal ? "external" : "valid";
}

function checkGlb(bytes: Buffer): GltfCheck {
  const isGlb2 =
    bytes.length >= 20 &&
    startsWith(bytes, "glTF") &&
    bytes.readUInt32LE(4) === 2 &&
    bytes.readUInt32LE(8) === bytes.length &&
    startsWith(bytes, "JSON", 16);
  if (!isGlb2) return "invalid";
  return checkGltfJson(bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)));
}

function is3mf(bytes: Buffer): boolean {
  return (
    startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]) &&
    bytes.includes("[Content_Types].xml") &&
    bytes.includes(".model")
  );
}

function isDxf(bytes: Buffer): boolean {
  if (startsWith(bytes, "AutoCAD Binary DXF\r\n\x1a\0")) return true;
  const lines = asText(bytes)?.slice(0, 16_384).split(/\r?\n/).map((line) => line.trim());
  if (!lines) return false;
  // Group code 999 marks a comment; pairs of code and value follow each other.
  let index = 0;
  while (lines[index] === "999") index += 2;
  return lines[index] === "0" && lines[index + 1] === "SECTION";
}

function checkFormat(format: FormatId, bytes: Buffer): boolean | "external" {
  switch (format) {
    case "pdf":
      return startsWith(bytes, "%PDF-");
    case "png":
      return startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case "jpeg":
      return startsWith(bytes, [0xff, 0xd8, 0xff]);
    case "webp":
      return startsWith(bytes, "RIFF") && startsWith(bytes, "WEBP", 8);
    case "svg":
      return isSvg(bytes);
    case "stl":
      return isStl(bytes);
    case "obj":
      return isObj(bytes);
    case "glb":
    case "gltf": {
      const result = format === "glb" ? checkGlb(bytes) : checkGltfJson(bytes.toString("utf8"));
      return result === "external" ? "external" : result === "valid";
    }
    case "step":
      return /^\s*ISO-10303-21;/.test(asText(bytes.subarray(0, 1024)) ?? "");
    case "3mf":
      return is3mf(bytes);
    case "dxf":
      return isDxf(bytes);
  }
}

/**
 * Confirms that the content really is what the extension claims. Formats that
 * have no magic bytes (STL, OBJ, SVG, glTF, DXF) are checked by structure.
 */
export function checkFileContent(fileName: string, content: Uint8Array): ContentCheck {
  const format = formatFromFileName(fileName);
  if (!format) return { ok: false, message: UNSUPPORTED };

  const bytes = Buffer.from(content.buffer, content.byteOffset, content.byteLength);
  const result = checkFormat(format, bytes);
  if (result === "external") return { ok: false, message: EXTERNAL_FILES };
  if (!result) {
    const extension = fileName.slice(fileName.lastIndexOf(".")).toLowerCase();
    return {
      ok: false,
      message: `The content of this file does not match its ${extension} extension. It may be renamed or damaged.`,
    };
  }
  return { ok: true, mimeType: FILE_FORMATS[format].mimeType };
}
