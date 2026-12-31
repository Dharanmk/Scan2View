import { describe, expect, it } from "vitest";
import { attachmentDisposition } from "@/lib/http/content-disposition";
import { BodyTooLargeError, InvalidFormDataError, readFormData } from "@/lib/http/form-data";
import { sanitizeFileName, uploadRequestSchema } from "@/lib/validation/upload-request";

function formRequest(size: number): Request {
  const body = new FormData();
  body.set("file", new File([new Uint8Array(size)], "a.pdf"));
  return new Request("http://localhost/api/files", { method: "POST", body });
}

describe("readFormData", () => {
  it("parses a body within the limit", async () => {
    const form = await readFormData(formRequest(1000), 2000);
    expect((form.get("file") as File).size).toBe(1000);
  });

  it("stops an oversized body that declares no length", async () => {
    const request = formRequest(5000);
    expect(request.headers.get("content-length")).toBeNull();
    await expect(readFormData(request, 2000)).rejects.toBeInstanceOf(BodyTooLargeError);
  });

  it("rejects an oversized declared length without reading", async () => {
    const request = new Request("http://localhost", {
      method: "POST",
      body: "x",
      headers: { "content-length": "9999" },
    });
    await expect(readFormData(request, 2000)).rejects.toBeInstanceOf(BodyTooLargeError);
    expect(request.bodyUsed).toBe(false);
  });

  it("rejects a body that is not form data", async () => {
    const request = new Request("http://localhost", { method: "POST", body: "{}" });
    await expect(readFormData(request, 2000)).rejects.toBeInstanceOf(InvalidFormDataError);
  });
});

describe("attachmentDisposition", () => {
  it("encodes quotes, line breaks, and non-ASCII characters", () => {
    expect(attachmentDisposition('a"b\r\nü (1).pdf')).toBe(
      "attachment; filename=\"a_b___ (1).pdf\"; filename*=UTF-8''a%22b%0D%0A%C3%BC%20%281%29.pdf",
    );
  });
});

describe("upload request", () => {
  it.each([
    ["../../etc/plan.pdf", "plan.pdf"],
    ["C:\\temp\\plan.pdf", "plan.pdf"],
    ["photo\u202Efdp.exe", "photofdp.exe"],
    ["a\u0000b\n.pdf", "ab.pdf"],
  ])("sanitizes %j", (input, expected) => {
    expect(sanitizeFileName(input)).toBe(expected);
  });

  const file = new File(["x"], "a.pdf");

  it.each(["1", "7", "30"])("accepts a retention of %s", (retentionDays) => {
    expect(uploadRequestSchema.parse({ file, retentionDays }).retentionDays).toBe(Number(retentionDays));
  });

  it.each(["", "2", "7.0", "365", undefined])("rejects a retention of %j", (retentionDays) => {
    expect(uploadRequestSchema.safeParse({ file, retentionDays }).success).toBe(false);
  });

  it("rejects a text field in place of the file", () => {
    expect(uploadRequestSchema.safeParse({ file: "a.pdf", retentionDays: "7" }).success).toBe(false);
  });
});
