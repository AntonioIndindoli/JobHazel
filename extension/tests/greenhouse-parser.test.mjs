import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";
import { readPageContext } from "../dist/development/page-context.js";
import { parseJobDescription } from "../../backend/src/services/parser.services.js";

const html = await readFile(new URL("./fixtures/greenhouse-ziprecruiter.html", import.meta.url), "utf8");
const sourceUrl = "https://job-boards.greenhouse.io/ziprecruiter/jobs/8127108";

test("Greenhouse captures the rendered posting without selecting application fields", async () => {
  for (const document of [html, html.replace(/<head>[\s\S]*?<\/head>/, "")]) {
    const dom = new JSDOM(document, { url: sourceUrl, runScripts: "outside-only" });
    dom.window.Element.prototype.getClientRects = () => [{ width: 400, height: 100 }];
    try {
      const context = await dom.window.eval(`(${readPageContext.toString()})(0)`);
      assert.equal(context.pageTitle, "Software Engineer - New Grad");
      const parsed = parseJobDescription(context);
      assert.equal(parsed.parsedTitle, "Software Engineer - New Grad");
      assert.equal(parsed.parsedCompany, "ZipRecruiter");
      assert.equal(parsed.parsedLocation, "Santa Monica, CA");
      assert.equal(parsed.parsedSalaryMin, 130000);
      assert.equal(parsed.parsedSalaryMax, 150000);
      assert.match(parsed.parsedDescription, /Our Mission/);
      assert.match(parsed.parsedDescription, /Privacy Notice/);
      assert.doesNotMatch(parsed.parsedDescription, /Back to jobs|Job Application for|First Name|Afghanistan|Submit application|Powered by Greenhouse/);
    } finally { dom.window.close(); }
  }
});
