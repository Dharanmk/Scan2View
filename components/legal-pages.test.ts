import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import PrivacyPage from "@/app/privacy/page";
import TermsPage from "@/app/terms/page";
import { SiteFooter } from "@/components/site-footer";

const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

describe.each([
  ["privacy", PrivacyPage],
  ["terms", TermsPage],
])("the %s page", (_name, Page) => {
  const text = textOf(renderToStaticMarkup(createElement(Page)));

  it("begins with the draft banner", () => {
    expect(text).toMatch(/^Draft\. Must be reviewed by a lawyer before launch\./);
  });

  it("states the retention rules", () => {
    expect(text).toContain("1, 7, or 30 days");
    expect(text).toContain("expires after one hour");
  });
});

it("links to both pages in the footer", () => {
  const html = renderToStaticMarkup(createElement(SiteFooter));
  expect(html).toContain('href="/privacy"');
  expect(html).toContain('href="/terms"');
});
