import assert from "node:assert/strict";
import test from "node:test";
import { readFile } from "node:fs/promises";
import { JSDOM } from "jsdom";
import { fillApplication, normalizeProfile } from "../dist/production/autofill.js";

function page(html) {
  const dom = new JSDOM(html, { runScripts: "outside-only" });
  dom.window.HTMLElement.prototype.getClientRects = () => [{ width: 100, height: 30 }];
  const fill = dom.window.eval(`(${fillApplication.toString()})`);
  return { document: dom.window.document, window: dom.window, fill: async (profile) => JSON.parse(JSON.stringify(await fill(normalizeProfile(profile)))) };
}

test("fills native contact fields by labels, ARIA, attributes, and exact select option text", async () => {
  const { document, fill } = page(`<form>
    <label>First name *<input id="first"></label><label for="last">Last name (required)</label><input id="last">
    <span id="email-label">Email address</span><input id="email" aria-labelledby="email-label">
    <input id="phone" aria-label="Phone number"><input id="street" autocomplete="shipping address-line1">
    <input id="city" name="city"><input id="zip" placeholder="Postal code">
    <label>Country<select id="country"><option value="">Select</option><option value="US">United States</option></select></label>
    <label>LinkedIn profile<input id="linkedin"></label><label>Portfolio URL<input id="portfolio"></label>
    <button type="submit">Apply</button></form>`);
  let submitted = false;
  document.querySelector("form").addEventListener("submit", () => { submitted = true; });
  const result = await fill({ firstName: "Hazel", lastName: "Jones", email: "hazel@example.com", phone: "5551234567", address: "12 Main St", city: "Oakland", postalCode: "94612", country: "United States", linkedin: "https://linkedin.com/in/hazel", website: "https://example.com" });
  assert.equal(result.filled, 10);
  assert.equal(document.querySelector("#country").value, "US");
  assert.equal(document.querySelector("#last").value, "Jones");
  assert.equal(submitted, false);
});

test("keeps existing values and skips hidden, disabled, sensitive, and unrelated inputs", async () => {
  const { document, fill } = page(`<input aria-label="Email" value="existing@example.com">
    <input aria-label="First name" disabled><fieldset disabled><input aria-label="Last name"></fieldset>
    <input aria-label="Phone" readonly><div hidden><input aria-label="City"></div>
    <div style="display:none"><input aria-label="City"></div><input type="hidden" name="email">
    <input type="file" name="resume"><input type="checkbox" name="consent"><input type="radio" name="gender">
    <label>Reference name<input name="name" autocomplete="name"></label>
    <label>Are you authorized to work?<input name="country" autocomplete="country"></label>
    <label>Why do you want this role?<textarea name="name"></textarea></label>
    <input role="combobox" aria-label="Country"><form><input type="password"><input name="email"></form>`);
  const result = await fill({ fullName: "Hazel Jones", email: "new@example.com", firstName: "Hazel", lastName: "Jones", city: "Oakland", country: "US", phone: "123" });
  assert.deepEqual(result, { filled: 0, preserved: 1, missing: 0 });
  assert.equal(document.querySelector("input").value, "existing@example.com");
  for (const field of [...document.querySelectorAll("input,textarea")].slice(1)) {
    if (!["checkbox", "radio"].includes(field.type)) assert.equal(field.value, "");
  }
});

