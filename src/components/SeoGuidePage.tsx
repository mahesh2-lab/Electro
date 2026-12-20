import Link from "next/link";
import { seoGuides, tutorialGuides, tutorialHub, type SeoGuide } from "../content/seoGuides";
import { breadcrumbData, serializeStructuredData } from "../lib/seo";
import styles from "./SeoGuidePage.module.css";

export function SeoGuidePage({ guide }: { guide: SeoGuide }) {
  const tutorial = tutorialGuides.includes(guide);
  const breadcrumbs = [
    { name: "Home", path: "/" },
    ...(tutorial ? [{ name: tutorialHub.heading, path: tutorialHub.path }] : []),
    { name: guide.heading, path: guide.path },
  ];
  const related = (guide === tutorialHub ? tutorialGuides : seoGuides.filter((item) => item !== guide));
  return (
    <div className={styles.page}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeStructuredData(breadcrumbData(breadcrumbs)) }} />
      <header className={styles.header}>
        <Link href="/" className={styles.brand}>Cirkit</Link>
        <nav aria-label="Main navigation">
          <Link href="/arduino-simulator">Arduino</Link>
          <Link href="/breadboard-simulator">Breadboard</Link>
          <Link href="/electronics-tutorials">Tutorials</Link>
          <Link href="/login">Sign in</Link>
        </nav>
      </header>
      <main className={styles.main}>
        <nav aria-label="Breadcrumb" className={styles.breadcrumbs}>
          {breadcrumbs.map((item, index) => index === breadcrumbs.length - 1
            ? <span key={item.path} aria-current="page">{item.name}</span>
            : <Link key={item.path} href={item.path}>{item.name}</Link>)}
        </nav>
        <article>
          <h1>{guide.heading}</h1>
          <p className={styles.intro}>{guide.description}</p>
          {guide.sections.map((section) => (
            <section key={section.heading}>
              <h2>{section.heading}</h2>
              {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            </section>
          ))}
          <div className={styles.action}>
            <Link className={styles.button} href={tutorial ? guide.path.replace("/electronics-tutorials/", "/learn/") : "/signup"}>
              {tutorial ? "Open interactive lesson" : "Create an account"}
            </Link>
            <span>{tutorial ? "Sign-in required to practice in the workspace." : "Create and save your circuits in the workspace."}</span>
          </div>
        </article>
        <section className={styles.related} aria-labelledby="related-heading">
          <h2 id="related-heading">{guide === tutorialHub ? "Choose a tutorial" : "Continue exploring"}</h2>
          <div className={styles.cards}>
            {related.map((item) => <Link key={item.path} href={item.path}><strong>{item.heading}</strong><span>{item.description}</span></Link>)}
          </div>
        </section>
      </main>
      <footer className={styles.footer}><Link href="/">Cirkit</Link><Link href="/privacy">Privacy</Link><Link href="/contact">Contact</Link></footer>
    </div>
  );
}
