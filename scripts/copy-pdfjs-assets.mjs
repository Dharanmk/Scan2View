/**
 * Copies the files pdf.js downloads on demand (image decoders, character maps,
 * and standard fonts) to public/pdfjs. Runs after every npm install, so they
 * always match the installed version.
 */
import { cpSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const source = path.dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json"));
const target = path.resolve(import.meta.dirname, "../public/pdfjs");

for (const folder of ["wasm", "cmaps", "standard_fonts", "iccs"]) {
  cpSync(path.join(source, folder), path.join(target, folder), {
    recursive: true,
    // QuickJS runs scripts inside PDF forms, which the viewer does not support.
    filter: (file) => !path.basename(file).startsWith("quickjs"),
  });
}
