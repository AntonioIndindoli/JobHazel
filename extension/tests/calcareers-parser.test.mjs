import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";
import { readPageContext } from "../dist/development/page-context.js";
import { parseJobDescription } from "../../backend/src/services/parser.services.js";

const html = await readFile(new URL("./fixtures/calcareers.html", import.meta.url), "utf8");
const sourceUrl = "https://calcareers.ca.gov/CalHrPublic/Jobs/JobPosting.aspx?q=Test%2BCase%2FJob%3D";
async function capture(body, url = sourceUrl) {
  const dom = new JSDOM(body, { url, runScripts: "outside-only" });
  dom.window.Element.prototype.getClientRects = () => [{ width: 400, height: 100 }];
  try { return await dom.window.eval(`(${readPageContext.toString()})(0)`); }
  finally { dom.window.close(); }
}

test("CalCareers captures the complete posting without a text selection", async () => {
  const context = await capture(html);
  assert.equal(context.sourceUrl, sourceUrl);
  assert.equal(context.pageTitle, "Software Application Developer");
  assert.doesNotMatch(context.rawText, /Meta Tags|Site Search|Print Job|Back to Top|View Application/);
  const parsed = parseJobDescription(context);
  assert.equal(parsed.parsedTitle, "Software Application Developer");
  assert.equal(parsed.parsedCompany, "Franchise Tax Board");
  assert.equal(parsed.parsedLocation, "Sacramento County");
  assert.equal(parsed.parsedSalaryMin, 78156);
  assert.equal(parsed.parsedSalaryMax, 126444);
  assert.equal(parsed.source, "CalCareers");
  assert.match(parsed.parsedDescription, /PEGA Framework/);
  assert.match(parsed.parsedDescription, /Required Application Package Documents/);
  assert.match(parsed.parsedDescription, /Equal Opportunity Employer/);
});

test("CalCareers capture asks for a retry when the posting is unavailable", async () => {
  const result = await capture("<title>Meta Tags — Preview, Edit and Generate</title><main>Sign in</main>");
  assert.match(result.error, /CalCareers posting/);
  assert.equal(result.rawText, undefined);
});

for (const [fixture, url] of [
  ["calcareers-print", "https://calcareers.ca.gov/CalHrPublic/Jobs/JobPostingPrint.aspx?SuppressAutoPrint=true&jcid=537133"],
  ["calcareers-calrecycle", "https://calcareers.ca.gov/CalHrPublic/Jobs/JobPosting.aspx?JobControlId=537133"],
]) {
  test(`${fixture} captures CalRecycle without needing a server fetch`, async () => {
    const body = await readFile(new URL(`./fixtures/${fixture}.html`, import.meta.url), "utf8");
    const context = await capture(body, url);
    assert.equal(context.sourceUrl, url);
    assert.equal(context.pageTitle, "Information Technology Specialist I");
    const parsed = parseJobDescription(context);
    assert.equal(parsed.parsedCompany, "Department of Resources Recycling & Recovery");
    assert.equal(parsed.parsedLocation, "Sacramento County");
    assert.equal(parsed.parsedSalaryMin, 78156);
    assert.equal(parsed.parsedSalaryMax, 126444);
    assert.match(parsed.parsedDescription, /Statement of Qualifications/);
    assert.match(parsed.parsedDescription, /Equal Opportunity Employer/);
    assert.doesNotMatch(context.rawText, /Start Chat|Open Chat|Back to Top|Meta Tags/);
  });
}
