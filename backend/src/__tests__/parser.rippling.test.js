import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import axios from "axios";
import dns from "node:dns/promises";
import { extractJobPageDataFromHtml, parseJobDescription, parseJobDescriptionWithFetch } from "../services/parser.services.js";

const html = await readFile(new URL("../../../extension/tests/fixtures/rippling-aiprise.html", import.meta.url), "utf8");
const sourceUrl = "https://ats.rippling.com/aiprise/jobs/66deb42c-e5b8-4340-b15e-80b1b9f0169f";

function check(parsed) {
  assert.equal(parsed.parsedTitle, "Software Engineer I");
  assert.equal(parsed.parsedCompany, "AiPrise");
  assert.equal(parsed.parsedLocation, "SAN JOSE, CA");
  assert.equal(parsed.source, "Rippling");
  assert.equal(parsed.parsedSalaryMin, null);
  assert.equal(parsed.parsedSalaryMax, null);
  assert.match(parsed.parsedDescription, /Role Overview/);
  assert.match(parsed.parsedDescription, /What We're Looking For/);
  assert.match(parsed.parsedDescription, /System Design Interview/);
  assert.match(parsed.parsedDescription, /About AiPrise Inc\./);
  assert.doesNotMatch(parsed.parsedDescription, /Careers at|Apply now|Share on:|Company: Company|Location: Location|Job title: Title/);
  assert.ok(parsed.skills.includes("Python"));
  assert.ok(parsed.skills.includes("PostgreSQL"));
}

test("Rippling reads the actual posting instead of Next translation labels", () => {
  for (const hostname of ["ats.rippling.com", "ats.us1.rippling.com", "ats.eu1.rippling.com"]) {
    const url = sourceUrl.replace("ats.rippling.com", hostname);
    const extracted = extractJobPageDataFromHtml(html, url);
    check(parseJobDescription({ ...extracted, sourceUrl: url }));
    check(parseJobDescription({ ...extracted, sourceUrl: url, fetchResult: { success: true, structured: extracted.structured } }));
    assert.ok(extracted.structured.description.startsWith("Role Overview"));
  }
});

test("Rippling URL-only imports parse the supplied page", async (t) => {
  t.mock.method(dns, "lookup", async () => [{ address: "93.184.216.34", family: 4 }]);
  t.mock.method(axios, "get", async () => ({ status: 200, headers: { "content-type": "text/html" }, data: html }));
  check(await parseJobDescriptionWithFetch({ sourceUrl }));
});

test("Rippling refuses missing, malformed, or mismatched posting data", () => {
  const documents = [
    html.replace(/<script\b[^>]*id="__NEXT_DATA__"[^>]*>[\s\S]*?<\/script>/i, ""),
    html.replace(/"uuid":"[^"]+"/, '"uuid":"another-job"'),
    html.replace(/"slug":"aiprise"/g, '"slug":"another-board"'),
    html.replace(/<script\b[^>]*id="__NEXT_DATA__"[^>]*>[\s\S]*?<\/script>/i, '<script id="__NEXT_DATA__">{broken</script>'),
  ];
  for (const document of documents) {
    const extracted = extractJobPageDataFromHtml(document, sourceUrl);
    assert.equal(extracted.structured, null);
    assert.equal(extracted.rawText, "");
  }
});

test("Rippling URL imports report unavailable postings instead of successful empty captures", async (t) => {
  t.mock.method(dns, "lookup", async () => [{ address: "93.184.216.34", family: 4 }]);
  t.mock.method(axios, "get", async () => ({ status: 200, headers: { "content-type": "text/html" }, data: html.replace(/"uuid":"[^"]+"/, '"uuid":"another-job"') }));
  const parsed = await parseJobDescriptionWithFetch({ sourceUrl });
  assert.equal(parsed.fetchResult.success, false);
  assert.match(parsed.fetchResult.error, /Rippling job details are unavailable/);
  assert.notEqual(parsed.parsedCompany, "Company");
  assert.notEqual(parsed.parsedLocation, "Location");
});
