import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { fillApplication } from "../dist/production/autofill.js";

// Reuse the repository's existing browser-test dependency. No real application is submitted.
const require = createRequire(new URL("../../frontend/package.json", import.meta.url));
const { chromium } = require("@playwright/test");
const extension = fileURLToPath(new URL("../dist/production", import.meta.url));
const pageOnly = process.argv.includes("--page-only");
const fixture = `<!doctype html><html><body><form id="application">
  <label>First name<input id="first" name="firstName"></label>
  <label>Last name<input id="last" name="lastName"></label>
  <label>Email<input id="email" type="email" value="existing@example.com"></label>
  <label>Phone<input id="phone" type="tel"></label>
  <label>Country<select id="country"><option value="placeholder">Select country</option><option value="CA">Canada</option></select></label>
  <label>State<select id="state" disabled><option value="">Choose</option></select></label>
  <div id="host"></div><label>Postal code<input id="postal" pattern="[0-9]{5}"></label>
  <button type="submit">Apply</button></form><iframe src="/frame"></iframe>
  <script>
    window.submissions = 0;
    document.querySelector('form').addEventListener('submit', event => { event.preventDefault(); window.submissions++; });
    // Emulate a framework's value tracker: direct assignment would bypass its input detection.
    const first = document.querySelector('#first');
    const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    let tracked = '';
    Object.defineProperty(first, 'value', { get() { return descriptor.get.call(this); }, set(value) { tracked = value; descriptor.set.call(this, value); } });
    first.addEventListener('input', () => { window.frameworkReceived = first.value !== tracked; tracked = first.value; });
    document.querySelector('#phone').addEventListener('input', event => { event.target.value = '(415) 555-0123'; });
    document.querySelector('#last').addEventListener('input', event => { setTimeout(() => { event.target.value = ''; }, 30); });
    document.querySelector('#country').addEventListener('change', () => setTimeout(() => {
      document.querySelector('#state').outerHTML = '<select id="state"><option value="">Choose</option><option value="ON">Ontario</option></select>';
    }, 200));
    document.querySelector('#host').attachShadow({ mode: 'open' }).innerHTML = '<label>City<input id="city"></label>';
  </script></body></html>`;
const server = createServer((request, response) => {
  response.setHeader("Content-Type", "text/html; charset=utf-8");
  response.end(request.url === "/frame" ? '<label>LinkedIn profile<input id="linkedin"></label>' : fixture);
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const address = server.address();
const url = `http://127.0.0.1:${address.port}/`;
const profileDirectory = await mkdtemp(join(tmpdir(), "jobhazel-autofill-browser-"));
let context;
try {
  context = await chromium.launchPersistentContext(profileDirectory, {
    channel: pageOnly ? "chrome" : "chromium", headless: true,
    args: pageOnly ? [] : [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
  });
  const page = await context.newPage();
  await page.goto(url);
  const profile = {
    fullName: "Hazel Jones", firstName: "Hazel", lastName: "Jones", email: "hazel@example.com", phone: "4155550123",
    address: "12 Main Street", city: "Toronto", state: "Ontario", country: "Canada", postalCode: "M5V 2T6",
    linkedin: "https://linkedin.com/in/hazel", website: "https://example.com",
  };
  let response;
  if (pageOnly) {
    const frames = await Promise.all(page.frames().map((frame) => frame.evaluate(fillApplication, profile)));
    const result = frames.reduce((total, frame) => {
      for (const key of ["filled", "preserved", "missing"]) total[key] += frame[key];
      return total;
    }, { filled: 0, preserved: 0, missing: 0 });
    response = { ok: true, result };
  } else {
    const worker = context.serviceWorkers()[0] ?? await context.waitForEvent("serviceworker");
    const panel = await context.newPage();
    await panel.goto(new URL("side-panel.html", worker.url()).href);
    await page.bringToFront();
    response = await panel.evaluate(async (profile) => {
      const window = await chrome.windows.getCurrent();
      return chrome.runtime.sendMessage({ type: "jobhazel.autofill.active", windowId: window.id, profile });
    }, profile);
  }
  assert.equal(response.ok, true, response.message);
  assert.deepEqual(response.result, { filled: 6, preserved: 1, missing: 2 });
  assert.equal(await page.locator("#first").inputValue(), "Hazel");
  assert.equal(await page.locator("#last").inputValue(), "");
  assert.equal(await page.locator("#email").inputValue(), "existing@example.com");
  assert.equal(await page.locator("#phone").inputValue(), "(415) 555-0123");
  assert.equal(await page.locator("#country").inputValue(), "CA");
  assert.equal(await page.locator("#state").inputValue(), "ON");
  assert.equal(await page.locator("#city").inputValue(), "Toronto");
  assert.equal(await page.locator("#postal").inputValue(), "");
  assert.equal(await page.frameLocator("iframe").locator("#linkedin").inputValue(), "https://linkedin.com/in/hazel");
  assert.equal(await page.evaluate(() => window.frameworkReceived), true);
  assert.equal(await page.evaluate(() => window.submissions), 0);
  console.log(`Autofill verified ${pageOnly ? "in Chrome (page function only)" : "through Chromium's extension API"}: native events, masking, delayed fields, validation, shadow DOM, frames, and existing answers.`);
} finally {
  await context?.close();
  await new Promise((resolve) => server.close(resolve));
  if (dirname(resolve(profileDirectory)) !== resolve(tmpdir()) || !basename(profileDirectory).startsWith("jobhazel-autofill-browser-")) throw new Error("Unexpected browser profile cleanup path");
  await rm(profileDirectory, { recursive: true, force: true });
}