test("uses native setters and notifies controlled fields, including open shadow roots", async () => {
  const { document, window, fill } = page('<input name="firstName"><div id="host"></div>');
  const input = document.querySelector("input");
  Object.defineProperty(input, "value", { get() { return Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").get.call(this); }, set() { throw new Error("Own setter must be bypassed"); } });
  const events = [];
  input.addEventListener("input", (event) => events.push([event.type, event.bubbles, input.value]));
  input.addEventListener("change", (event) => events.push([event.type, event.bubbles, input.value]));
  const root = document.querySelector("#host").attachShadow({ mode: "open" });
  root.innerHTML = '<label>Email<input></label>';
  assert.equal((await fill({ firstName: "Hazel", email: "hazel@example.com" })).filled, 2);
  assert.deepEqual(events, [["input", true, "Hazel"], ["change", true, "Hazel"]]);
  assert.equal(root.querySelector("input").value, "hazel@example.com");
  assert.equal((await fill({ firstName: "Other", email: "other@example.com" })).preserved, 2);
});

test("does not guess dropdown values, truncate data, or invent missing answers", async () => {
  const { document, fill } = page(`<label>Country<select><option value="">Choose</option><option value="CA">Canada</option></select></label>
    <input name="firstName" maxlength="2"><input name="lastName"><input name="city">`);
  assert.deepEqual(await fill({ country: "United States", firstName: "Hazel", city: "Oakland" }), { filled: 1, preserved: 0, missing: 3 });
  assert.equal(document.querySelector("select").value, "");
});

test("normalizes only allowlisted profile data and caps storage and injection values", () => {
  const profile = normalizeProfile({ email: " hazel@example.com ", fullName: "a".repeat(600), phone: 555, accessToken: "secret" });
  assert.equal(profile.email, "hazel@example.com");
  assert.equal(profile.fullName.length, 500);
  assert.equal(profile.phone, "");
  assert.equal(profile.accessToken, undefined);
  assert.equal(normalizeProfile(null).email, "");
});

test("the supplied Greenhouse application fills contact fields despite its embedded country search", async () => {
  const html = await readFile(new URL("./fixtures/greenhouse-application.html", import.meta.url), "utf8");
  // Exercise both closed and open phone country pickers.
  for (const open of [false, true]) {
    const { document, fill } = page(html);
    if (open) document.querySelector("#iti-0__dropdown-content").classList.remove("iti__hide");
    const expected = {
      first_name: "Hazel", last_name: "Jones", email: "hazel@example.com", phone: "+14155550123",
      question_9605193101: "https://linkedin.com/in/hazel", question_9605195101: "https://example.com",
    };
    const profile = { firstName: expected.first_name, lastName: expected.last_name, email: expected.email,
      phone: expected.phone, linkedin: expected.question_9605193101, website: expected.question_9605195101, country: "United States" };
    let submissions = 0;
    document.querySelector("form").addEventListener("submit", () => submissions++);
    assert.deepEqual(await fill(profile), { filled: 6, preserved: 0, missing: 0 });
    for (const field of document.querySelectorAll("input,select,textarea")) {
      assert.equal(field.value, expected[field.id] ?? "", `Unexpected value for ${field.id}`);
    }
    assert.equal(submissions, 0);
    assert.deepEqual(await fill({ ...profile, email: "other@example.com" }), { filled: 0, preserved: 6, missing: 0 });
    assert.equal(document.querySelector("#email").value, expected.email);
  }
});

test("standalone search regions stay untouched without blocking application fields", async () => {
  const { document, fill } = page(`<search><form><input name="email"></form></search>
    <form role="search"><input name="firstName"><input type="search" aria-label="Email"></form>
    <form id="application"><input name="email"><div role="search"><input name="city"></div>
      <input type="search" aria-label="First name"><input name="firstName"></form>`);
  assert.deepEqual(await fill({ email: "hazel@example.com", firstName: "Hazel", city: "Oakland" }), { filled: 2, preserved: 0, missing: 0 });
  for (const field of document.querySelectorAll('search input, [role="search"] input, input[type="search"]')) assert.equal(field.value, "");
  assert.equal(document.querySelector('#application input[name="email"]').value, "hazel@example.com");
});

test("recognizes common ATS labels, bracketed names, optional markers, and composed full names", async () => {
  const { document, fill } = page(`<label>Legal first name (required)<input id="first"></label>
    <label>Last / family name *<input id="last"></label><label>Please enter your name<input id="full"></label>
    <input name="application[email]" autocomplete="section-candidate email webauthn">
    <input data-automation-id="phoneNumber"><label>Website / portfolio<input id="website"></label>
    <label>Postcode <span aria-hidden="true">Help</span><input id="postal"></label>
    <label>Confirm email address<input id="confirm"></label>`);
  const result = await fill({ firstName: "Hazel", lastName: "Jones", email: "hazel@example.com", phone: "4155550123", website: "https://example.com", postalCode: "SW1A 1AA" });
  assert.equal(result.filled, 8);
  assert.equal(document.querySelector("#full").value, "Hazel Jones");
  assert.equal(document.querySelector("#postal").value, "SW1A 1AA");
  assert.equal(document.querySelector("#confirm").value, "hazel@example.com");
});

test("never overrides conflicting semantics or fills references, emergency contacts, or unsupported name parts", async () => {
  const { document, fill } = page(`<label>First name<input aria-label="Last name" autocomplete="given-name"></label>
    <label>Country<input autocomplete="email"></label><label>Middle name<input name="name"></label>
    <fieldset><legend>Professional references</legend><label>Full name<input></label><input name="email"></fieldset>
    <div role="group" aria-label="Emergency contact"><input name="firstName"><input name="phone"></div>
    <input name="reference[first_name]" autocomplete="given-name">
    <input aria-label="Phone" autocomplete="tel-extension"><input aria-label="Phone" autocomplete="tel-national">
    <fieldset><legend>Phone</legend><input name="country"></fieldset>
    <label>Country of citizenship<input name="country" autocomplete="country"></label>
    <label>Preferred name<input name="firstName"></label>`);
  assert.deepEqual(await fill({ fullName: "Hazel Jones", firstName: "Hazel", lastName: "Jones", email: "hazel@example.com", phone: "123", country: "US" }), { filled: 0, preserved: 0, missing: 0 });
  for (const field of document.querySelectorAll("input")) assert.equal(field.value, "");
});

test("fills nonempty placeholder dropdowns, maps country and region codes, and preserves real selections", async () => {
  const { document, fill } = page(`<form>
    <label>Country<select id="country"><option value="-1">Please select</option><option value="840">United States of America</option></select></label>
    <label>State / province<select id="state"><option value="placeholder">Select state...</option><option value="CA">California</option></select></label>
    <label>Country<select id="kept"><option value="US">United States</option><option value="CA">Canada</option></select></label>
    </form>`);
  assert.deepEqual(await fill({ country: "USA", state: "California" }), { filled: 2, preserved: 1, missing: 0 });
  assert.equal(document.querySelector("#country").value, "840");
  assert.equal(document.querySelector("#state").value, "CA");
  assert.equal(document.querySelector("#kept").value, "US");
  const international = page(`<label>Country<select><option value="">Choose</option><option value="JP">Japan</option></select></label>`);
  assert.equal((await international.fill({ country: "Japan" })).filled, 1);
  assert.equal(international.document.querySelector("select").value, "JP");
});

test("state abbreviations use the country and do not combine a preserved foreign country with the profile state", async () => {
  const { document, fill } = page(`<form><label>Country<select><option value="AU">Australia</option></select></label>
    <label>State<select id="state"><option value="">Choose</option><option value="WA">Western Australia</option></select></label></form>`);
  assert.deepEqual(await fill({ country: "US", state: "WA" }), { filled: 0, preserved: 1, missing: 1 });
  assert.equal(document.querySelector("#state").value, "");
  assert.equal((await fill({ country: "AU", state: "Western Australia" })).filled, 1);
});

test("rescans after country changes and delayed rendering without overwriting new user answers", async () => {
  const { document, window, fill } = page(`<form><label>Country<select id="country"><option value="">Choose</option><option value="CA">Canada</option></select></label>
    <label>State<select id="state" disabled><option value="">Choose</option></select></label>
    <label>Email<input id="email"></label></form>`);
  document.querySelector("#country").addEventListener("change", () => {
    window.setTimeout(() => {
      document.querySelector("#state").outerHTML = '<select id="state"><option value="">Choose</option><option value="ON">Ontario</option></select>';
      document.querySelector("form").insertAdjacentHTML("beforeend", '<input name="city" value="User typed Toronto"><input name="postalCode">');
    }, 200);
  });
  assert.deepEqual(await fill({ country: "Canada", state: "Ontario", city: "Ottawa", email: "hazel@example.com", postalCode: "M5V 2T6" }), { filled: 4, preserved: 1, missing: 0 });
  assert.equal(document.querySelector("#state").value, "ON");
  assert.equal(document.querySelector('[name="city"]').value, "User typed Toronto");
});

test("counts masked phone values but reports values rejected by controlled inputs", async () => {
  const { document, window, fill } = page('<input name="phone"><input name="firstName"><input name="email"><input name="city">');
  document.querySelector('[name="phone"]').addEventListener("input", (event) => { event.target.value = "(415) 555-0123"; });
  document.querySelector('[name="firstName"]').addEventListener("input", (event) => { window.setTimeout(() => { event.target.value = ""; }, 30); });
  document.querySelector('[name="city"]').addEventListener("input", (event) => { event.target.setAttribute("aria-invalid", "true"); });
  assert.deepEqual(await fill({ phone: "4155550123", firstName: "Hazel", email: "hazel@example.com", city: "Oakland" }), { filled: 2, preserved: 0, missing: 2 });
  assert.equal(document.querySelector('[name="firstName"]').value, "");
});

test("rejects invalid formats and ambiguous dropdowns without truncating or leaving invalid values", async () => {
  const { document, fill } = page(`<input name="email" type="email"><input name="phone" pattern="[0-9]{10}">
    <input name="firstName" maxlength="2"><label>Country<select><option value="">Choose</option>
      <option value="US">United States</option><option value="USA">United States of America</option></select></label>
    <input name="city">`);
  assert.deepEqual(await fill({ email: "bad-email", phone: "+14155550123", firstName: "Hazel", country: "US", city: "Oakland" }), { filled: 1, preserved: 0, missing: 4 });
  for (const field of document.querySelectorAll('input:not([name="city"]), select')) assert.equal(field.value, "");
});

test("selects only unique exact options in the combobox's own listbox", async () => {
  const { document, window, fill } = page(`<button id="country" type="button" role="combobox" aria-label="Country" aria-controls="countries" aria-expanded="false">Select country</button>
    <div id="countries" role="listbox" hidden><div role="option" id="ca">Canada</div><div role="option" id="us">United States</div></div>
    <div role="listbox"><div role="option" id="unrelated">United States</div></div><input name="email">`);
  const country = document.querySelector("#country");
  country.addEventListener("click", () => {
    window.setTimeout(() => { country.setAttribute("aria-expanded", "true"); document.querySelector("#countries").hidden = false; }, 40);
  });
  let unrelatedClicks = 0;
  document.querySelector("#unrelated").addEventListener("click", () => unrelatedClicks++);
  document.querySelector("#us").addEventListener("click", () => {
    country.textContent = "United States";
    country.setAttribute("aria-expanded", "false");
    document.querySelector("#countries").hidden = true;
  });
  assert.deepEqual(await fill({ country: "USA", email: "hazel@example.com" }), { filled: 2, preserved: 0, missing: 0 });
  assert.equal(country.textContent, "United States");
  assert.equal(unrelatedClicks, 0);
  assert.equal((await fill({ country: "Canada" })).preserved, 2);
});

test("leaves selected React Select controls, ambiguous custom options, multi-selects, and submit buttons alone", async () => {
  const { document, fill } = page(`<div class="select__control"><div class="select__single-value">Canada</div>
      <input role="combobox" aria-label="Country" aria-expanded="false" aria-controls="selected-list"></div>
    <button type="button" role="combobox" aria-label="State" aria-expanded="true" aria-controls="states">Select state</button>
    <div id="states" role="listbox"><div role="option">California</div><div role="option">California</div></div>
    <button type="button" role="combobox" aria-label="City" aria-expanded="true" aria-controls="cities">Select city</button>
    <div id="cities" role="listbox" aria-multiselectable="true"><div role="option">Oakland</div></div>
    <form><button role="combobox" aria-label="Country" aria-expanded="false">Select country</button></form>`);
  let clicks = 0;
  document.addEventListener("click", () => clicks++);
  assert.deepEqual(await fill({ country: "US", state: "California", city: "Oakland" }), { filled: 0, preserved: 1, missing: 3 });
  assert.equal(clicks, 0);
});

test("one throwing widget does not block other controls and disabled shadow hosts remain untouched", async () => {
  const { document, window, fill } = page(`<button type="button" id="broken" role="combobox" aria-label="Country" aria-expanded="false">Select country</button>
    <input name="email"><div id="host" aria-disabled="true"></div><div role="search"><div id="search-host"></div></div>`);
  document.querySelector("#broken").click = () => { throw new Error("Widget unavailable"); };
  const root = document.querySelector("#host").attachShadow({ mode: "open" });
  root.innerHTML = '<input name="firstName">';
  const searchRoot = document.querySelector("#search-host").attachShadow({ mode: "open" });
  searchRoot.innerHTML = '<input name="city">';
  assert.deepEqual(await fill({ email: "hazel@example.com", country: "US", firstName: "Hazel", city: "Oakland" }), { filled: 1, preserved: 0, missing: 1 });
  assert.equal(root.querySelector("input").value, "");
  assert.equal(searchRoot.querySelector("input").value, "");
});

test("React Select mouse handling stores and verifies the selected label outside the input", async () => {
  const { document, fill } = page(`<label id="country-label">Country</label><div class="select__control">
    <div id="value-container"><input id="country" role="combobox" aria-labelledby="country-label" aria-haspopup="true" aria-expanded="false"></div></div>`);
  const input = document.querySelector("#country");
  document.querySelector(".select__control").addEventListener("mousedown", () => {
    input.setAttribute("aria-expanded", "true"); input.setAttribute("aria-controls", "countries");
    document.body.insertAdjacentHTML("beforeend", '<div id="countries" role="listbox"><div role="option">Canada</div></div>');
    document.querySelector('[role="option"]').addEventListener("click", () => {
      document.querySelector("#value-container").insertAdjacentHTML("afterbegin", '<div class="select__single-value">Canada</div>');
      input.setAttribute("aria-expanded", "false"); input.removeAttribute("aria-controls");
      document.querySelector("#countries").remove();
    });
  });
  assert.deepEqual(await fill({ country: "CA" }), { filled: 1, preserved: 0, missing: 0 });
  assert.equal(input.value, "");
  assert.equal(document.querySelector(".select__single-value").textContent, "Canada");
});

test("does not treat distinct non-Latin options as matching or blank", async () => {
  const { document, fill } = page(`<label>Country<select><option value="">Choose</option><option value="JP">日本</option><option value="CN">中国</option></select></label>
    <label>City<select><option value="">Choose</option><option value="tokyo">東京</option><option value="beijing">北京</option></select></label>`);
  assert.deepEqual(await fill({ country: "日本", city: "東京" }), { filled: 2, preserved: 0, missing: 0 });
  assert.equal(document.querySelector('select').value, "JP");
  assert.equal(document.querySelectorAll('select')[1].value, "tokyo");
});

test("allows input handlers to clear stale custom validation errors", async () => {
  const { document, fill } = page('<input name="email" type="email" required>');
  const email = document.querySelector("input");
  email.setCustomValidity("Please enter your email");
  email.addEventListener("input", () => email.setCustomValidity(""));
  assert.deepEqual(await fill({ email: "hazel@example.com" }), { filled: 1, preserved: 0, missing: 0 });
});
