import { describe, expect, it } from "vitest";
import { checkFileContent } from "@/lib/validation/file-content";

const text = (value: string) => new TextEncoder().encode(value);
const bytes = (...values: number[]) => Uint8Array.from(values);

function binaryStl(triangles: number, extraBytes = 0): Uint8Array {
  const buffer = Buffer.alloc(84 + triangles * 50 + extraBytes);
  buffer.writeUInt32LE(triangles, 80);
  return buffer;
}

function glb(document: object): Uint8Array {
  const json = JSON.stringify(document);
  const body = Buffer.from(json.padEnd(Math.ceil(json.length / 4) * 4));
  const header = Buffer.alloc(20);
  header.write("glTF", 0, "latin1");
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(20 + body.length, 8);
  header.writeUInt32LE(body.length, 12);
  header.write("JSON", 16, "latin1");
  return Buffer.concat([header, body]);
}

const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0);
const ASCII_STL = text("solid part\n facet normal 0 0 1\n  outer loop\n");
const GLTF = { asset: { version: "2.0" } };

describe("checkFileContent", () => {
  it.each<[string, Uint8Array, string]>([
    ["a.pdf", text("%PDF-1.7\n"), "application/pdf"],
    ["a.PNG", PNG, "image/png"],
    ["a.jpg", bytes(0xff, 0xd8, 0xff, 0xe0), "image/jpeg"],
    ["a.jpeg", bytes(0xff, 0xd8, 0xff, 0xdb), "image/jpeg"],
    ["a.webp", text("RIFF1234WEBPVP8 "), "image/webp"],
    ["a.svg", text('<svg xmlns="http://www.w3.org/2000/svg"/>'), "image/svg+xml"],
    ["b.svg", text('\uFEFF<?xml version="1.0"?>\n<!-- hi -->\n<!DOCTYPE svg PUBLIC "x" "y">\n<svg></svg>'), "image/svg+xml"],
    ["a.stl", binaryStl(2), "model/stl"],
    ["b.stl", ASCII_STL, "model/stl"],
    ["a.obj", text("# cube\r\nmtllib a.mtl\r\no cube\r\nv 0 0 0\r\nv 1.5 -2 .3\r\nf 1 2 1\r\n"), "model/obj"],
    ["a.glb", glb(GLTF), "model/gltf-binary"],
    ["a.gltf", text(JSON.stringify({ ...GLTF, buffers: [{ uri: "data:;base64,AA==" }] })), "model/gltf+json"],
    ["a.step", text("ISO-10303-21;\nHEADER;"), "model/step"],
    ["a.3mf", text("PK\u0003\u0004[Content_Types].xml 3D/3dmodel.model"), "model/3mf"],
    ["a.dxf", text("999\r\ncomment\r\n  0\r\nSECTION\r\n  2\r\nHEADER"), "image/vnd.dxf"],
  ])("accepts a real %s", (name, content, mimeType) => {
    expect(checkFileContent(name, content)).toEqual({ ok: true, mimeType });
  });

  it.each<[string, string, Uint8Array]>([
    ["a PNG renamed to PDF", "a.pdf", PNG],
    ["a PDF renamed to PNG", "a.png", text("%PDF-1.7")],
    ["an executable renamed to STL", "a.stl", text("MZ\u0000\u0000 not a model")],
    ["HTML renamed to SVG", "a.svg", text("<html><svg></svg></html>")],
    ["an unterminated SVG comment", "a.svg", text("<!-- <svg>")],
    ["HTML renamed to OBJ", "a.obj", text("<script>\nv 1 2 3\n</script>")],
    ["an STL with a wrong triangle count", "a.stl", binaryStl(2, 7)],
    ["an STL with no triangles", "a.stl", binaryStl(0)],
    ["a truncated GLB", "a.glb", glb(GLTF).subarray(0, -4)],
    ["a glTF 1.0 file", "a.gltf", text('{"asset":{"version":"1.0"}}')],
    ["JSON that is not glTF", "a.gltf", text("[null]")],
    ["a plain ZIP renamed to 3MF", "a.3mf", text("PK\u0003\u0004hello.txt")],
    ["a signature shorter than expected", "a.png", bytes(0x89, 0x50)],
  ])("rejects %s", (_label, name, content) => {
    expect(checkFileContent(name, content)).toMatchObject({
      ok: false,
      message: expect.stringContaining("does not match"),
    });
  });

  it.each([
    ["a.gltf", text(JSON.stringify({ ...GLTF, buffers: [{ uri: "part.bin" }] }))],
    ["a.glb", glb({ ...GLTF, images: [{ uri: "https://example.com/track.png" }] })],
  ])("explains that %s needs separate files", (name, content) => {
    expect(checkFileContent(name, content)).toMatchObject({
      ok: false,
      message: expect.stringContaining("separate files"),
    });
  });

  it("rejects unknown extensions", () => {
    expect(checkFileContent("a.exe", text("MZ"))).toMatchObject({ ok: false });
  });
});
