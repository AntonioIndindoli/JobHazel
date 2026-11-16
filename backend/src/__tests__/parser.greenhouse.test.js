import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import axios from "axios";
import dns from "node:dns/promises";
import { extractJobPageDataFromHtml, parseJobDescription, parseJobDescriptionWithFetch } from "../services/parser.services.js";

const html = await readFile(new URL("../../../extension/tests/fixtures/greenhouse-ziprecruiter.html", import.meta.url), "utf8");
const sourceUrl = "https://job-boards.greenhouse.io/ziprecruiter/jobs/8127108";

function check(parsed) {
  assert.equal(parsed.parsedTitle, "Software Engineer - New Grad");
  assert.equal(parsed.parsedCompany, "ZipRecruiter");
  assert.equal(parsed.parsedLocation, "Santa Monica, CA");
  assert.equal(parsed.source, "Greenhouse");
  assert.equal(parsed.parsedSalaryMin, 130000);
  assert.equal(parsed.parsedSalaryMax, 150000);
  assert.match(parsed.parsedDescription, /Our Mission/);
  assert.match(parsed.parsedDescription, /Minimum Qualifications/);
  assert.match(parsed.parsedDescription, /Privacy Notice/);
  assert.doesNotMatch(parsed.parsedDescription, /Back to jobs|Job Application for|First Name|Afghanistan|Submit application|Powered by Greenhouse/);
}

test("Greenhouse HTML preserves the full title and isolates the nested job description", () => {
  for (const document of [html, html.replace(/<head>[\s\S]*?<\/head>/, "")]) {
    const extracted = extractJobPageDataFromHtml(document, sourceUrl);
    check(parseJobDescription({ ...extracted, sourceUrl }));
    check(parseJobDescription({ ...extracted, sourceUrl, fetchResult: { success: true, structured: extracted.structured } }));
    assert.ok(extracted.structured.description.startsWith("We offer a hybrid work environment."));
  }
});

test("Greenhouse URL-only imports use the same employer and posting boundaries", async (t) => {
  t.mock.method(dns, "lookup", async () => [{ address: "93.184.216.34", family: 4 }]);
  t.mock.method(axios, "get", async () => ({ status: 200, headers: { "content-type": "text/html" }, data: html }));
  check(await parseJobDescriptionWithFetch({ sourceUrl }));
});

test("Greenhouse keeps compatible structured salary data and ignores related job data", () => {
  for (const title of ["Software Engineer - New Grad", "Sales Manager"]) {
    const ld = { "@type": "JobPosting", title, hiringOrganization: { name: title === "Sales Manager" ? "Other Company" : "ZipRecruiter" },
      baseSalary: { currency: "USD", value: { minValue: 135000, maxValue: 145000 } } };
    const document = html.replace("</head>", `<script type="application/ld+json">${JSON.stringify(ld)}</script></head>`);
    const extracted = extractJobPageDataFromHtml(document, sourceUrl);
    const parsed = parseJobDescription({ ...extracted, sourceUrl, fetchResult: { success: true, structured: extracted.structured } });
    assert.equal(parsed.parsedTitle, "Software Engineer - New Grad");
    assert.equal(parsed.parsedCompany, "ZipRecruiter");
    assert.equal(parsed.parsedSalaryMin, title === "Sales Manager" ? 130000 : 135000);
    assert.equal(parsed.parsedSalaryMax, title === "Sales Manager" ? 150000 : 145000);
  }
});

test("Greenhouse application titles preserve role qualifiers in plain text fallback", () => {
  for (const pageTitle of ["Software Engineer - New Grad", "Job Application for Software Engineer - New Grad at ZipRecruiter"]) {
    const parsed = parseJobDescription({
      sourceUrl, pageTitle,
      rawText: "Software Engineer - New Grad\nSanta Monica, CA\nJob Application for Software Engineer - New Grad at ZipRecruiter\nSoftware Engineer - New Grad\nSanta Monica, CA\nWe build software. Salary: $130,000 - $150,000.",
    });
    assert.equal(parsed.parsedTitle, "Software Engineer - New Grad");
    assert.equal(parsed.parsedCompany, "ZipRecruiter");
  }
});

test("Greenhouse page extraction is restricted to genuine posting URLs", () => {
  assert.equal(extractJobPageDataFromHtml(html, "https://job-boards.greenhouse.io.example.com/ziprecruiter/jobs/8127108").structured, null);
});
