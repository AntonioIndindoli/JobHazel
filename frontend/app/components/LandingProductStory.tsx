"use client";

import Image from "next/image";
import { AppIcon } from "./AppIcon";
import { LandingImportDemo } from "./LandingImportDemo";
import { LandingScreenshot } from "./LandingScreenshot";

const chapters = [
    { label: "Save", href: "#job-import" },
    { label: "Organize", href: "#pipeline" },
    { label: "Follow through", href: "#follow-through" },
    { label: "Learn", href: "#insights" },
];

export function LandingProductStory({ onGetStarted }: { onGetStarted: () => void }) {
    return (
        <div className="landing-story">
            <section className="story-features" id="features" aria-labelledby="story-title">
                <header className="story-introduction">
                    <div className="story-introduction-copy">
                        <h2 id="story-title">Bring your whole job search together.</h2>
                    </div>
                    <nav className="story-path" aria-label="Your job search with JobHazel">
                        <ol>
                            {chapters.map((chapter, index) => (
                                <li key={chapter.href}>
                                    <a href={chapter.href}>{chapter.label}</a>
                                    {index < chapters.length - 1 && <AppIcon name="arrow-right" size={16} />}
                                </li>
                            ))}
                        </ol>
                    </nav>
                </header>

                <div className="story-chapters">
                    <article className="story-chapter story-save" id="job-import" aria-labelledby="story-save-title">
                        <div className="story-feature-copy" data-reveal>
                            <span className="story-eyebrow">Save</span>
                            <h3 id="story-save-title">Easy job imports.</h3>
                            <p>Paste a supported public job link or posting text you have permission to use. Review the details before you save.</p>
                            <aside className="story-extension-card" aria-labelledby="story-extension-title">
                                <div>
                                    <h4 id="story-extension-title">Chrome extension preview</h4>
                                    <p>Capturing a posting from a tab and filling supported contact fields require the separate Chrome extension. You review and submit each application yourself.</p>
                                    <span className="story-extension-status">Not yet listed in the Chrome Web Store</span>
                                </div>
                            </aside>
                        </div>
                        <div className="story-visual story-import-visual" data-reveal>
                            <LandingImportDemo />
                        </div>
                    </article>

                    <article className="story-chapter story-organize story-workspace" id="pipeline" aria-labelledby="story-organize-title">
                        <div className="story-feature-copy" data-reveal>
                            <span className="story-eyebrow">Organize</span>
                            <h3 id="story-organize-title">Every application, organized.</h3>
                            <p id="resumes">Find the status, resume you sent, notes, and next task together in each application.</p>
                        </div>
                        <div className="story-visual" data-reveal>
                            <LandingScreenshot name="applications" fullPage alt="Applications workspace with the job list alongside the selected Northstar role, its resume, tasks, and interviews" caption="Applications" />
                        </div>
                    </article>

                    <article className="story-chapter story-follow story-workspace" id="follow-through" aria-labelledby="story-follow-title">
                        <div className="story-feature-copy" data-reveal>
                            <span className="story-eyebrow">Follow through</span>
                            <h3 id="story-follow-title">Walk into every interview prepared.</h3>
                            <p>Keep interview times, meeting links, prep notes, and follow-up tasks connected to the role.</p>
                        </div>
                        <div className="story-visual" data-reveal>
                            <LandingScreenshot name="interviews" fullPage alt="Interviews workspace with the interview list alongside the selected Northstar interview, meeting details, and preparation notes" caption="Interviews" />
                        </div>
                    </article>

                    <article className="story-chapter story-learn" id="insights" aria-labelledby="story-learn-title">
                        <div className="story-feature-copy" data-reveal>
                            <span className="story-eyebrow">Learn</span>
                            <h3 id="story-learn-title">See which job sources get responses.</h3>
                            <p>Compare response rates by job source. The charts here use fictional applications to show how the comparison works.</p>
                        </div>
                        <div className="story-visual story-insights-visual" data-reveal>
                            <LandingScreenshot name="analytics" alt="Example comparison of 72 submitted applications: Indeed has eight responses from 30 submissions, LinkedIn five from 24, and company websites three from 18" caption="72 submitted applications · Example data" />
                        </div>
                    </article>
                    <article className="story-chapter story-learn story-workspace" id="resume-insights" aria-labelledby="story-resume-title">
                        <div className="story-feature-copy" data-reveal>
                            <span className="story-eyebrow">Learn · Resume analytics</span>
                            <h3 id="story-resume-title">See how your resumes perform.</h3>
                            <p>Compare responses, interviews, and offers for each resume version, with application counts alongside every result.</p>
                        </div>
                        <div className="story-visual" data-reveal>
                            <LandingScreenshot name="resumeAnalytics" fullPage alt="Example resume performance for 72 submitted applications: Product design has 30 submissions and a 30% response rate, UX design has 24 and 21%, and General design has 18 and 11%, with interview and offer outcomes shown for each version" caption="Resume performance · Example data" />
                        </div>
                    </article>
                </div>
            </section>

            <section className="story-cta story-container" aria-labelledby="story-cta-title">
                <div className="story-cta-copy"><h2 id="story-cta-title">Get started today.</h2></div>
                <div className="story-cta-action">
                    <button type="button" className="landing-button landing-button-light" onClick={onGetStarted}>Start for free <AppIcon name="arrow-right" size={18} /></button>
                    <p>No credit card required.</p>
                </div>
            </section>

            <footer className="story-footer story-container">
                <a className="landing-brand" href="#top"><Image src="/JobHazelIcon.png" alt="" width={32} height={32} /><span>JobHazel</span></a>
                <nav aria-label="Legal">
                    <a href="/privacy">Privacy Policy</a>
                    <a href="/terms">Terms of Use</a>
                </nav>
                <span className="story-copyright">© {new Date().getFullYear()} JobHazel</span>
            </footer>
        </div>
    );
}
