import Link from "next/link";
import { LegalPage, SupportAddress } from "../components/LegalPage";

export const metadata = { title: "Terms of Use | JobHazel" };

export default function TermsPage() {
    return <LegalPage title="Terms of Use">
        <p>These terms are between you and the individual who operates JobHazel as a personal project in California, USA. They cover the JobHazel website, API and companion Chrome extension. Contact the operator at <SupportAddress /> about these terms, accessibility, support or abuse.</p>

        <h2>Your account</h2>
        <p>JobHazel is free for personal job tracking. Use an email address you control, verify it and protect your login credentials. Report unauthorized access promptly. You must be at least 13 and old enough to use this service under local law. If you are below the age at which you can enter a contract, have a parent or guardian review and agree to these terms with you before signing up.</p>
        <p>The <Link href="/privacy">Privacy Policy</Link> explains how JobHazel uses your data. Optional reminders and map lookups have separate controls.</p>

        <h2>Using other websites</h2>
        <p>You are responsible for checking the terms and permissions of each site before using imports, capture or autofill. Use these features only when the site and relevant rights holders allow the activity. Access to a page or installation of the extension does not grant that permission.</p>
        <p>Some sites, including LinkedIn and Indeed, restrict automated access or copying. Do not use JobHazel to violate those restrictions, bypass sign-in or technical controls, collect profiles, copy confidential material or continue after access is revoked. You can manually record your own job-search facts. JobHazel is independent of job boards and employers.</p>
        <p>Importing a URL without text can cause JobHazel’s server to request that page. Capture can send page content to your account. Autofill can expose your contact details to a page and its embedded forms before submission. Check the destination and all answers before using these features. You decide whether to submit an application.</p>

        <h2>Your records and other people’s rights</h2>
        <p>You keep your rights in your own content. Give JobHazel and its service providers permission to store, copy, transmit, parse and display your content only as needed to operate and protect the features you use, handle requests and meet legal obligations. This limited permission lasts for those purposes, including backup and deletion processing. Other people keep their rights in their material.</p>
        <p>Only upload files and enter information you are allowed to use. Keep contacts limited to relevant professional details. Do not store medical information, government ID numbers, bank details, another person’s private records, or credentials or secret links from other services.</p>
        <p>Do not use the service to harass, discriminate, impersonate someone, send spam, infringe rights, break the law, access other accounts, overload systems or distribute harmful files. We may restrict access or remove material to address abuse, security threats, legal requirements or violations of these terms.</p>

        <h2>Check important details</h2>
        <p>JobHazel organizes your records. It does not place candidates, screen applicants, make hiring decisions or guarantee job results. Imported roles, salaries, dates, map locations, statistics and form entries may be incomplete or wrong. Check the original posting and the employer’s instructions.</p>
        <p>Service availability can change. Reminders can be delayed, missed or sent after a change. Keep your own calendar, original resumes and copies of important records. The service is provided as available, without guarantees of continuous operation, accuracy or data recovery. Nothing in these terms limits any right, warranty or remedy that the law does not allow us to exclude.</p>

        <h2>Leaving, reporting problems and changes</h2>
        <p>Export your records and download resume files before closing your account. Clear saved extension details on each device. You can delete your account from Account or ask for help at <SupportAddress />.</p>
        <p>For a copyright, privacy or safety concern, tell us what material is involved, how to locate it, the basis of your concern and how we can reach you. Do not send a password or a copy of a private resume. We may remove infringing material and terminate accounts of repeat infringers in appropriate circumstances.</p>
        <p>We will post updated terms and their effective date here, give notice of material changes on JobHazel and seek agreement when required. Changes apply going forward.</p>
        <p><a href="/third-party-notices.txt">Third-party software notices</a></p>
    </LegalPage>;
}
