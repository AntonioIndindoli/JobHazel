import Link from "next/link";
import { LegalPage, SupportAddress } from "../components/LegalPage";

export const metadata = { title: "Privacy Policy | JobHazel" };

export default function PrivacyPage() {
    return <LegalPage title="Privacy Policy">
        <p>JobHazel is a free personal project run by an individual in California, USA. This policy covers jobhazel.com, its API and the companion Chrome extension. You can reach the operator at <SupportAddress />, even without an account.</p>
        <p>Your workspace is for your own job search. JobHazel has no employer portal, sells no personal information and runs no ads. We do not share information for cross-site behavioral advertising. If you use autofill, the destination site can read the information you put on its page.</p>

        <h2>What we collect and why</h2>
        <ul>
            <li><strong>Account and security.</strong> We process your email, name or a name derived from your email, password, verification and recovery codes, account identifiers, and session information to create and protect your account. Our authentication provider manages password hashes and sessions.</li>
            <li><strong>Job search.</strong> We store what you enter or import, including posting URLs, page titles, captured text, draft and application details, employer names, compensation, locations, notes, interviews, meeting links, tasks, resume PDFs, file names, checksums and version history. We use these records to organize your search, parse postings, detect duplicates and calculate your personal statistics.</li>
            <li><strong>Other people.</strong> Users may add professional contacts, including names, roles, company affiliations, email addresses, phone numbers, profile links and notes. Only add details you have permission to keep. We do not use your contacts to send recruiting messages.</li>
            <li><strong>Reminders.</strong> If you enable reminders, we process scheduling preferences, time zone, task and interview details, message content and delivery events. Company names, roles and task titles may appear in email previews.</li>
            <li><strong>Visits and support.</strong> Hosting, authentication and security systems can process IP addresses, browser information, request URLs, timestamps, errors and rate-limit identifiers. If you email us, we receive your address and the information you send to handle your request.</li>
        </ul>
        <p>Leave out government ID numbers, bank details, medical records, information about accommodations, passwords for other services and private access links. The service does not need them.</p>

        <h2>Who processes information</h2>
        <p>JobHazel uses Vercel for hosting and API requests, Neon for database storage and authentication, Cloudflare R2 for resume files, and email services including Resend for reminders. Support correspondence goes through the operator’s email provider. The operator and service providers may process information for support, security and service operation in the United States and other countries where these services operate.</p>
        <p>When you import a link without posting text, the server can request the URL, including its query parameters, and related job data from the posting site. If you supply posting text, the parser uses that text instead. Use public links only. Third-party sites you visit follow their own policies.</p>
        <p>The optional map loads only after you select places and request it. OpenStreetMap services can receive the chosen location names for lookup, your IP address, browser information and the map areas viewed. See the <a href="https://osmfoundation.org/wiki/Privacy_Policy" rel="noreferrer">OpenStreetMap Foundation privacy policy</a>. Only select public place names.</p>
        <p>We may disclose information as required by valid legal process or as legally permitted to address fraud, abuse or threats to safety.</p>

        <h2>Cookies and browser storage</h2>
        <p>A session cookie keeps you signed in. Browser storage remembers settings such as your theme, goals, selected records and panel sizes. Tab storage can hold an extension handoff and temporary map results. Clear site data on shared devices. Blocking the session cookie prevents sign-in.</p>
        <p>JobHazel does not use advertising pixels or track your activity across unrelated sites for advertising. The service does not change its behavior for a browser’s Do Not Track signal. There is no sale or ad sharing to opt out of. External services receiving requests, such as a map provider, may also receive requests from you on other sites.</p>

        <h2>Chrome extension</h2>
        <p>Chrome can grant the extension broad site access. When you invoke capture through the toolbar or panel, it reads the current page URL, title and selected text or supported job details. While signed in, it sends the capture to JobHazel for parsing and draft storage before you save an application. The extension can retry pending captures for the same account. For a job captured while signed out, it asks before sending it after sign-in. Local captures are eligible for cleanup after 30 minutes. Closing a review or discarding a local capture does not delete a server draft.</p>
        <p>The extension keeps its login session and account-specific autofill profile in local Chrome storage. Autofill can use your name, email, phone, address and profile links. When you choose autofill, the extension checks form fields and fills supported blanks, including in accessible embedded forms. A page and its scripts can read filled values before you submit. The autofill profile itself is not synced to your JobHazel account.</p>
        <p>Signing out leaves the saved profile in that browser. Choose <strong>Clear saved autofill details</strong> on each device before deleting your account, or remove the extension and its data.</p>

        <h2>Retention and your controls</h2>
        <ul>
            <li>Edit or delete individual records in your workspace. Related notes, history, tasks, contacts and earlier drafts may be separate records. In Account, use <strong>Clear import drafts</strong> to remove draft content without deleting saved applications. New conversions clear the duplicate posting fields while keeping a receipt to prevent repeat saves.</li>
            <li>Records generally remain while your account exists unless removed. Archiving a resume keeps its PDF. Unlink it from applications before permanent deletion. In Account, download JSON workspace records or a CSV of applications. Download PDFs individually from Resumes.</li>
            <li>Manage reminders in Settings or use the unsubscribe link in an email. A message already in progress may still arrive. Account verification, recovery and security emails are separate.</li>
            <li>Delete your account in Account with your password. The service attempts to remove resume objects, then deletes the account, linked identity and workspace records and requests reminder cancellation. If file cleanup fails, retry or contact support. Downloads, received emails and data on your own devices are separate.</li>
        </ul>
        <p>Security and delivery logs, cancellation records, support messages and backups can persist beyond account deletion. Their duration depends on provider settings, operational needs and legal preservation duties. Contact us for help with an unfinished signup or an account you cannot access.</p>

        <h2>Requests and questions</h2>
        <p>Email <SupportAddress /> to request access, correction, a copy, deletion, restriction, an objection or an appeal. You can also contact us about your details in someone else’s contacts. Describe your request without attaching sensitive documents. We may need to verify identity or authority and protect other people’s information. Rights and exceptions depend on where you live. You may contact your local privacy regulator.</p>
        <p>JobHazel is for job seekers and is not directed to children under 13. If you believe a child under 13 has provided personal information, please contact us so we can investigate and remove it as appropriate.</p>

        <h2>Policy changes</h2>
        <p>We will update the effective date here and post a notice on JobHazel for material changes. Where required, we will seek permission before a new use of your information. See also the <Link href="/terms">Terms of Use</Link>.</p>
    </LegalPage>;
}
