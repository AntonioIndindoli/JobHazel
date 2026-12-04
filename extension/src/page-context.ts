import type { CapturedPageContext } from "./capture.js";

export type PageContextResult = CapturedPageContext | { error: string };

// Chrome serializes this function for injection. Keep helpers and constants
// inside it so it does not depend on the service worker's module scope.
export async function readPageContext(waitMs = 3_000): Promise<PageContextResult> {
  const pageUrl = new URL(window.location.href);
  const isLinkedInJob = /(^|\.)linkedin\.com$/i.test(pageUrl.hostname) && /^\/jobs(?:\/|$)/.test(pageUrl.pathname);
  const isIndeedJob = /(^|\.)indeed\.com$/i.test(pageUrl.hostname) &&
    (/^\/(?:jobs|viewjob)\/?$/.test(pageUrl.pathname) || pageUrl.pathname.startsWith("/q-"));
  const isCareerTakesJob = /^(?:www\.)?careertakes\.ai$/i.test(pageUrl.hostname) && /^\/jobs\/apply\/?$/.test(pageUrl.pathname);
  const byteDanceJobId = /^(?:www\.)?joinbytedance\.com$/i.test(pageUrl.hostname)
    ? pageUrl.pathname.match(/^\/search\/(\d+)\/?$/)?.[1] : null;

  const standaloneSelector = '[data-sdui-screen="com.linkedin.sdui.flagshipnav.jobs.JobDetails"]';
  const sduiSelector = `${standaloneSelector}, [data-sdui-screen="com.linkedin.sdui.flagshipnav.jobs.SemanticJobDetails"]`;
  const panelSelector = [
    standaloneSelector,
    '[data-sdui-screen="com.linkedin.sdui.flagshipnav.jobs.SemanticJobDetails"]',
    ".jobs-search__job-details--container", ".jobs-search__job-details",
    ".jobs-search-two-pane__job-details", ".jobs-details__main-content",
    ".jobs-details", ".job-view-layout", ".scaffold-layout__detail",
    "[data-test-id='job-details']",
  ].join(",");
  const descriptionSelectors = [
    '[id^="JobDetails_AboutTheJob_"]',
    "#job-details", ".jobs-description__content", ".jobs-description-content__text",
    ".jobs-description .jobs-box__html-content", ".description__text .show-more-less-html__markup",
  ];
  const titleSelectors = [
    ".job-details-jobs-unified-top-card__job-title h1",
    ".job-details-jobs-unified-top-card__job-title",
    ".jobs-unified-top-card__job-title", ".top-card-layout__title", "h1", "h2 a[href*='/jobs/view/']",
  ];
  const companySelectors = [
    ".job-details-jobs-unified-top-card__company-name", ".jobs-unified-top-card__company-name",
    ".topcard__org-name-link", "a[href*='/company/']",
  ];
  const locationSelectors = [
    ".job-details-jobs-unified-top-card__tertiary-description-container",
    ".job-details-jobs-unified-top-card__primary-description-container .tvm__text--low-emphasis",
    ".jobs-unified-top-card__bullet", ".topcard__flavor--bullet",
  ];

  function visible(element: Element): boolean {
    if (element.closest("[hidden], [aria-hidden='true']")) return false;
    const style = window.getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden") return false;
    // LinkedIn SDUI wrappers use display: contents, so the wrapper has no box.
    return element.getClientRects().length > 0 ||
      ((style.display === "contents" || element.hasAttribute("data-display-contents")) &&
        Array.from(element.children).some(visible));
  }

  function text(element: Element | null): string {
    if (!element) return "";
    return ((element as HTMLElement).innerText ?? element.textContent ?? "")
      .replace(/\u00a0/g, " ").replace(/[\t ]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
  }

  function first(root: Element, selectors: string[]): Element | null {
    for (const selector of selectors) {
      const match = Array.from(root.querySelectorAll(selector)).find((element) => visible(element) && text(element));
      if (match) return match;
    }
    return null;
  }

  function jobIdFromUrl(value: string | null): string | null {
    if (!value) return null;
    try {
      const url = new URL(value, pageUrl);
      if (!/(^|\.)linkedin\.com$/i.test(url.hostname)) return null;
      const queryId = url.searchParams.get("currentJobId");
      if (queryId && /^\d+$/.test(queryId)) return queryId;
      return url.pathname.match(/^\/jobs\/view\/(?:[^/]*-)?(\d+)\/?$/)?.[1] ?? null;
    } catch { return null; }
  }

  function panelFor(description: Element): Element | null {
    const known = description.closest(panelSelector);
    // Semantic fallback for layouts whose CSS class names have changed.
    // A main-content wrapper may hold only the description, with a sibling header.
    let parent = known ?? description.parentElement;
    while (parent && parent !== document.body) {
      if (parent.querySelector(".jobs-search-results-list, .jobs-search-results, .jobs-search__results-list")) return null;
      if (first(parent, titleSelectors)) return parent;
      parent = parent.parentElement;
    }
    return null;
  }

  function descriptionText(root: Element): string {
    // The observed SDUI description has lists outside its expandable-text span.
    // Read the whole AboutTheJob section with line breaks, excluding UI controls.
    function read(node: Node): string {
      if (node.nodeType === 3) return node.textContent ?? "";
      if (node.nodeType !== 1) return "";
      const element = node as Element;
      if (/^(BUTTON|INPUT|SELECT|TEXTAREA|SCRIPT|STYLE|SVG)$/.test(element.tagName) ||
        element.hasAttribute("hidden") || element.getAttribute("aria-hidden") === "true" ||
        window.getComputedStyle(element).display === "none") return "";
      if (element.tagName === "BR") return "\n";
      const content = Array.from(element.childNodes).map(read).join("");
      return /^(DIV|P|UL|OL|LI|H[1-6]|SECTION|ARTICLE)$/.test(element.tagName) ? `\n${content}\n` : content;
    }
    return read(root).replace(/\u00a0/g, " ").replace(/[\t ]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  function linkedInDescriptions(): Set<Element> {
    const descriptions = new Set(descriptionSelectors.flatMap((selector) => Array.from(document.querySelectorAll(selector))));
    // Some SDUI cards no longer have a JobDetails_AboutTheJob ID. Locate their
    // first content container from the heading, keeping lists outside the intro.
    // Never climb past that card into company profiles or recommendation widgets.
    for (const panel of Array.from(document.querySelectorAll(sduiSelector))) {
      for (const heading of Array.from(panel.querySelectorAll("h2"))) {
        if (text(heading) !== "About the job" || !visible(heading) ||
          heading.closest('[id^="JobDetails"]') || heading.closest(sduiSelector) !== panel) continue;
        for (let card = heading.parentElement; card && card !== panel; card = card.parentElement) {
          if (text(card) === text(heading)) continue;
          if (card.querySelectorAll("h2").length === 1 &&
            card.querySelector('[data-testid="expandable-text-box"]') &&
            !card.querySelector('[id^="JobDetails"]')) descriptions.add(card);
          break;
        }
      }
    }
    return descriptions;
  }

  function sduiHeader(panel: Element, description: Element, jobId: string | null) {
    if (panel.matches(standaloneSelector)) return standaloneHeader(panel, description, jobId);
    for (const link of Array.from(panel.querySelectorAll("a[href*='/jobs/view/']"))) {
      const linkJobId = jobIdFromUrl(link.getAttribute("href"));
      if (!linkJobId || (jobId && linkJobId !== jobId) || !visible(link) || !text(link)) continue;
      // Skip compact sticky headers: the main header has the company link and
      // location paragraph together, before the description and network widgets.
      for (let parent = link.parentElement; parent && parent !== panel && !parent.contains(description); parent = parent.parentElement) {
        const company = text(first(parent, ["a[href*='/company/']"])).replace(/\s+/g, " ");
        if (!company) continue;
        const paragraphs = Array.from(parent.querySelectorAll("p")).filter(visible).map(text);
        const location = paragraphs.find((line) => /[·•]/.test(line) && !/^(?:Promoted|Responses)/i.test(line))
          ?.split(/\s*[·•]\s*/)[0]?.trim() ?? "";
        const insightsRoot = parent.parentElement && !parent.parentElement.contains(description) ? parent.parentElement : parent;
        const insights = Array.from(insightsRoot.querySelectorAll("a[href*='/jobs/search-results/']"))
          .filter(visible).map(text).filter((line) => /^(?:Hybrid|Remote|On[- ]site|Full[- ]time|Part[- ]time|Contract|Temporary|Internship|[$€£])/i.test(line));
        return { titleElement: link, company, location, insights };
      }
    }
    return null;
  }

  function standaloneHeader(panel: Element, description: Element, jobId: string | null) {
    if (!jobId) return null;
    // Standalone SDUI uses a plain paragraph for the title. Locate the compact
    // company/title/location group before AboutTheJob, without entering widgets
    // or treating salary and employment badges (which link to this job) as titles.
    for (const companyLink of Array.from(panel.querySelectorAll("a[href*='/company/']"))) {
      if (!visible(companyLink) || !text(companyLink) ||
        !(companyLink.compareDocumentPosition(description) & Node.DOCUMENT_POSITION_FOLLOWING)) continue;
      for (let header = companyLink.parentElement; header && header !== panel && !header.contains(description); header = header.parentElement) {
        if (header.querySelector("h2, [id^='JobDetails']")) break;
        const paragraphs = Array.from(header.querySelectorAll("p")).filter((el) => visible(el) && text(el));
        const locationElement = paragraphs.find((el) => /[·•].*(?:\bago\b|\bapplicants?\b)/i.test(text(el)));
        if (!locationElement) continue;
        const titles = paragraphs.filter((el) =>
          !el.contains(companyLink) && !companyLink.contains(el) && !el.querySelector("a[href*='/company/']") &&
          (companyLink.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) &&
          (el.compareDocumentPosition(locationElement) & Node.DOCUMENT_POSITION_FOLLOWING) &&
          !el.closest("a, button, [role='button']") &&
          !el.querySelector("a[href]:not([href='#']), button"));
        if (titles.length !== 1 || titles[0]!.closest("[aria-busy='true']")) return null;
        const titleElement = titles[0]!;
        const insightsRoot = header.parentElement && !header.parentElement.contains(description) ? header.parentElement : header;
        const insightLinks = Array.from(insightsRoot.querySelectorAll("a[href*='/jobs/']"))
          .filter((el) => visible(el) && /^(?:Hybrid|Remote|On[- ]site|Full[- ]time|Part[- ]time|Contract|Temporary|Internship|[$€£])/i.test(text(el)));
        if (insightLinks.some((el) => jobIdFromUrl(el.getAttribute("href")) !== jobId)) return null;
        return {
          titleElement,
          company: text(companyLink).replace(/\s+/g, " "),
          location: text(locationElement).split(/\s*[·•]\s*/)[0]?.trim() ?? "",
          insights: insightLinks.map(text),
        };
      }
    }
    return null;
  }

  if (/^(?:www\.)?calcareers\.ca\.gov$/i.test(pageUrl.hostname) &&
      /^\/CalHrPublic\/Jobs\/JobPosting(?:Print)?\.aspx$/i.test(pageUrl.pathname)) {
    const field = (id: string) => text(first(document.body, [`#${id}`]));
    const title = field("lblWorkingTitle") || field("lblWorkingTitleHeader");
    const company = field("lblDepartmentName");
    const description = first(document.body, ["#pnlJobDescription"]);
    const end = first(document.body, ["#pnlEEO"]);
    // Find the posting wrapper so later qualifications and application
    // requirements remain included, without the site's header and footer.
    let panel = description?.parentElement;
    while (panel && end && !panel.contains(end)) panel = panel.parentElement;
    const jobText = panel && panel !== document.body && end
      ? descriptionText(panel).split(/(?:^|\n)Job Description and Duties\s*\n/).slice(1).join("\n") : "";
    if (!title || !company || jobText.length < 40) {
      return { error: "JobHazel could not identify this CalCareers posting. Wait for the job details to finish loading, then capture it again." };
    }
    return {
      sourceUrl: pageUrl.href, pageTitle: title,
      rawText: [`Job title: ${title}`, `Company: ${company}`,
        field("lblWorkLocation") && `Work Location: ${field("lblWorkLocation")}`,
        field("lblPrimarySalary"), "Job Description and Duties", jobText].filter(Boolean).join("\n"),
    };
  }

  if (byteDanceJobId) {
    const deadline = Date.now() + Math.max(0, Math.min(waitMs, 3_000));
    let previousSnapshot = "";
    do {
      if (window.location.href !== pageUrl.href) return { error: "The ByteDance job changed during capture. Capture the current posting again." };
      let snapshot: CapturedPageContext | null = null;
      for (const apply of Array.from(document.querySelectorAll('[data-tracking="job-apply-button"]'))) {
        if (apply.getAttribute("tracking-value") !== byteDanceJobId || !visible(apply)) continue;
        // The header and description are sibling sections. Find their shared
        // wrapper, stopping before site navigation and the footer.
        for (let panel = apply.parentElement; panel && panel !== document.body; panel = panel.parentElement) {
          if (!visible(panel) || panel.closest("[aria-busy='true']")) continue;
          const title = text(first(panel, ["h1", "h2"]));
          const sections = Array.from(panel.querySelectorAll(".bd-title")).filter(visible);
          if (!title || !sections.some((el) => text(el) === "Responsibilities") ||
            !sections.some((el) => text(el) === "Qualifications")) continue;
          if (Array.from(panel.querySelectorAll('[data-tracking="job-apply-button"]'))
            .some((el) => el.getAttribute("tracking-value") !== byteDanceJobId)) continue;
          const jobText = sections.map((el) => el.parentElement ? descriptionText(el.parentElement) : "").join("\n\n");
          if (jobText.length < 100) continue;
          const field = (label: string) => {
            const marker = Array.from(panel.querySelectorAll("p")).find((el) => visible(el) && text(el).replace(/\s*:\s*$/, "") === label);
            return text(marker?.nextElementSibling ?? null);
          };
          snapshot = {
            sourceUrl: pageUrl.href, pageTitle: title,
            rawText: [`Job title: ${title}`, "Company: ByteDance", field("Location") && `Location: ${field("Location")}`,
              field("Employment Type") && `Employment Type: ${field("Employment Type")}`, jobText].filter(Boolean).join("\n"),
          };
          break;
        }
        if (snapshot) break;
      }
      const fingerprint = snapshot ? JSON.stringify(snapshot) : "";
      if (snapshot && (waitMs <= 0 || fingerprint === previousSnapshot)) return snapshot;
      previousSnapshot = fingerprint;
      if (Date.now() >= deadline) break;
      await new Promise<void>((resolve) => window.setTimeout(resolve, 100));
    } while (Date.now() <= deadline);
    return { error: "JobHazel could not identify this ByteDance posting. Wait for the job details to finish loading, then capture it again." };
  }

  if (/^ats(?:\.[a-z0-9-]+)?\.rippling\.com$/i.test(pageUrl.hostname) &&
      /^\/[^/]+\/jobs\/[^/]+\/?$/.test(pageUrl.pathname)) {
    const [, board, , jobId] = pageUrl.pathname.split("/");
    const deadline = Date.now() + Math.max(0, Math.min(waitMs, 3_000));
    let previousSnapshot = "";
    do {
      if (window.location.href !== pageUrl.href) return { error: "The Rippling job changed during capture. Capture the current posting again." };
      let snapshot: CapturedPageContext | null = null;
      try {
        const data = JSON.parse(document.querySelector("#__NEXT_DATA__")?.textContent ?? "{}").props?.pageProps?.apiData;
        const job = data?.jobPost;
        const panel = document.querySelector("main");
        const title = panel ? text(first(panel, ["h1"])) : "";
        const description = panel ? first(panel, [".ATS_htmlPreview"]) : null;
        const jobText = description ? descriptionText(description) : "";
        const company = typeof job?.companyName === "string" ? job.companyName.trim() : "";
        if (job?.uuid === jobId && job.board?.slug === board && title === job.name &&
            company && jobText.length >= 40 && !panel?.closest("[aria-busy='true']")) {
          const locations = Array.isArray(job.workLocations) ? job.workLocations : data.workLocations;
          const location = Array.isArray(locations) ? locations.filter((value: unknown) => typeof value === "string").join("; ") : "";
          const employmentType = typeof job.employmentType?.id === "string" ? job.employmentType.id : "";
          snapshot = {
            sourceUrl: pageUrl.href, pageTitle: title,
            rawText: [`Job title: ${title}`, `Company: ${company}`, location && `Location: ${location}`,
              employmentType, jobText].filter(Boolean).join("\n"),
          };
        }
      } catch { /* Ignore incomplete hydration data until the posting settles. */ }
      const fingerprint = snapshot ? JSON.stringify(snapshot) : "";
      if (snapshot && (waitMs <= 0 || fingerprint === previousSnapshot)) return snapshot;
      previousSnapshot = fingerprint;
      if (Date.now() >= deadline) break;
      await new Promise<void>((resolve) => window.setTimeout(resolve, 100));
    } while (Date.now() <= deadline);
    return { error: "JobHazel could not identify this Rippling posting. Wait for the job details to finish loading, then capture it again." };
  }

  if (isCareerTakesJob) {
    const expectedId = pageUrl.searchParams.get("id");
    const deadline = Date.now() + Math.max(0, Math.min(waitMs, 3_000));
    let previousSnapshot = "";
    do {
      if (window.location.href !== pageUrl.href) return { error: "The CareerTakes job changed during capture. Capture the current posting again." };
      for (const panel of Array.from(document.querySelectorAll("[data-job-id]"))) {
        if (!expectedId || panel.getAttribute("data-job-id") !== expectedId || !visible(panel) || panel.closest("[aria-busy='true']")) continue;
        // CSS module suffixes change between builds. Both observed A/B layouts
        // retain the component field names inside their class tokens.
        const title = text(first(panel, ['[class*="_jobTitle__"]']));
        const companyInfo = first(panel, ['[class*="_companyInfo__"]']);
        const company = text(companyInfo ? first(companyInfo, ["span"]) : null);
        const description = first(panel, ['[class*="_markdownContent__"]', '[class*="_jobContent__"]']);
        const jobText = description ? descriptionText(description) : "";
        if (!title || !company || jobText.length < 40) continue;
        const location = text(panel.querySelector("svg.lucide-map-pin")?.parentElement?.querySelector("span") ?? null);
        const tags = Array.from(panel.querySelectorAll('[class*="_jobTags__"] span')).filter(visible).map(text);
        const brief = text(first(panel, ['[class*="_jobBrief__"]']));
        const snapshot = {
          sourceUrl: pageUrl.href, pageTitle: title,
          rawText: [`Job title: ${title}`, `Company: ${company}`, location && `Location: ${location}`,
            ...tags, brief, jobText].filter(Boolean).join("\n"),
        };
        const fingerprint = JSON.stringify(snapshot);
        if (waitMs <= 0 || fingerprint === previousSnapshot) return snapshot;
        previousSnapshot = fingerprint;
        break;
      }
      if (Date.now() >= deadline) break;
      await new Promise<void>((resolve) => window.setTimeout(resolve, 100));
    } while (Date.now() <= deadline);
    return { error: "JobHazel could not identify this CareerTakes posting. Wait for the job details to finish loading, then capture it again." };
  }

  if (/^(?:job-boards|boards)\.greenhouse\.io$/i.test(pageUrl.hostname) &&
      /^\/[^/]+\/jobs\/\d+\/?$/.test(pageUrl.pathname)) {
    const panel = document.querySelector(".job-post-container");
    if (panel) {
      const title = text(first(panel, [".job__title h1"]));
      const description = first(panel, [".job__description"]);
      const jobText = description ? descriptionText(description) : "";
      if (!title || jobText.length < 40) return { error: "Wait for the Greenhouse job details to finish loading, then capture again." };
      const application = document.title.match(/^Job Application for (.+?) at (.+)$/i);
      const boardName = decodeURIComponent(pageUrl.pathname.split("/")[1]!);
      const escapedBoardName = boardName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const company = (application?.[1]?.trim() === title ? application[2]?.trim() : "") ||
        jobText.match(new RegExp(`\\b${escapedBoardName}\\b`, "i"))?.[0] ||
        boardName.split(/[-_]+/).map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
      const location = text(first(panel, [".job__title .job__location"]));
      return {
        sourceUrl: pageUrl.href, pageTitle: title,
        rawText: [`Job title: ${title}`, `Company: ${company}`, location && `Location: ${location}`, jobText].filter(Boolean).join("\n"),
      };
    }
  }

  if (pageUrl.hostname === "jobs.gem.com") {
    const panel = document.querySelector('[class*="jobPostingContent-"]');
    const title = panel ? text(first(panel, ['[class*="jobPostingHeader-"]'])) : "";
    const jobText = panel ? Array.from(panel.querySelectorAll('[class*="typography-"]')).filter(visible).map(descriptionText).join("\n\n") : "";
    if (!title || jobText.length < 40) return { error: "Wait for the Gem job details to finish loading, then capture again." };
    let company = "";
    for (const script of Array.from(document.querySelectorAll('script[type="application/ld+json"]'))) {
      try {
        const visit = (value: any): void => {
          if (!value || typeof value !== "object") return;
          if ([value["@type"]].flat().includes("JobPosting") && value.title?.trim() === title.trim()) {
            company = typeof value.hiringOrganization === "string" ? value.hiringOrganization : value.hiringOrganization?.name ?? "";
          }
          Object.values(value).forEach(visit);
        };
        visit(JSON.parse(script.textContent ?? ""));
      } catch { /* Malformed structured data must not block visible content. */ }
    }
    company ||= jobText.match(/(?:^|\n)\s*([A-Z][\w& .-]{1,60})[’']s mission\b/)?.[1] ?? "";
    const location = panel ? text(first(panel, ['[class*="attributesContainer-"] [class*="iconLabel-"]'])) : "";
    return {
      sourceUrl: pageUrl.href, pageTitle: title,
      rawText: [`Job title: ${title}`, company && `Company: ${company}`, location && `Location: ${location}`, jobText].filter(Boolean).join("\n"),
    };
  }

  if (/^(?:www\.)?workatastartup\.com$/i.test(pageUrl.hostname) && /^\/jobs\/\d+\/?$/.test(pageUrl.pathname)) {
    const jobId = pageUrl.pathname.split("/")[2];
    for (const element of Array.from(document.querySelectorAll("[data-page]"))) {
      try {
        const { props } = JSON.parse(element.getAttribute("data-page") ?? "{}");
        const job = props?.job;
        if (String(job?.id) !== jobId || typeof job.title !== "string" || typeof props.company?.name !== "string" || typeof job.descriptionHtml !== "string") continue;
        const content = new DOMParser().parseFromString([job.descriptionHtml, job.interviewProcessHtml].filter((value) => typeof value === "string").join("\n"), "text/html");
        const jobText = descriptionText(content.body);
        if (!job.title.trim() || !props.company.name.trim() || !jobText) continue;
        return {
          sourceUrl: pageUrl.href, pageTitle: job.title,
          rawText: [`Job title: ${job.title}`, `Company: ${props.company.name}`,
            job.location && `Location: ${job.location}`, job.salaryRange && `Salary: ${job.salaryRange}`, jobText].filter(Boolean).join("\n"),
        };
      } catch { /* Ignore malformed or unrelated page payloads. */ }
    }
    return { error: "Wait for the Work at a Startup job details to finish loading, then capture again." };
  }

  if (isIndeedJob) {
    const standalone = /^\/viewjob\/?$/.test(pageUrl.pathname);
    const expectedKey = pageUrl.searchParams.get(standalone ? "jk" : "vjk");
    const deadline = Date.now() + Math.max(0, Math.min(waitMs, 3_000));
    let previousSnapshot = "";
    do {
      if (window.location.href !== pageUrl.href) break;
      const root = standalone ? document.body : document.querySelector("#jobsearch-ViewjobPaneWrapper");
      const panel = root?.querySelector('[data-testid="viewjob-main-content"]') ?? root;
      let snapshot: CapturedPageContext | null = null;
      if (panel && !panel.closest("[aria-busy='true']")) {
        const title = text(first(panel, ['[data-testid="vj-job-title"]', ".jobsearch-JobInfoHeader-title"]));
        const companyLink = first(panel, ['[data-testid="company-info-metadata"] a[href*="/cmp/"]']);
        const company = text(companyLink ?? first(panel, [
          '[data-testid="inlineHeader-companyName"]', '[data-testid="company-name"]',
        ]));
        const metadata = panel.querySelector('[data-testid="company-info-metadata"]');
        const location = text(first(panel, ['[data-testid="job-location"]', '[data-testid="inlineHeader-companyLocation"]'])) ||
          Array.from(metadata?.querySelectorAll('[dir="ltr"]') ?? []).filter(visible).map(text)
            .find((value) => /,\s*[A-Z]{2}(?:\s+\d{5}(?:-\d{4})?)?$|^(?:fully )?remote$/i.test(value));
        const description = first(panel, [".simple-job-description-html", "#jobDescriptionText"]);
        const panelKey = companyLink instanceof HTMLAnchorElement
          ? new URLSearchParams(companyLink.search).get("fromjk") : null;
        const jobKey = panelKey || (standalone ? expectedKey : null);
        if (title && description && jobKey && /^[a-f\d]{16}$/i.test(jobKey) &&
          (!expectedKey || expectedKey === jobKey)) {
          snapshot = {
            sourceUrl: new URL(`/viewjob?jk=${jobKey}`, pageUrl).href,
            pageTitle: title,
            rawText: [`Job title: ${title}`, company && `Company: ${company}`, location && `Location: ${location}`,
              descriptionText(description)].filter(Boolean).join("\n"),
          };
        }
      }
      const fingerprint = snapshot ? JSON.stringify(snapshot) : "";
      if (snapshot && (waitMs <= 0 || fingerprint === previousSnapshot)) return snapshot;
      previousSnapshot = fingerprint;
      if (Date.now() >= deadline) break;
      await new Promise<void>((resolve) => window.setTimeout(resolve, 100));
    } while (Date.now() <= deadline);
    return { error: "JobHazel could not identify the displayed Indeed posting. Open the intended job in its own tab and try again." };
  }

  if (!isLinkedInJob) {
    for (const posting of Array.from(document.querySelectorAll('[itemscope][itemtype]'))) {
      if (!/(?:^|\s)https?:\/\/schema\.org\/JobPosting(?:\s|$)/i.test(posting.getAttribute("itemtype") ?? "")) continue;
      const property = (root: Element, name: string) => root.querySelector(`[itemprop~="${name}"]`);
      const value = (element: Element | null) => element?.getAttribute("content")?.trim() || text(element);
      const title = value(property(posting, "title"));
      const description = property(posting, "description");
      if (!description || !visible(description)) continue;
      const jobText = descriptionText(description);
      if (!title || jobText.length < 40) continue;
      const organization = property(posting, "hiringOrganization");
      const company = organization ? value(property(organization, "name")) || value(organization) : "";
      const place = property(posting, "jobLocation");
      const location = place ? ["addressLocality", "addressRegion", "addressCountry"]
        .map((name) => value(property(place, name))).filter(Boolean).join(", ") || value(property(place, "name")) || value(place) : "";
      return {
        sourceUrl: pageUrl.href, pageTitle: title,
        rawText: [`Job title: ${title}`, company && `Company: ${company}`, location && `Location: ${location}`,
          value(property(posting, "employmentType")), jobText].filter(Boolean).join("\n"),
      };
    }
    return {
      sourceUrl: pageUrl.href,
      pageTitle: document.title ?? "",
      rawText: window.getSelection()?.toString() ?? "",
    };
  }

  const expectedJobId = jobIdFromUrl(pageUrl.href);
  const deadline = Date.now() + Math.max(0, Math.min(waitMs, 3_000));
  let previousSnapshot = "";
  let failureDetail = "No supported job description was found on this page.";
  do {
    if (window.location.href !== pageUrl.href) {
      return { error: "The selected LinkedIn job changed during capture. Capture the current posting again." };
    }
    let snapshot: CapturedPageContext | null = null;
    failureDetail = "No supported job description was found on this page. Open a job from the results list first.";
    const descriptions = linkedInDescriptions();
    for (const description of descriptions) {
      if (!visible(description)) {
        failureDetail = "The job description is not rendered. Scroll the details panel to About the job and retry.";
        continue;
      }
      const sduiPanel = description.closest(sduiSelector);
      const descriptionJobId = description.id.match(/^JobDetails_AboutTheJob_(\d+)$/)?.[1] ?? null;
      if (expectedJobId && descriptionJobId && expectedJobId !== descriptionJobId) {
        failureDetail = "The address bar and displayed description identify different jobs. Reselect the intended job and retry.";
        continue;
      }
      const panel = sduiPanel ?? panelFor(description);
      if (!panel || panel.closest("[aria-busy='true']") || description.closest("[aria-busy='true']")) {
        failureDetail = "The job's detail panel is missing its header or is still marked as loading.";
        continue;
      }
      const sdui = sduiPanel ? sduiHeader(panel, description, expectedJobId ?? descriptionJobId) : null;
      if (sduiPanel && !sdui) {
        failureDetail = "The description loaded, but its matching job title and company header could not be read. Open the job title in its own tab and retry.";
        continue;
      }
      const titleElement = sdui?.titleElement ?? first(panel, titleSelectors);
      const title = text(titleElement).replace(/\s+/g, " ");
      const jobText = descriptionText(description);
      if (!title || jobText.length < 40) {
        failureDetail = "The job title or description is still incomplete.";
        continue;
      }

      const titleLink = titleElement?.closest("a[href]") ?? titleElement?.querySelector("a[href]");
      const panelJobId = jobIdFromUrl(titleLink?.getAttribute("href") ?? null) ??
        panel.getAttribute("data-job-id") ?? titleElement?.closest("[data-job-id]")?.getAttribute("data-job-id");
      // During a list selection change, the URL can update before the details.
      // Never pair the old panel with the newly selected posting's URL.
      if ((expectedJobId && panelJobId && expectedJobId !== panelJobId) ||
        (descriptionJobId && panelJobId && descriptionJobId !== panelJobId)) {
        failureDetail = "The job header, description, and address bar do not identify the same posting. Reselect the intended job and retry.";
        continue;
      }
      const jobId = descriptionJobId ?? panelJobId ?? expectedJobId;
      if (!jobId || !/^\d+$/.test(jobId)) {
        failureDetail = "The posting has no readable LinkedIn job ID. Open the job title in its own tab and retry.";
        continue;
      }

      const company = sdui?.company ?? text(first(panel, companySelectors)).replace(/\s+/g, " ");
      const location = sdui?.location ?? text(first(panel, locationSelectors)).split(/\s*[·•]\s*|\n/)[0]?.trim();
      const insights = sdui?.insights ?? Array.from(panel.querySelectorAll(
        ".job-details-jobs-unified-top-card__job-insight, .jobs-unified-top-card__job-insight",
      )).filter(visible).map(text).filter(Boolean);
      snapshot = {
        sourceUrl: `https://www.linkedin.com/jobs/view/${jobId}/`,
        pageTitle: title,
        rawText: [
          `Job title: ${title}`, company && `Company: ${company}`, location && `Location: ${location}`,
          ...insights, jobText,
        ].filter(Boolean).join("\n"),
      };
      break;
    }
    // Require two matching reads when waiting, so incomplete SPA updates settle.
    const fingerprint = snapshot ? JSON.stringify(snapshot) : "";
    if (snapshot && (waitMs <= 0 || fingerprint === previousSnapshot)) return snapshot;
    if (snapshot) failureDetail = "The job details kept changing during capture. Wait for the page to settle and retry.";
    previousSnapshot = fingerprint;
    if (Date.now() >= deadline) break;
    await new Promise<void>((resolve) => window.setTimeout(resolve, 100));
  } while (Date.now() <= deadline);
  const surface = pageUrl.pathname.startsWith("/jobs/view/") ? "on this job page" : "in the right-hand job panel";
  return { error: `JobHazel could not identify LinkedIn's selected job details ${surface}. ${failureDetail}` };
}
