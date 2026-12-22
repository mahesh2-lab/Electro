"use client";

import Image from "next/image";
import Link from "next/link";
import { BRAND_NAME } from "../../lib/brand";
import { legalLinks } from "../../lib/legal";
import styles from "../../app/landing.module.css";

interface FirstLightFinaleProps {
  isLoggedIn: boolean;
  deviceCount: number;
  finaleRef: React.RefObject<HTMLElement | null>;
  daylightRef: React.RefObject<HTMLDivElement | null>;
  lastWireRef: React.RefObject<SVGPathElement | null>;
  lastSparkRef: React.RefObject<SVGCircleElement | null>;
  firstLightLit: boolean;
}

export function FirstLightFinale({
  isLoggedIn,
  deviceCount,
  finaleRef,
  daylightRef,
  lastWireRef,
  lastSparkRef,
  firstLightLit,
}: FirstLightFinaleProps) {
  return (
    <footer
      ref={finaleRef}
      id="first-light"
      className={`${styles.finale} ${firstLightLit ? styles.finaleLit : ""}`}
    >
      <div
        ref={daylightRef}
        className={styles.finaleDaylightWash}
        aria-hidden="true"
      />

      <div className={styles.container}>
        <div className={styles.finaleWireBridge} aria-hidden="true">
          <svg viewBox="0 0 640 64" className={styles.finaleWireSvg}>
            <path
              d="M 20 32 C 140 8, 240 56, 340 32 C 440 8, 520 48, 620 32"
              fill="none"
              stroke={firstLightLit ? "rgba(11, 46, 34, 0.2)" : "rgba(236, 253, 245, 0.2)"}
              strokeWidth="4.5"
              strokeDasharray="8 10"
              strokeLinecap="round"
            />
            <path
              ref={lastWireRef}
              d="M 20 32 C 140 8, 240 56, 340 32 C 440 8, 520 48, 620 32"
              fill="none"
              stroke="#16a34a"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <circle
              ref={lastSparkRef}
              cx="20"
              cy="32"
              r="7"
              fill="#facc15"
              stroke="#0b2e22"
              strokeWidth="2"
              opacity={firstLightLit ? 1 : 0.9}
            />
          </svg>
        </div>

        <div className={styles.finaleHero}>
          <div className={styles.finaleMascotStage}>
            <div
              className={`${styles.finaleSunHalo} ${firstLightLit ? styles.finaleSunHaloOn : ""}`}
              aria-hidden="true"
            />
            <Image
              src="/landing/sketch/mascot-celebrate.webp"
              alt="Blink the LED mascot lit up and celebrating"
              width={200}
              height={200}
              loading="lazy"
              className={`${styles.footerMascotImg} ${
                firstLightLit ? styles.footerMascotCheer : ""
              }`}
            />
          </div>

          <div className={styles.finaleCtaBlock}>
            <div
              className={`${styles.finaleLedBadge} ${
                firstLightLit ? styles.finaleLedBadgeOn : ""
              }`}
            >
              <span
                className={`${styles.footerLedBulb} ${
                  firstLightLit ? styles.footerLedBulbOn : ""
                }`}
                aria-hidden="true"
              />
              <span className={styles.finaleLedText}>
                {firstLightLit
                  ? "First light — Blink is shining"
                  : "Closing the final wire gap"}
              </span>
            </div>

            <h2 className={styles.finaleHeading}>
              {firstLightLit
                ? "You brought Blink to life. Now build your own."
                : "One last connection to daylight"}
            </h2>

            <div className={styles.footerCtaActions}>
              <Link
                href={isLoggedIn ? "/dashboard" : "/signup"}
                className={`${styles.btn} ${firstLightLit ? styles.btnPrimary : styles.btnMint}`}
              >
                {isLoggedIn ? "Open Workspace" : "Create Free Account"}
              </Link>
              {!isLoggedIn && (
                <Link
                  href="/login"
                  className={`${styles.btn} ${
                    firstLightLit ? styles.btnSecondary : styles.btnFooterGhost
                  }`}
                >
                  Sign In
                </Link>
              )}
            </div>
          </div>
        </div>

        <div className={styles.finaleLinksGrid}>
          <nav className={styles.footerNav} aria-label="Footer navigation">
            <a href="#views" className={styles.finaleNavLink}>Views</a>
            <a href="#how-it-works" className={styles.finaleNavLink}>How it works</a>
            <a href="#try-it" className={styles.finaleNavLink}>Try it</a>
            <a href="#parts" className={styles.finaleNavLink}>Parts</a>
            <a href="#examples" className={styles.finaleNavLink}>Examples</a>
            <Link href="/arduino-simulator" className={styles.finaleNavLink}>Arduino simulator</Link>
            <Link href="/breadboard-simulator" className={styles.finaleNavLink}>Breadboard simulator</Link>
            <Link href="/electronics-tutorials" className={styles.finaleNavLink}>Electronics tutorials</Link>
            <Link href="/circuit-design-software" className={styles.finaleNavLink}>Circuit design software</Link>
            <Link href="/logic-gate-simulator" className={styles.finaleNavLink}>Logic gate simulator</Link>
            <Link href="/schematic-editor" className={styles.finaleNavLink}>Schematic editor</Link>
          </nav>

          <div className={styles.footerLegalCol}>
            <p className={styles.finaleFinePrint}>
              Build circuits with {deviceCount} everyday parts, test live voltage and current, and export diagrams anytime.
            </p>
            <nav className={styles.legalFooterNav} aria-label="Legal and support">
              <Link href="/about" className={styles.finaleNavLink}>About {BRAND_NAME}</Link>
              {legalLinks.map((link) => (
                <Link key={link.href} href={link.href} className={styles.finaleNavLink}>
                  {link.label}
                </Link>
              ))}
            </nav>
          </div>
        </div>
      </div>
    </footer>
  );
}
