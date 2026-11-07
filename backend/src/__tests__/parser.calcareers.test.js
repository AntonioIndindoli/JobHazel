import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import axios from "axios";
import dns from "node:dns/promises";
import { extractJobPageDataFromHtml, parseJobDescription, parseJobDescriptionWithFetch } from "../services/parser.services.js";

const html = await readFile(new URL("../../../extension/tests/fixtures/calcareers.html", import.meta.url), "utf8");
const rawText = await readFile(new URL("../../../extension/tests/fixtures/calcareers.txt", import.meta.url), "utf8");
const sourceUrl = "https://calcareers.ca.gov/CalHrPublic/Jobs/JobPosting.aspx?q=Test%2BCase%2FJob%3D";

function assertPosting(parsed) {
  assert.equal(parsed.parsedTitle, "Software Application Developer");
  assert.equal(parsed.parsedCompany, "Franchise Tax Board");
  assert.equal(parsed.parsedLocation, "Sacramento County");
  assert.equal(parsed.source, "CalCareers");
  assert.equal(parsed.parsedSalaryMin, 78156);
  assert.equal(parsed.parsedSalaryMax, 126444);
  assert.match(parsed.parsedDescription, /\$6,513\.00 - \$10,537\.00 per Month/);
  assert.match(parsed.parsedDescription, /Job Description and Duties/);
  assert.match(parsed.parsedDescription, /PEGA Framework/);
  assert.match(parsed.parsedDescription, /Required Application Package Documents/);
  assert.match(parsed.parsedDescription, /Examination Information/);
  assert.match(parsed.parsedDescription, /Equal Opportunity Employer/);
  assert.doesNotMatch(parsed.parsedDescription, /Meta Tags|Site Search|State Seal Logo|Back to Top|Start Chat/);
  assert.equal(new URL(parsed.sourceUrl).searchParams.get("q"), "Test+Case/Job=");
}

test("CalCareers pasted text overrides placeholder metadata and uses the primary monthly salary", () => {
  assertPosting(parseJobDescription({ sourceUrl, rawText, pageTitle: "Meta Tags — Preview, Edit and Generate" }));
});

test("CalCareers URL import ignores placeholder metadata and preserves the encrypted query", async (t) => {
  t.mock.method(dns, "lookup", async () => [{ address: "93.184.216.34", family: 4 }]);
  t.mock.method(axios, "get", async (url) => {
    assert.equal(new URL(url).searchParams.get("q"), "Test+Case/Job=");
    return { status: 200, headers: { "content-type": "text/html" }, data: html };
  });
  const parsed = await parseJobDescriptionWithFetch({ sourceUrl });
  assert.equal(parsed.fetchResult.success, true);
  assertPosting(parsed);
});

test("CalCareers HTML is parsed without a fetch-result wrapper", () => {
  assertPosting(parseJobDescription({ ...extractJobPageDataFromHtml(html, sourceUrl), sourceUrl }));
});

test("CalCareers print URLs and missing optional fields are supported", () => {
  const url = "https://www.calcareers.ca.gov/CalHrPublic/Jobs/JobPostingPrint.aspx?jcid=535137";
  const page = extractJobPageDataFromHtml(html.replace(/<span id="lblPrimarySalary">[^<]*<\/span>/, ""), url);
  const parsed = parseJobDescription({ ...page, sourceUrl: url });
  assert.equal(parsed.parsedTitle, "Software Application Developer");
  assert.equal(parsed.parsedSalaryMin, null);
  assert.equal(parsed.parsedSalaryMax, null);
});

test("CalCareers missing job content fails instead of returning placeholder metadata", async (t) => {
  t.mock.method(dns, "lookup", async () => [{ address: "93.184.216.34", family: 4 }]);
  t.mock.method(axios, "get", async () => ({ status: 200, headers: { "content-type": "text/html" }, data: "<title>Meta Tags — Preview, Edit and Generate</title><nav>Job Posting</nav>" }));
  const parsed = await parseJobDescriptionWithFetch({ sourceUrl });
  assert.equal(parsed.fetchResult.success, false);
  assert.match(parsed.fetchResult.error, /CalCareers job details/);
  assert.equal(parsed.parsedDescription, null);
});

test("CalCareers source detection excludes lookalike hosts", () => {
  assert.equal(parseJobDescription({ sourceUrl: "https://calcareers.ca.gov.example.org/job" }).source, null);
});

test("CalCareers fields come from the current posting, including wrapped labels", () => {
  const changed = rawText.replaceAll("Software Application Developer", "Business Analyst")
    .replaceAll("Franchise Tax Board", "Department of Technology")
    .replaceAll("Sacramento County", "Yolo County")
    .replace("Working Title: Business Analyst", "Working Title:\nBusiness Analyst");
  const parsed = parseJobDescription({ sourceUrl, rawText: changed });
  assert.equal(parsed.parsedTitle, "Business Analyst");
  assert.equal(parsed.parsedCompany, "Department of Technology");
  assert.equal(parsed.parsedLocation, "Yolo County");
});
