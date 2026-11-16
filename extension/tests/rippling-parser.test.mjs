import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";
import { readPageContext } from "../dist/development/page-context.js";
import { parseJobDescription } from "../../backend/src/services/parser.services.js";

const html = await readFile(new URL("./fixtures/rippling-aiprise.html", import.meta.url), "utf8");
const sourceUrl = "https://ats.rippling.com/aiprise/jobs/66deb42c-e5b8-4340-b15e-80b1b9f0169f?utm_source=chatgpt.com";

async function capture(document, url = sourceUrl, setup = () => {}, waitMs = 0) {
  const dom = new JSDOM(document, { url, runScripts: "outside-only" });
  dom.window.Element.prototype.getClientRects = () => [{ width: 400, height: 100 }];
  try {
    setup(dom.window);
    return await dom.window.eval(`(${readPageContext.toString()})(${waitMs})`);
  } finally { dom.window.close(); }
}

test("Rippling captures the rendered posting without requiring selected text", async () => {
  for (const hostname of ["ats.rippling.com", "ats.us1.rippling.com", "ats.eu1.rippling.com"]) {
    const context = await capture(html, sourceUrl.replace("ats.rippling.com", hostname));
    assert.equal(context.pageTitle, "Software Engineer I");
    const parsed = parseJobDescription(context);
    assert.equal(parsed.parsedTitle, "Software Engineer I");
    assert.equal(parsed.parsedCompany, "AiPrise");
    assert.equal(parsed.parsedLocation, "SAN JOSE, CA");
    assert.equal(parsed.source, "Rippling");
    assert.equal(parsed.parsedSalaryMin, null);
    assert.equal(parsed.parsedSalaryMax, null);
    assert.match(parsed.parsedDescription, /Role Overview/);
    assert.match(parsed.parsedDescription, /System Design Interview/);
    assert.match(parsed.parsedDescription, /About AiPrise Inc\./);
    assert.doesNotMatch(parsed.parsedDescription, /Careers at|Apply now|Share on:|Company: Company|Location: Location/);
  }
});

test("Rippling rejects stale data, incomplete details, and hidden descriptions", async () => {
  const documents = [
    html.replace(/"uuid":"[^"]+"/, '"uuid":"another-job"'),
    html.replace(/"slug":"aiprise"/g, '"slug":"another-board"'),
    html.replace(/<h1[^>]*>[^<]*<\/h1>/, "<h1>Sales Manager</h1>"),
    html.replace('class="ATS_htmlPreview"', 'class="ATS_htmlPreview" hidden'),
    html.replace(/<script\b[^>]*id="__NEXT_DATA__"[^>]*>[\s\S]*?<\/script>/i, '<script id="__NEXT_DATA__">{broken</script>'),
  ];
  for (const document of documents) assert.match((await capture(document)).error, /Rippling/);
});

test("Rippling waits for hydration and catches navigation during capture", async () => {
  const context = await capture(html, sourceUrl, (window) => {
    const script = window.document.querySelector("#__NEXT_DATA__");
    const payload = script.textContent;
    script.textContent = "{}";
    window.setTimeout(() => { script.textContent = payload; }, 30);
  }, 500);
  assert.equal(context.pageTitle, "Software Engineer I");
  const changed = await capture(html, sourceUrl, (window) => {
    window.setTimeout(() => window.history.replaceState({}, "", "/aiprise/jobs/another-job"), 30);
  }, 500);
  assert.match(changed.error, /changed during capture/);
});

test("Rippling capture is restricted to genuine posting hosts", async () => {
  const context = await capture(html, sourceUrl.replace("ats.rippling.com", "ats.rippling.com.example.com"));
  assert.equal(context.rawText, "");
});
