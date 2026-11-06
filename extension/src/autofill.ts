export const PROFILE_FIELDS = ["fullName", "firstName", "lastName", "email", "phone", "address", "city", "state", "postalCode", "country", "linkedin", "website"] as const;
export type AutofillProfile = Record<typeof PROFILE_FIELDS[number], string>;
export type AutofillResult = { filled: number; preserved: number; missing: number };

export function normalizeProfile(value: unknown): AutofillProfile {
  const source = value && typeof value === "object" ? value as Record<string, unknown> : {};
  return Object.fromEntries(PROFILE_FIELDS.map((key) => [key,
    typeof source[key] === "string" ? source[key].trim().slice(0, 500) : "",
  ])) as AutofillProfile;
}

// Serialized by Chrome: keep all runtime helpers inside this function.
export async function fillApplication(profile: AutofillProfile): Promise<AutofillResult> {
  type Key = keyof AutofillProfile;
  type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | HTMLElement;
  type Outcome = { kind: "filled" | "preserved" | "missing"; key: Key; expected?: string };
  const outcomes = new Map<Field, Outcome>();
  const attempted = new WeakSet<Field>();
  const touched = new WeakSet<Element>();
  const roots = new Set<Document | ShadowRoot>();
  const startedUrl = location.href;
  const deadline = Date.now() + 2500;
  const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
  const normalize = (text: string) => text.replace(/([a-z])([A-Z])/g, "$1 $2")
    .normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\blinked in\b/g, "linkedin");
  const clean = (text: string) => normalize(text.replace(/\((?:required|optional)\)|\b(?:required|optional)\b/gi, ""))
    .replace(/^(?:please enter|enter|your) /, "");
  const aliases: Record<string, keyof AutofillProfile> = {
    "name": "fullName", "full name": "fullName", "legal name": "fullName", "your name": "fullName",
    "first name": "firstName", "given name": "firstName", "last name": "lastName", "family name": "lastName", "surname": "lastName",
    "email": "email", "email address": "email", "e mail": "email", "e mail address": "email",
    "phone": "phone", "phone number": "phone", "mobile": "phone", "mobile phone": "phone", "mobile number": "phone", "telephone": "phone",
    "address": "address", "street address": "address", "address line 1": "address", "address 1": "address",
    "city": "city", "town": "city", "state": "state", "province": "state", "state province": "state",
    "zip": "postalCode", "zip code": "postalCode", "postal code": "postalCode", "zip postal code": "postalCode",
    "country": "country", "country region": "country",
    "linkedin": "linkedin", "linkedin url": "linkedin", "linkedin profile": "linkedin", "linkedin profile url": "linkedin",
    "website": "website", "personal website": "website", "portfolio": "website", "portfolio url": "website", "website url": "website",
    "first legal name": "firstName", "legal first name": "firstName", "forename": "firstName",
    "last legal name": "lastName", "legal last name": "lastName", "full legal name": "fullName",
    "given names": "firstName", "first given name": "firstName", "last family name": "lastName",
    "candidate name": "fullName", "applicant name": "fullName", "first and last name": "fullName",
    "primary email": "email", "primary email address": "email", "confirm email": "email", "confirm email address": "email",
    "contact email": "email", "contact email address": "email", "emailaddress": "email",
    "contact number": "phone", "contact phone": "phone", "contact phone number": "phone", "telephone number": "phone",
    "mobile phone number": "phone", "cell phone": "phone", "cell phone number": "phone", "primary phone": "phone",
    "home address": "address", "street": "address", "street address line 1": "address", "address line one": "address",
    "city town": "city", "town city": "city", "current city": "city", "city of residence": "city",
    "state or province": "state", "province state": "state", "region state province": "state",
    "postal zip code": "postalCode", "zip postal": "postalCode", "postcode": "postalCode", "post code": "postalCode", "zipcode": "postalCode",
    "country of residence": "country", "country of residency": "country", "current country": "country",
    "linkedin link": "linkedin", "link to linkedin profile": "linkedin",
    "website portfolio": "website", "website portfolio url": "website", "personal website url": "website", "portfolio link": "website",
    "firstname": "firstName", "fname": "firstName", "givenname": "firstName",
    "lastname": "lastName", "lname": "lastName", "familyname": "lastName", "fullname": "fullName",
    "phonenumber": "phone", "phone number including country code": "phone", "mobilephone": "phone",
    "postalcode": "postalCode", "addressline1": "address", "state province region": "state",
  };
  const autocomplete: Record<string, keyof AutofillProfile> = {
    name: "fullName", "given-name": "firstName", "family-name": "lastName", email: "email", tel: "phone",
    "street-address": "address", "address-line1": "address", "address-level2": "city", "address-level1": "state",
    "postal-code": "postalCode", country: "country", "country-name": "country", url: "website",
  };
  const parent = (node: Element): Element | null => node.parentElement ?? (node.getRootNode() as ShadowRoot).host ?? null;
  const ancestors = (field: Element, matches: (node: Element) => boolean): boolean => {
    for (let node: Element | null = field; node; node = parent(node)) if (matches(node)) return true;
    return false;
  };
  const visible = (field: Element) => {
    if (!field.isConnected) return false;
    for (let node: Element | null = field; node; node = node.parentElement ?? (node.getRootNode() as ShadowRoot).host ?? null) {
      const style = getComputedStyle(node);
      if (node.hasAttribute("hidden") || node.getAttribute("aria-hidden") === "true" || node.hasAttribute("inert") ||
        style.display === "none" || ["hidden", "collapse"].includes(style.visibility) || style.opacity === "0") return false;
    }
    return field.getClientRects().length > 0;
  };
  const native = (field: Field): field is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement =>
    field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement;
  const combo = (field: Field) => !(field instanceof HTMLSelectElement) && field.getAttribute("role") === "combobox";
  const eligible = (field: Field) => visible(field) && !field.matches(":disabled") &&
    !ancestors(field, (node) => node.getAttribute("aria-disabled") === "true" || node.matches('search, [role="search"], :disabled')) &&
    field.getAttribute("aria-readonly") !== "true" &&
    !("readOnly" in field && field.readOnly && !combo(field)) &&
    !(field instanceof HTMLInputElement && !["text", "email", "tel", "url"].includes(field.type)) &&
    !(field instanceof HTMLSelectElement && field.multiple) &&
    !ancestors(field, (node) => node.matches("form") && !!node.querySelector('input[type="password"]')) &&
    !(native(field) && field.form?.querySelector('input[type="password"]'));
  const labelText = (label: Element) => {
    const copy = label.cloneNode(true) as Element;
    copy.querySelectorAll('input, select, textarea, button, [role="combobox"], [role="tooltip"], [aria-hidden="true"], [hidden]').forEach((node) => node.remove());
    return copy.textContent ?? "";
  };
  const autocompleteKey = (field: Field) => (field.getAttribute("autocomplete") ?? "").toLowerCase().split(/\s+/)
    .map((token) => autocomplete[token]).find(Boolean);
  const dialingCountry = (field: Field) => ancestors(field, (node) =>
    node.matches(".phone-input__country, .iti") || (node.matches("fieldset") &&
      aliases[clean(node.querySelector(":scope > legend")?.textContent ?? "")] === "phone"));
  const identify = (field: Field): Key | undefined => {
    const root = field.getRootNode() as Document | ShadowRoot;
    // A whole phone number is not a valid answer for a separately requested number component.
    if ((field.getAttribute("autocomplete") ?? "").toLowerCase().split(/\s+/).some((token) => token.startsWith("tel-"))) return;
    // Contact labels are also used for references and emergency contacts.
    if (ancestors(field, (node) => {
      if (!node.matches('fieldset, [role="group"], form')) return false;
      const label = [node.getAttribute("aria-label") ?? "", node.matches("fieldset") ? node.querySelector(":scope > legend")?.textContent ?? "" : "",
        ...(node.getAttribute("aria-labelledby") ?? "").split(/\s+/).map((id) => root.getElementById(id)?.textContent ?? "")].join(" ");
      return /\b(?:reference|references|referee|emergency|supervisor|spouse|parent)\b/.test(normalize(label));
    })) return;
    const labelledBy = (field.getAttribute("aria-labelledby") ?? "").split(/\s+/)
      .map((id) => root.getElementById(id)).filter((node): node is HTMLElement => !!node && node !== field)
      .map(labelText).join(" ");
    const labels = [labelledBy, field.getAttribute("aria-label") ?? "",
      ...(native(field) ? Array.from(field.labels ?? []).map(labelText) : [])].map(clean).filter(Boolean);
    // Every explicit label must agree. A generic attribute cannot override a screening question.
    if (labels.length) {
      const keys = labels.map((label) => aliases[label]);
      const key = keys[0];
      if (!key || keys.some((candidate) => candidate !== key)) return;
      if (key === "country" && dialingCountry(field)) return;
      const auto = autocompleteKey(field);
      return auto && auto !== key && !(key === "linkedin" && auto === "website") ? undefined : key;
    }
    const attributes = [field.getAttribute("name") ?? "", field.id, field.getAttribute("data-automation-id") ?? ""];
    // Support names such as application[first_name], without matching reference[first_name].
    const keys = attributes.map((text) => clean(text).replace(/^(?:job application|application|applicant|candidate|contact|personal|user) /, ""))
      .map((text) => aliases[text]).filter(Boolean);
    const placeholder = aliases[clean(field.getAttribute("placeholder") ?? "")];
    if (placeholder) keys.push(placeholder);
    const auto = autocompleteKey(field);
    if (auto) keys.push(auto);
    if (!keys.length && field instanceof HTMLInputElement && ["email", "tel"].includes(field.type) &&
      !attributes.some((text) => text.trim()) && !field.getAttribute("placeholder")) return field.type === "email" ? "email" : "phone";
    if (attributes.some((text) => /\b(?:reference|referee|emergency|manager|supervisor|spouse|parent|search|login|username)\b/.test(normalize(text)))) return;
    const key = keys.length && keys.every((key) => key === keys[0]) ? keys[0] : undefined;
    return key === "country" && dialingCountry(field) ? undefined : key;
  };
  const placeholders = (text: string) => /^(?:|select|choose|please select|please choose|select one|choose one|select an option|select option|please select an option|select your country|select country|select state|select province|select city|select a country|select a state|choose country|choose state)$/.test(normalize(text));
  const lists = (field: Field): Element[] => {
    const root = field.getRootNode() as Document | ShadowRoot;
    return (field.getAttribute("aria-controls") ?? field.getAttribute("aria-owns") ?? "").split(/\s+/)
      .map((id) => root.getElementById(id)).filter((node): node is HTMLElement => !!node && node.getAttribute("role") === "listbox");
  };
  const selectedLabel = (field: Field) => field.closest('[class*="-control"], [class*="__control"]')
    ?.querySelector('[class*="singleValue"], [class*="single-value"], [class*="multiValue"], [class*="multi-value"]')?.textContent?.trim() ?? "";
  const currentValue = (field: Field) => (combo(field) ? selectedLabel(field) : "") ||
    (native(field) ? field.value : field.getAttribute("aria-valuetext") ?? field.textContent ?? "");
  const blank = (field: Field) => {
    if (field instanceof HTMLSelectElement) {
      const option = field.selectedOptions[0];
      return !field.value.trim() || (!!option && placeholders(option.textContent ?? ""));
    }
    if (combo(field)) {
      if (lists(field).some((list) => !!list.querySelector('[role="option"][aria-selected="true"]'))) return false;
      // React Select keeps its selected label beside an empty search input.
      if (selectedLabel(field)) return false;
      if (native(field)) return !field.value.trim();
      return placeholders(field.getAttribute("aria-valuetext") ?? field.textContent ?? "");
    }
    return native(field) && !field.value.trim();
  };
  const countryAliases: Record<string, string> = {
    us: "US", usa: "US", "u s": "US", "u s a": "US", "united states": "US", "united states of america": "US",
    uk: "GB", gb: "GB", gbr: "GB", "u k": "GB", "united kingdom": "GB", "great britain": "GB",
    ca: "CA", can: "CA", canada: "CA", au: "AU", aus: "AU", australia: "AU",
    in: "IN", ind: "IN", india: "IN", de: "DE", deu: "DE", germany: "DE", deutschland: "DE",
    fr: "FR", fra: "FR", france: "FR", nz: "NZ", nzl: "NZ", "new zealand": "NZ",
    ie: "IE", irl: "IE", ireland: "IE", sg: "SG", sgp: "SG", singapore: "SG",
  };
  // Intl supplies English names for ISO country codes without a country-name dependency.
  try {
    const names = new Intl.DisplayNames(["en"], { type: "region", fallback: "none" });
    for (let first = 65; first <= 90; first++) for (let second = 65; second <= 90; second++) {
      const code = String.fromCharCode(first, second);
      const name = names.of(code);
      if (name && code !== "ZZ") {
        countryAliases[normalize(name)] ??= code;
        countryAliases[code.toLowerCase()] ??= code;
      }
    }
  } catch { /* Explicit common aliases still work if Intl region names are unavailable. */ }
  const countryCode = (value: string) => countryAliases[normalize(value)] ?? "";
  const regions: Record<string, string> = {
    US: "AL:Alabama|AK:Alaska|AZ:Arizona|AR:Arkansas|CA:California|CO:Colorado|CT:Connecticut|DE:Delaware|DC:District of Columbia|FL:Florida|GA:Georgia|HI:Hawaii|ID:Idaho|IL:Illinois|IN:Indiana|IA:Iowa|KS:Kansas|KY:Kentucky|LA:Louisiana|ME:Maine|MD:Maryland|MA:Massachusetts|MI:Michigan|MN:Minnesota|MS:Mississippi|MO:Missouri|MT:Montana|NE:Nebraska|NV:Nevada|NH:New Hampshire|NJ:New Jersey|NM:New Mexico|NY:New York|NC:North Carolina|ND:North Dakota|OH:Ohio|OK:Oklahoma|OR:Oregon|PA:Pennsylvania|RI:Rhode Island|SC:South Carolina|SD:South Dakota|TN:Tennessee|TX:Texas|UT:Utah|VT:Vermont|VA:Virginia|WA:Washington|WV:West Virginia|WI:Wisconsin|WY:Wyoming|PR:Puerto Rico|VI:U.S. Virgin Islands|GU:Guam|AS:American Samoa|MP:Northern Mariana Islands",
    CA: "AB:Alberta|BC:British Columbia|MB:Manitoba|NB:New Brunswick|NL:Newfoundland and Labrador|NS:Nova Scotia|NT:Northwest Territories|NU:Nunavut|ON:Ontario|PE:Prince Edward Island|QC:Quebec|SK:Saskatchewan|YT:Yukon",
    AU: "ACT:Australian Capital Territory|NSW:New South Wales|NT:Northern Territory|QLD:Queensland|SA:South Australia|TAS:Tasmania|VIC:Victoria|WA:Western Australia",
  };
  const equivalent = (left: string, right: string, key: Key) => {
    if (key !== "country" && key !== "state") return left.trim().toLowerCase() === right.trim().toLowerCase();
    if (normalize(left) === normalize(right)) return true;
    if (key === "country") return !!countryCode(left) && countryCode(left) === countryCode(right);
    if (key === "state") {
      const entries = (regions[countryCode(profile.country)] ?? "").split("|").map((region) => region.split(":"));
      return entries.some((entry) => entry.some((part) => normalize(part) === normalize(left)) && entry.some((part) => normalize(part) === normalize(right)));
    }
    return false;
  };
  const valueFor = (key: Key) => profile[key] || (key === "fullName" && profile.firstName && profile.lastName ? `${profile.firstName} ${profile.lastName}` : "");
  const retained = (field: Field, expected: string, key: Key) => {
    const value = currentValue(field);
    if (field instanceof HTMLSelectElement) return value === expected;
    if (combo(field)) return equivalent(value, expected, key) || lists(field).some((list) =>
      Array.from(list.querySelectorAll('[role="option"][aria-selected="true"]')).some((option) => equivalent(option.textContent ?? "", expected, key)));
    if (key === "phone") return value.replace(/\D/g, "") === expected.replace(/\D/g, "") && /\d/.test(value);
    return value.trim() === expected.trim();
  };
  const notify = (field: Field) => {
    field.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    field.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
  };
  const write = (field: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, value: string) => {
    const prototype = field instanceof HTMLSelectElement ? HTMLSelectElement.prototype
      : field instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value")!.set!.call(field, value);
  };
  const selectCombo = async (field: Field, value: string, key: Key): Promise<boolean> => {
    if (!["country", "state", "city"].includes(key) ||
      !["listbox", "true", null].includes(field.getAttribute("aria-haspopup")) ||
      !!field.closest('[class*="--is-multi"]') ||
      (!field.hasAttribute("aria-expanded") && !field.hasAttribute("aria-controls") && !field.hasAttribute("aria-owns")) ||
      (field instanceof HTMLButtonElement && field.type === "submit" && !!field.form)) return false;
    attempted.add(field);
    const opened = field.getAttribute("aria-expanded") !== "true";
    const previousFocus = field.ownerDocument.activeElement;
    try {
      if (opened) {
        field.focus({ preventScroll: true });
        if (field.getAttribute("aria-expanded") !== "true") {
          field.dispatchEvent(new MouseEvent("mousedown", { button: 0, bubbles: true, composed: true, cancelable: true }));
          field.dispatchEvent(new MouseEvent("mouseup", { button: 0, bubbles: true, composed: true, cancelable: true }));
          await sleep(0);
          if (location.href !== startedUrl || !eligible(field) || touched.has(field) || !blank(field)) return false;
          if (field.getAttribute("aria-expanded") !== "true") field.click();
        }
      }
      for (let retry = 0; retry < 5 && Date.now() < deadline; retry++) {
        if (location.href !== startedUrl || !eligible(field) || touched.has(field) || !blank(field)) return false;
        const linkedLists = lists(field).filter(visible);
        if (linkedLists.some((list) => list.getAttribute("aria-multiselectable") === "true")) return false;
        const options = linkedLists.flatMap((list) => Array.from(list.querySelectorAll<HTMLElement>('[role="option"]')))
          .filter((option) => visible(option) && !ancestors(option, (node) => node.getAttribute("aria-disabled") === "true" || node.matches(":disabled")) &&
            equivalent(option.textContent ?? "", value, key));
        if (options.length > 1) return false;
        if (options.length === 1) {
          options[0].click();
          await sleep(50);
          return retained(field, value, key);
        }
        await sleep(60);
      }
      return false;
    } finally {
      if (opened && field.isConnected && field.getAttribute("aria-expanded") === "true") {
        field.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, composed: true }));
      }
      if (document.activeElement === field && previousFocus instanceof HTMLElement && previousFocus.isConnected && !touched.has(field)) previousFocus.focus({ preventScroll: true });
    }
  };
  const collect = (root: Document | ShadowRoot): Field[] => {
    if (!roots.has(root)) {
      roots.add(root);
      root.addEventListener("input", onUserInput, true);
      root.addEventListener("change", onUserInput, true);
    }
    const fields = Array.from(root.querySelectorAll<Field>('input, select, textarea, [role="combobox"]'));
    for (const node of Array.from(root.querySelectorAll("*"))) if (node.shadowRoot) fields.push(...collect(node.shadowRoot));
    return fields;
  };
  const onUserInput = (event: Event) => {
    if (event.isTrusted && event.target instanceof Element) touched.add(event.target);
  };
  try {
    // Bounded rescans pick up dependent controls and delayed options without continuously watching the page.
    for (const delay of [0, 150, 250, 400]) {
      if (delay) await sleep(delay);
      if (location.href !== startedUrl || Date.now() >= deadline) break;
      const fields = collect(document);
      // Country changes often rebuild the state/province picker.
      fields.sort((a, b) => Number(identify(b) === "country") - Number(identify(a) === "country"));
      for (const field of fields) {
        if (location.href !== startedUrl || Date.now() >= deadline) break;
        if (!eligible(field) || touched.has(field) || outcomes.get(field)?.kind === "filled" || attempted.has(field)) continue;
        const key = identify(field);
        if (!key) continue;
        if (combo(field) && !field.hasAttribute("aria-expanded") && !field.hasAttribute("aria-controls") && !field.hasAttribute("aria-owns")) continue;
        if (!blank(field)) { outcomes.set(field, { kind: "preserved", key }); continue; }
        const value = valueFor(key);
        outcomes.set(field, { kind: "missing", key });
        if (!value) continue;
        if (key === "state" && profile.country && fields.some((country) => {
          if (identify(country) !== "country" || !eligible(country) || blank(country) || country.closest("form") !== field.closest("form")) return false;
          const selected = country instanceof HTMLSelectElement ? country.selectedOptions[0]?.textContent ?? country.value
            : currentValue(country);
          return !equivalent(selected, profile.country, "country");
        })) continue;
        try {
          if (combo(field)) {
            if (await selectCombo(field, value, key)) outcomes.set(field, { kind: "filled", key, expected: value });
          } else if (native(field)) {
            let next = value;
            if (field instanceof HTMLSelectElement) {
              const options = Array.from(field.options).filter((option) => option.value && !option.disabled &&
                !option.parentElement?.matches("optgroup:disabled") && !placeholders(option.textContent ?? "") &&
                (equivalent(option.value, value, key) || equivalent(option.textContent ?? "", value, key)));
              if (options.length !== 1) continue;
              next = options[0].value;
            } else if ((field.maxLength >= 0 && next.length > field.maxLength) ||
              (field.minLength > 0 && next.length < field.minLength)) continue;
            // Recheck because earlier fields may have synchronously changed this one.
            if (!eligible(field) || !blank(field) || touched.has(field)) continue;
            attempted.add(field);
            const previous = field.value;
            write(field, next);
            const validity = field.validity;
            if (validity.typeMismatch || validity.patternMismatch || validity.badInput || validity.rangeOverflow ||
              validity.rangeUnderflow || validity.stepMismatch || validity.tooLong || validity.tooShort) {
              write(field, previous); continue;
            }
            notify(field);
            outcomes.set(field, { kind: "filled", key, expected: next });
          }
        } catch {
          // One unsupported widget must not prevent the remaining fields from filling.
          outcomes.set(field, { kind: "missing", key });
        }
      }
    }
    await sleep(100);
    const result = { filled: 0, preserved: 0, missing: 0 };
    for (const [field, outcome] of outcomes) {
      if (!visible(field)) continue;
      if (outcome.kind === "filled" && (!retained(field, outcome.expected!, outcome.key) || field.getAttribute("aria-invalid") === "true" ||
        (native(field) && !field.validity.valid))) result.missing++;
      else result[outcome.kind]++;
    }
    return result;
  } finally {
    for (const root of roots) {
      root.removeEventListener("input", onUserInput, true);
      root.removeEventListener("change", onUserInput, true);
    }
  };
}
