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

for (const [fixture, url, pageTitle] of [
  ["calcareers-print", "https://calcareers.ca.gov/CalHrPublic/Jobs/JobPostingPrint.aspx?SuppressAutoPrint=true&jcid=537133", "Job Posting"],
  ["calcareers-calrecycle", "https://calcareers.ca.gov/CalHrPublic/Jobs/JobPosting.aspx?JobControlId=537133", "Job Posting | CalCareers"],
]) {
  test(`${fixture} imports a page over 1 MB without chat text`, async (t) => {
    const fixtureHtml = await readFile(new URL(`../../../extension/tests/fixtures/${fixture}.html`, import.meta.url), "utf8");
    // Restore representative transport size without storing inline image data
    // or the user's ASP.NET form state in the fixture.
    const body = fixtureHtml.replace("<body>", `<body><img src="data:image/png;base64,${"A".repeat(1_200_000)}">`);
    assert.ok(Buffer.byteLength(body) > 1_000_000);
    t.mock.method(dns, "lookup", async () => [{ address: "93.184.216.34", family: 4 }]);
    t.mock.method(axios, "get", async (requestedUrl, options) => {
      assert.equal(requestedUrl, url);
      assert.ok(options.maxContentLength <= 5_000_000, "fetch must remain bounded");
      if (Buffer.byteLength(body) > options.maxContentLength) throw new Error("maxContentLength exceeded");
      return { status: 200, headers: { "content-type": "text/html" }, data: body };
    });
    const parsed = await parseJobDescriptionWithFetch({ sourceUrl: url, pageTitle });
    assert.equal(parsed.fetchResult.success, true);
    assert.equal(parsed.parsedTitle, "Information Technology Specialist I");
    assert.equal(parsed.parsedCompany, "Department of Resources Recycling & Recovery");
    assert.equal(parsed.parsedLocation, "Sacramento County");
    assert.equal(parsed.parsedSalaryMin, 78156);
    assert.equal(parsed.parsedSalaryMax, 126444);
    assert.match(parsed.parsedDescription, /Statement of Qualifications/);
    assert.match(parsed.parsedDescription, /Required Application Package Documents/);
    assert.match(parsed.parsedDescription, /Equal Opportunity Employer/);
    assert.doesNotMatch(parsed.parsedDescription, /Start Chat|Open Chat|Back to Top/);
  });

  test(`${fixture} cannot turn a fetch failure into a Job Posting title`, async (t) => {
    t.mock.method(dns, "lookup", async () => [{ address: "93.184.216.34", family: 4 }]);
    t.mock.method(axios, "get", async () => { throw new Error("Network unavailable"); });
    const parsed = await parseJobDescriptionWithFetch({ sourceUrl: url, pageTitle });
    assert.equal(parsed.fetchResult.success, false);
    assert.equal(parsed.parsedTitle, null);
    assert.equal(parsed.parsedCompany, null);
    assert.equal(parsed.parsedDescription, null);
  });
}

test("larger CalCareers fetch allowance does not apply to unrelated or lookalike hosts", async (t) => {
  t.mock.method(dns, "lookup", async () => [{ address: "93.184.216.34", family: 4 }]);
  t.mock.method(axios, "get", async (_url, options) => {
    assert.equal(options.maxContentLength, 1_000_000);
    throw new Error("maxContentLength exceeded");
  });
  for (const url of ["https://example.org/jobs/123", "https://calcareers.ca.gov.example.org/CalHrPublic/Jobs/JobPostingPrint.aspx?jcid=537133"]) {
    assert.equal((await parseJobDescriptionWithFetch({ sourceUrl: url })).fetchResult.success, false);
  }
});
