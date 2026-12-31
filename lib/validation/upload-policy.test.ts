import { describe, expect, it } from "vitest";
import { MAX_UPLOAD_BYTES, precheckFile } from "@/lib/validation/upload-policy";

describe("precheckFile", () => {
  it.each(["plan.pdf", "PART.STL", "my.part.v2.glb"])("accepts %s", (name) => {
    expect(precheckFile({ name, size: 1 })).toBeNull();
  });

  it.each(["setup.exe", "page.html", "pdf", "plan.pdf.exe"])("rejects the type of %s", (name) => {
    expect(precheckFile({ name, size: 1 })).toMatch(/not supported/);
  });

  it("rejects an empty file", () => {
    expect(precheckFile({ name: "a.pdf", size: 0 })).toMatch(/empty/);
  });

  it("accepts exactly the size limit and rejects one byte more", () => {
    expect(precheckFile({ name: "a.pdf", size: MAX_UPLOAD_BYTES })).toBeNull();
    expect(precheckFile({ name: "a.pdf", size: MAX_UPLOAD_BYTES + 1 })).toMatch(/25 MB/);
  });
});
