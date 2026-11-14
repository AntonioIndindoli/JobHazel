import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import axios from "axios";
import dns from "node:dns/promises";
import { extractJobPageDataFromHtml, extractSalaryRange, parseJobDescription, parseJobDescriptionWithFetch } from "../services/parser.services.js";

const html = await readFile(new URL("../../../extension/tests/fixtures/ey.html", import.meta.url), "utf8");
const sourceUrl = "https://careers.ey.com/ey/job/San-Jose-Support-Services-CA-95110/1457306333/";

function check(parsed) {
  assert.equal(parsed.parsedTitle, "Support Services");
  assert.equal(parsed.parsedCompany, "EY");
  assert.equal(parsed.parsedLocation, "San Jose, CA, US");
  assert.equal(parsed.parsedSalaryMin, 62300);
  assert.equal(parsed.parsedSalaryMax, 102700);
  assert.match(parsed.parsedDescription, /Technical Responsibilities/);
  assert.match(parsed.parsedDescription, /Experience Requirements/);
  assert.match(parsed.parsedDescription, /ssc\.customersupport@ey\.com/);
  assert.doesNotMatch(parsed.parsedDescription, /Cookie information|Modify Cookie|Reject All Cookies|Deutsch|Sign in|Nearest Major Market|Search jobs/);
}

test("EY microdata imports the posting without cookie, language, or footer text", () => {
  check(parseJobDescription({ ...extractJobPageDataFromHtml(html, sourceUrl), sourceUrl }));
});

test("EY URL import reads the employer and address metadata", async (t) => {
  t.mock.method(dns, "lookup", async () => [{ address: "93.184.216.34", family: 4 }]);
  t.mock.method(axios, "get", async () => ({ status: 200, headers: { "content-type": "text/html" }, data: html }));
  const parsed = await parseJobDescriptionWithFetch({ sourceUrl });
  assert.equal(parsed.fetchResult.success, true);
  check(parsed);
});

test("microdata fields come from the posting, including a nested organization name", () => {
  const changed = html.replace('<meta itemprop="hiringOrganization" content="EY">',
    '<span itemprop="hiringOrganization" itemscope itemtype="https://schema.org/Organization"><meta itemprop="name" content="Example &amp; Co"></span>')
    .replace('content="San Jose"', 'content="Boston"').replace('content="CA"', 'content="MA"');
  const page = extractJobPageDataFromHtml(changed, sourceUrl);
  assert.equal(page.structured.company, "Example & Co");
  assert.equal(page.structured.location, "Boston, MA, US");
  assert.match(page.structured.salary, /59800 - 98600/);
});

test("city-specific ranges take priority over Bay Area ranges and exclusions", () => {
  const text = "Outside of the San Francisco Bay Area: $40,000 to $60,000\nBay Area California offices: $62,300 to $102,700";
  assert.deepEqual(extractSalaryRange(text, { location: "San Jose, CA" }), { min: 62300, max: 102700 });
  assert.deepEqual(extractSalaryRange(`${text}\nSan Jose: $70,000 to $110,000`, { location: "San Jose, CA" }), { min: 70000, max: 110000 });
});
