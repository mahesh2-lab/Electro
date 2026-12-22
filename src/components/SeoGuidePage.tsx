import Link from "next/link";
import Image from "next/image";
import { interactiveTutorialGuides, seoGuides, tutorialGuides, tutorialHub, type SeoGuide } from "../content/seoGuides";
import { breadcrumbData, guideIllustration, guideStructuredData, serializeStructuredData, SEO_REVIEW_DATE } from "../lib/seo";
import styles from "./SeoGuidePage.module.css";

export function SeoGuidePage({ guide }: { guide: SeoGuide }) {
  const tutorial = tutorialGuides.includes(guide);
  const interactive = interactiveTutorialGuides.includes(guide);
  const illustration = guideIllustration(guide.path);
  const breadcrumbs = [
    { name: "Home", path: "/" },
    ...(tutorial ? [{ name: tutorialHub.heading, path: tutorialHub.path }] : []),
    { name: guide.heading, path: guide.path },
  ];
  const related = guide === tutorialHub ? tutorialGuides : guide.relatedPaths
    ? seoGuides.filter((item) => guide.relatedPaths?.includes(item.path))
    : seoGuides.filter((item) => item !== guide && (item === tutorialHub || interactiveTutorialGuides.includes(item) || item.path === "/circuit-design-software"));
  return (
    <div className={styles.page}>
      <a className={styles.skipLink} href="#main-content">Skip to content</a>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeStructuredData(breadcrumbData(breadcrumbs)) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeStructuredData(guideStructuredData(guide)) }} />
      <header className={styles.header}>
        <Link href="/" className={styles.brand}>Cirkit</Link>
        <nav aria-label="Main navigation">
          <Link href="/arduino-simulator">Arduino</Link>
          <Link href="/breadboard-simulator">Breadboard</Link>
          <Link href="/electronics-tutorials">Tutorials</Link>
          <Link href="/login">Sign in</Link>
        </nav>
      </header>
      <main className={styles.main} id="main-content">
        <nav aria-label="Breadcrumb" className={styles.breadcrumbs}>
          {breadcrumbs.map((item, index) => index === breadcrumbs.length - 1
            ? <span key={item.path} aria-current="page">{item.name}</span>
            : <Link key={item.path} href={item.path}>{item.name}</Link>)}
        </nav>
        <article>
          <h1>{guide.heading}</h1>
          <p className={styles.intro}>{guide.description}</p>
          {tutorial && <p className={styles.review}>Updated <time dateTime={SEO_REVIEW_DATE}>21 December 2026</time></p>}
          {guide.sections.map((section) => (
            <section key={section.heading}>
              <h2>{section.heading}</h2>
              {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              {section.links?.map((link) => <p key={link.path}><Link href={link.path}>{link.label}</Link></p>)}
            </section>
          ))}
          {illustration && (
            <figure className={styles.illustration}>
              <Image {...illustration.image} alt={illustration.alt} priority sizes="(max-width: 940px) 90vw, 780px" />
              <figcaption>{illustration.alt}</figcaption>
            </figure>
          )}
          {guide.references && (
            <section aria-labelledby="guide-references">
              <h2 id="guide-references">References and further reading</h2>
              {guide.references.map((reference) => (
                <p key={reference.url}><a href={reference.url}>{reference.title}</a></p>
              ))}
            </section>
          )}
          <div className={styles.action}>
            <Link className={styles.button} prefetch={interactive ? false : undefined} href={interactive ? guide.path.replace("/electronics-tutorials/", "/learn/") : "/signup"}>
              {interactive ? "Open interactive lesson" : "Create an account"}
            </Link>
            <span>{interactive ? "Sign-in required to practice in the workspace." : "Create and save your circuits in the workspace."}</span>
          </div>
        </article>
        <section className={styles.related} aria-labelledby="related-heading">
          <h2 id="related-heading">{guide === tutorialHub ? "Choose a tutorial" : "Continue exploring"}</h2>
          <div className={styles.cards}>
            {related.map((item) => <Link key={item.path} href={item.path}><strong>{item.heading}</strong><span>{item.description}</span></Link>)}
          </div>
        </section>
      </main>
      <footer className={styles.footer}><Link href="/">Cirkit</Link><Link href="/about">About</Link><Link href="/privacy">Privacy</Link><Link href="/contact">Contact</Link></footer>
    </div>
  );
}
