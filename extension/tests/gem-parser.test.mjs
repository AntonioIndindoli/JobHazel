import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";
import { readPageContext } from "../dist/development/page-context.js";
import { extractJobPageDataFromHtml, parseJobDescription } from "../../backend/src/services/parser.services.js";

const html = await readFile(new URL("./fixtures/gem.html", import.meta.url), "utf8");
const sourceUrl = "https://jobs.gem.com/-joinforage/am9icG9zdDqhOGiI5ct6xOdD_4GH-6t3";
function check(context) {
  const parsed = parseJobDescription({ ...context, sourceUrl });
  assert.equal(parsed.parsedTitle, "New Grad, Software Engineer");
  assert.equal(parsed.parsedCompany, "Forage");
  assert.equal(parsed.parsedLocation, "San Francisco-HQ • New York");
  assert.equal(parsed.source, "Gem");
  assert.equal(parsed.parsedSalaryMin, 125000);
  assert.equal(parsed.parsedSalaryMax, 145000);
  assert.match(parsed.parsedDescription, /About Us/);
  assert.match(parsed.parsedDescription, /E-Verify Notice/);
  assert.doesNotMatch(parsed.parsedDescription, /Congratulations|has been received|Req ID|View all jobs/);
}
test("Gem HTML imports all description sections and employer fields", () => {
  check(extractJobPageDataFromHtml(html, sourceUrl));
  check(extractJobPageDataFromHtml(html.replace(/-(\d+)/g, "-999"), sourceUrl));
});
test("Gem captures rendered content without a selection", async () => {
  const dom = new JSDOM(html, { url: sourceUrl, runScripts: "outside-only" });
  dom.window.Element.prototype.getClientRects = () => [{ width: 400, height: 100 }];
  try { check(await dom.window.eval(`(${readPageContext.toString()})(0)`)); }
  finally { dom.window.close(); }
});
test("Gem is a source, never inferred as the employer from the host", () => {
  assert.notEqual(parseJobDescription({ sourceUrl }).parsedCompany, "Gem");
  assert.equal(parseJobDescription({ sourceUrl: "https://jobs.gem.com.example.org/job" }).source, null);
});
