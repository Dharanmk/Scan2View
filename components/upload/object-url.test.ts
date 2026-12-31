import { resolveObjectURL } from "node:buffer";
import { expect, it } from "vitest";
import { provideObjectUrl } from "@/components/upload/object-url";

function open(content: string, mimeType: string) {
  let url = "";
  const revoke = provideObjectUrl(new Blob([content]), mimeType, (created) => (url = created));
  return { url, revoke };
}

it("provides the content under the given type", async () => {
  const { url, revoke } = open("<svg/>", "image/svg+xml");
  const blob = resolveObjectURL(url);
  expect(blob?.type).toBe("image/svg+xml");
  expect(await blob?.text()).toBe("<svg/>");
  revoke();
});

it("revokes only its own URL, and tolerates being called twice", () => {
  const previous = open("a", "image/png");
  const next = open("b", "image/png");
  previous.revoke();
  previous.revoke();
  expect(resolveObjectURL(previous.url)).toBeUndefined();
  expect(resolveObjectURL(next.url)).toBeDefined();
  next.revoke();
  expect(resolveObjectURL(next.url)).toBeUndefined();
});
