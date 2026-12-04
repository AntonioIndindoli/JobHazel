import assert from "node:assert/strict";
import test from "node:test";
import { JSDOM } from "jsdom";
import { readPageContext } from "../dist/development/page-context.js";
import { parseJobDescription } from "../../backend/src/services/parser.services.js";

const searchUrl = "https://www.indeed.com/q-IT-Support-l-San-Jose,-CA-jobs.html";
const jobKey = "3ea35b7886840e86";
const html = `
  <title>Now Hiring: 25 Entry Level IT Support Jobs in San Jose, CA</title>
  <article><h2>Another IT job</h2></article>
  <div id="jobsearch-ViewjobPaneWrapper">
    <div data-testid="viewjob-main-content">
      <h5 data-testid="vj-job-title">IT Help Desk Support Technician</h5>
      <div data-testid="company-info-metadata">
        <a href="/cmp/Sofia-University?fromjk=${jobKey}">Sofia University</a>
        <div dir="ltr">Palo Alto, CA 94303</div>
      </div>
      <div class="simple-job-description-html"><p>Provide technical support to students and staff.</p></div>
    </div>
  </div>`;

async function capture(url, markup = html) {
  const dom = new JSDOM(markup, { url, runScripts: "outside-only" });
  dom.window.Element.prototype.getClientRects = () => [{}];
  try {
    return await dom.window.eval(`(${readPageContext.toString()})(0)`);
  } finally {
    dom.window.close();
  }
}

test("Indeed captures the rendered posting from a search page", async () => {
  for (const url of [searchUrl, `${searchUrl}?vjk=${jobKey}`]) {
    const context = await capture(url);
    assert.equal(context.sourceUrl, `https://www.indeed.com/viewjob?jk=${jobKey}`);
    const parsed = parseJobDescription(context);
    assert.equal(parsed.parsedTitle, "IT Help Desk Support Technician");
    assert.equal(parsed.parsedCompany, "Sofia University");
    assert.equal(parsed.parsedLocation, "Palo Alto, CA 94303");
    assert.match(parsed.parsedDescription, /technical support to students and staff/);
    assert.doesNotMatch(context.rawText, /Now Hiring|Another IT job/);
  }
});

test("Indeed capture rejects missing and stale search panels", async () => {
  assert.ok((await capture(searchUrl, "<title>IT Support Jobs</title>")).error);
  assert.ok((await capture(`${searchUrl}?vjk=0123456789abcdef`)).error);
});

test("Indeed captures legacy standalone postings using the address bar job key", async () => {
  const context = await capture(`https://www.indeed.com/viewjob?jk=${jobKey}&from=share`, `
    <h1 class="jobsearch-JobInfoHeader-title">IT Technician</h1>
    <div data-testid="inlineHeader-companyName">Sofia University</div>
    <div data-testid="inlineHeader-companyLocation">Palo Alto, CA</div>
    <div id="jobDescriptionText">Help employees resolve technical issues.</div>`);
  assert.equal(context.sourceUrl, `https://www.indeed.com/viewjob?jk=${jobKey}`);
  assert.equal(parseJobDescription(context).parsedCompany, "Sofia University");
});
