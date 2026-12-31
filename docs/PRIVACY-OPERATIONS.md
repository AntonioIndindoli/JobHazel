# JobHazel operator checklist

Use with the [legal risk review](LEGAL-RISK-REVIEW.md) dated December 31, 2026. The items below are proposed operating steps. Checkboxes are open until you have evidence. Keep confirmations and requests outside the public repository. No filing, mail, subscription, registration, production change or live deletion has been made.

## Start with these four decisions

- [ ] Get the city’s written classification. Send the draft below to [Pittsburg Business License](https://www.pittsburgca.gov/services/finance/business-license-division/faqs-1510) at businesslicense@pittsburgca.gov. The [city office](https://www.pittsburgca.gov/services/community-development/building/business-license) lists 925-252-4955. Confirm the property is within city limits. Omit the home question if you operate elsewhere.
- [ ] Decide whether to continue offering each job-board integration. Record permission or restrict disputed activities. Code still permits URL fetching when text is absent and captures from supported sites. Ask counsel specifically about developing tools under LinkedIn’s terms, Indeed’s permissions and copying complete descriptions.
- [ ] Confirm the production resume bucket is private and monitored. If access is uncertain, verify before encouraging uploads. If public exposure is found, restrict access immediately and start an incident file.
- [ ] Verify you receive and can reply to mail at **support@mayuns.com**, including spam-folder handling. Decide on a public legal name for the operator. Have the privacy notice, user agreement, changes for existing users and actual publication date reviewed together.

### Draft inquiry to the city

**Subject** — Classification of a free personal software portfolio in Pittsburg

> Hello,
>
> I live in Pittsburg and maintain JobHazel, a personal software portfolio project. It is a free website where people with verified email addresses can organize their own job applications. I receive no revenue from it. There are no ads, employer accounts or job placement fees.
>
> Does maintaining this project count as an occupation or calling under Pittsburg Municipal Code §§ 5.04.020 and 5.04.050? If I maintain it from home, does it meet the commercial-enterprise definition in § 18.06.365 or require a home occupation permit under § 18.50.400? Please also advise whether a separate Chapter 5.12 permit or an exemption applies.
>
> Could you confirm in writing which applications, if any, I need now, and whether the answer changes if I later charge for features? Thank you.

## Verify before making the local notices effective

| System | What to confirm and save privately |
| --- | --- |
| Operator accounts | Enable MFA on the domain, mailbox, deployment, source-control, database, object storage and email-provider accounts. Limit collaborators, rotate departing access and prepare recovery codes. Keep personal records out of tickets and CI artifacts. |
| Vercel and API | Confirm deployed source revision, production origins, HTTPS, secure session cookies and private response caching. Check log drains, sampling and retention. Exclude request bodies, private query strings, passwords, tokens, signed links, captures and PDFs. Review preview deployments separately. |
| Neon and managed auth | Verify the production project, region, roles, vendor terms, backups, restore window and disposable branches. Use synthetic data outside production. Establish who removes abandoned signups, managed sessions and verification records. Local token cleanup alone does not establish a provider retention period. |
| Cloudflare R2 | Verify the bucket actually used by production. Save proof that public development access and public custom domains are disabled. Check the access policy, scoped keys, CORS origins and signed URL expiry. Using only authorized synthetic records, confirm an owner can download, a second test account cannot, and deletion and cleanup work. CORS alone does not make a file private. |
| Resend and account email | Identify all verification and reminder providers. Confirm opt-in, actual scheduler frequency, cohort limits, delivery, signed callbacks, deletion, provider-side cancellation and unsubscribe in both worker modes where used. Check open and click tracking, content retention, suppression and subject lines. Keep reminders separate from promotion. |
| Map and Chrome | Confirm production tile and geocoder hosts match the notice. Check rate limits for the entire app and provider switching. Test first-use toolbar capture before sign-in, queued capture after account switching, closing a review and local profile removal. Verify which embedded frames can receive fields. |
| Contracts | Keep the applicable provider terms, data-processing and security terms, locations and subprocessors, independent uses, deletion and incident-notice commitments. Record the plan and dates checked. An infrastructure brand name is insufficient evidence of a configuration. |

Use the project’s [release verification](../backend/RELEASE.md), [notification procedures](../backend/NOTIFICATIONS.md), [browser testing guide](../frontend/e2e/README.md) and [extension checks](../extension/RELEASE.md) with authorized synthetic accounts. A stage or local pass cannot establish private production settings. See also the [FTC security guide](https://www.ftc.gov/business-guidance/resources/protecting-personal-information-guide-business).

### Minimum release evidence

1. Confirm your actual providers and email. Set the notices’ effective date to publication. Keep a dated, immutable copy of the notices and screenshots. The current drafts use December 31, 2026. Decide how to handle minors. The proposed 13+ rule and parent language are conditions of use only.
2. Plan versioned acceptance by verified account. Store the document version, account ID, server time and acceptance method. Avoid adding raw IPs, fingerprints or passwords to prove agreement. The current signup checkbox is client-side. Tell existing users what changed and request fresh agreement when appropriate. Do not infer past acceptance.
3. Test with a disposable database, including failed conversions, account boundaries, draft clearing and deletion of an account with files and a pending reminder. Use the revised API before exposing the draft-clear button. Confirm the new routes and software notices work both directly and after refresh on the actual host.
4. Once deployed, verify the footer, signup, Account and extension links, anonymous access to both notices, support delivery, keyboard navigation and selected-only map requests. In particular, test that closing, switching tabs or signing out does not send another person’s draft. Check public pages and dark mode with a screen reader and check signed-in workflows. Announce material changes as promised.
5. Before publishing an extension, review permissions, allowed sites and [Chrome’s policies](https://developer.chrome.com/docs/webstore/program-policies/policies), store disclosures and any consent required before first capture. Review real job-board samples in public test fixtures. Rebuild with the assigned ID and a new version for distribution.

## Data lifecycle and deletion

The following are repository behaviors and proposed controls. Confirm real schedules and document exceptions for legal holds. Do not publish a fixed deletion deadline until it can be met.

| Records | Current or local behavior | Decision still needed |
| --- | --- | --- |
| Credentials and abandoned accounts | Neon receives signup before local profiles are created. The [local cleanup](../backend/src/services/auth-maintenance.services.js) handles expired application token and rate-limit rows. | Establish provider-side signup expiry, account recovery and a removal route for someone who cannot sign in. |
| Applications, contacts, notes, interviews and tasks | Account deletion uses cascades. Deleting one record can leave separate companies, contacts, notes, tasks or history. | Decide on inactivity handling, advance notice and export opportunities. Search related records for targeted requests. |
| Imports | An authenticated draft can store raw text and parsed fields before saving. With these changes, conversion clears duplicate fields. Account → Clear import drafts removes unsaved drafts and old draft contents, preserving minimal conversion receipts and saved application history. | Set and implement a short expiry for abandoned drafts if needed. Review older copies and activity metadata separately. No retrospective cleanup has run. |
| PDFs | Archiving retains files. Only unlinked versions can be individually removed. [Configuration defaults](../backend/src/config/env.js) are five-minute signed links and 24-hour eligibility for stale pending or failed uploads. The worker runs in batches. | Monitor successful cleanup, outstanding links, partial failures and orphan objects. Verify recovery from an interrupted delete. Do not assume eligibility equals removal. |
| Reminders | Deletion clears notification payloads and requests cancellation. [Scheduled mode](../backend/src/services/notification-operations.services.js) targets resolved detached records and provider-event receipts older than 30 days. Other records can persist. | Confirm real cron execution. Reconcile pending deliveries and the provider’s retention policy. A sent message cannot be recalled. |
| Browser and extension | UI state can remain on a device. Selected map lookups use tab storage with a 24-hour reuse check. Extension captures become stale at 30 minutes. Saved autofill survives logout. | Clear extension details on each device before deleting the account. Remove extension storage if already locked out. Review pending captures before account switching. |
| Backups, support and logs | Duration varies. A successful account deletion cannot erase a user’s downloaded files, mailbox or every provider log. | Set minimization and deletion schedules, restrict access and reapply deletions after restores. Retain only the evidence needed for a dispute, legal hold or required record. |

## Incoming requests

- [ ] Check support regularly. Log receipt time, jurisdiction if known, request type, legal deadline, verification status, actions, exceptions, response date and any appeal. Do not request a password, OTP, personal ID, signed URL or resume by email. Set an internal prompt acknowledgment goal and calculate any actual statutory deadline separately.
- [ ] Prefer the signed-in Account controls. Verify other claims in proportion to risk, including agent authority. Never disclose another person’s identity, job search, notes or employer relationship to someone who appears in Contacts. An email match alone is not authority to return a full account.
- [ ] For access, review the export, optional PDF downloads, preferences, support thread, managed authentication and applicable provider records. For correction, remember that the UI cannot change the sign-in email. For deletion, verify storage removal, account and identity status, pending sends, independent records and backup exceptions. Explain outstanding items and any applicable review process.
- [ ] Escalate child reports, accidental disclosure, takedowns and legal process immediately. Restrict unneeded processing while investigating. Preserve relevant evidence securely and seek advice before releasing content, applying a hold or responding to a demand.

**Suggested acknowledgment**

> Thanks for contacting JobHazel. We received your request and will review what information is involved. Please do not send passwords, verification codes, ID documents or private resumes. If we need to confirm your identity or clarify the request, we’ll explain the next step. You do not need to create an account to raise a concern.

## If something goes wrong

1. Record discovery time in UTC. Contain exposure, limit credentials and preserve relevant evidence. Keep logs private. Alert vendors, counsel and any insurer promptly under the applicable contracts. Do not delay containment to complete a report.
2. Identify affected people and jurisdictions, dates, systems, categories of data, encryption and keys, what was actually acquired or reasonably believed acquired, and whether you own or maintain the data. Include other people’s contacts and records in files. Avoid unsupported statements that nobody was affected.
3. Build a clock for every applicable regime. Review [California § 1798.82](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=CIV&sectionNum=1798.82.) immediately. See the [review](LEGAL-RISK-REVIEW.md) for the 30-day resident rule, owner notice and 15-day state filing trigger. A covered EU incident can have a [72-hour clock](https://eur-lex.europa.eu/eli/reg/2016/679/oj/eng). Other deadlines may be shorter. Affected-party notices need jurisdiction-specific content.
4. Reconcile affected records, verify fixes, document notice or non-notice reasons and delivery, and revisit controls. Use the [FTC response guide](https://www.ftc.gov/business-guidance/resources/data-breach-response-guide-business).

**Reopen the review** before enabling paid features or ads, adding an email or calendar integration, sending marketing, processing health or identity data, ranking applicants, sharing with employers, launching in a new market, adding a vendor or receiving a platform objection. Record the review date and responsible person each time.
