import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";
import { readPageContext } from "../dist/development/page-context.js";
import { parseJobDescription } from "../../backend/src/services/parser.services.js";

const html = await readFile(new URL("./fixtures/ey.html", import.meta.url), "utf8");
const sourceUrl = "https://careers.ey.com/ey/job/San-Jose-Support-Services-CA-95110/1457306333/";

test("EY captures the complete posting without selecting page text or fetching", async () => {
  const dom = new JSDOM(html, { url: sourceUrl, runScripts: "outside-only" });
  dom.window.Element.prototype.getClientRects = () => [{ width: 400, height: 100 }];
  try {
    // Chrome injects the serialized function with no extension module globals.
    const context = await dom.window.eval(`(${readPageContext.toString()})(0)`);
    assert.equal(context.sourceUrl, sourceUrl);
    assert.equal(context.pageTitle, "Support Services");
    const parsed = parseJobDescription(context);
    assert.equal(parsed.parsedTitle, "Support Services");
    assert.equal(parsed.parsedCompany, "EY");
    assert.equal(parsed.parsedLocation, "San Jose, CA, US");
    assert.equal(parsed.parsedSalaryMin, 62300);
    assert.equal(parsed.parsedSalaryMax, 102700);
    assert.match(parsed.parsedDescription, /Technical Responsibilities/);
    assert.match(parsed.parsedDescription, /ssc\.customersupport@ey\.com/);
    assert.doesNotMatch(context.rawText, /Cookie information|Modify Cookie|Reject All Cookies|Deutsch|Sign in|Nearest Major Market|Search jobs/);
  } finally { dom.window.close(); }
});
