import Link from "next/link";
import type { Metadata } from "next";
import { BRAND_NAME } from "../lib/brand";
import { LEGAL_EMAIL, LEGAL_VERSION, legalLinks, type LegalPath } from "../lib/legal";
import { legalDocuments } from "../content/legal";
import { siteUrl } from "../lib/seo";
import styles from "./LegalPage.module.css";

export function legalMetadata(path: LegalPath): Metadata {
  return {
    title: `${legalLinks.find((link) => link.href === path)?.label} - ${BRAND_NAME}`,
    description: legalDocuments[path].summary,
    alternates: { canonical: siteUrl(path) },
    robots: { index: false, follow: true }, // Remove after policy review.
  };
}

export function LegalPage({ path }: { path: LegalPath }) {
  const document = legalDocuments[path];
  const current = legalLinks.find((link) => link.href === path);
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Link href="/" className={styles.brand}>{BRAND_NAME}</Link>
        <Link href="/signup">Create account</Link>
      </header>
      <main className={styles.layout}>
        <nav className={styles.navigation} aria-label="Legal and support">
          {legalLinks.map((link) => (
            <Link key={link.href} href={link.href} aria-current={path === link.href ? "page" : undefined}>
              {link.label}
            </Link>
          ))}
        </nav>
        <article className={styles.article}>
          <p className={styles.version}>Draft · {LEGAL_VERSION}</p>
          <h1>{current?.label}</h1>
          <p className={styles.summary}>{document.summary}</p>
          <p className={styles.notice}>Pre-launch draft pending legal review. Not yet a finalized policy.</p>
          {document.sections.map((section) => (
            <section key={section.heading}>
              <h2>{section.heading}</h2>
              {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            </section>
          ))}
          {path === "/contact" && <a className={styles.email} href={`mailto:${LEGAL_EMAIL}`}>{LEGAL_EMAIL}</a>}
          {path === "/privacy" && <Link href="/cookies">Read the Cookie Policy</Link>}
          {path === "/terms" && <p><Link href="/acceptable-use">Acceptable Use</Link> · <Link href="/disclaimer">Simulation Disclaimer</Link></p>}
        </article>
      </main>
    </div>
  );
}
