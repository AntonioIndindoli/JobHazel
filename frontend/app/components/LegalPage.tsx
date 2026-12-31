import Link from "next/link";
import type { ReactNode } from "react";
import styles from "./LegalPage.module.css";

export function SupportAddress() {
    return <a href="mailto:support@mayuns.com">support@mayuns.com</a>;
}

export function LegalPage({ title, children }: { title: string; children: ReactNode }) {
    return <main className={styles.page}>
        <nav aria-label="JobHazel">
            <Link href="/">JobHazel</Link>
            <Link href="/privacy">Privacy Policy</Link>
            <Link href="/terms">Terms of Use</Link>
        </nav>
        <article>
            <h1>{title}</h1>
            <p className={styles.date}>Effective December 31, 2026</p>
            {children}
        </article>
        <footer><Link href="/">Return to JobHazel</Link><SupportAddress /></footer>
    </main>;
}
