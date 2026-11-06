import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";
import { readPageContext } from "../dist/development/page-context.js";
import { extractJobPageDataFromHtml, parseJobDescription } from "../../backend/src/services/parser.services.js";

// Only public job fields from the supplied page; account/profile data omitted.
const html = await readFile(new URL("./fixtures/workatastartup.html", import.meta.url), "utf8");
const sourceUrl = "https://www.workatastartup.com/jobs/112528";
function check(context) {
  const parsed = parseJobDescription({ ...context, sourceUrl });
  assert.equal(parsed.parsedTitle, "Backend Engineer");
  assert.equal(parsed.parsedCompany, "Mintlify");
  assert.equal(parsed.parsedLocation, "San Francisco");
  assert.equal(parsed.parsedSalaryMin, 130000);
  assert.equal(parsed.parsedSalaryMax, 200000);
  assert.equal(parsed.source, "Work at a Startup");
  assert.match(parsed.parsedDescription, /Alaska, Hawaii/);
  assert.match(parsed.parsedDescription, /401k/);
  assert.doesNotMatch(parsed.parsedDescription, /Alliances Manager|Customer Success Manager/);
}
test("Work at a Startup imports selected job fields, not related jobs or benefit numbers", () => {
  const result = extractJobPageDataFromHtml(html, sourceUrl);
  check(result);
  check({ ...result, fetchResult: { success: true, structured: result.structured } });
});
test("Work at a Startup captures the matching page payload without a selection", async () => {
  const dom = new JSDOM(html, { url: sourceUrl, runScripts: "outside-only" });
  try { check(await dom.window.eval(`(${readPageContext.toString()})(0)`)); }
  finally { dom.window.close(); }
});
test("Work at a Startup rejects stale and malformed payloads", async () => {
  for (const value of [html.replace('112528', '999999'), '<div data-page="invalid"></div>']) {
    assert.equal(extractJobPageDataFromHtml(value, sourceUrl).rawText, "");
    const dom = new JSDOM(value, { url: sourceUrl, runScripts: "outside-only" });
    try { assert.ok((await dom.window.eval(`(${readPageContext.toString()})(0)`)).error); }
    finally { dom.window.close(); }
  }
  assert.equal(parseJobDescription({ sourceUrl: "https://workatastartup.com.example.org/jobs/112528" }).source, null);
});
