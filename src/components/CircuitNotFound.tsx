import Link from "next/link";
import { BRAND_NAME } from "../lib/brand";
import { siteAssets } from "../lib/siteAssets";
import styles from "./CircuitNotFound.module.css";

interface CircuitNotFoundProps {
  title?: string;
  message?: string;
  primaryHref?: string;
  primaryLabel?: string;
  secondaryHref?: string;
  secondaryLabel?: string;
}

export function CircuitNotFound({
  title = "Page not found",
  message = "This link doesn't lead anywhere. Head back to Cirkit or open a tutorial.",
  primaryHref = "/",
  primaryLabel = "Back to home",
  secondaryHref = "/electronics-tutorials",
  secondaryLabel = "Browse tutorials",
}: CircuitNotFoundProps) {
  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <Link href={primaryHref} className={styles.brand} aria-label={`${BRAND_NAME} home`}>
          <img
            src={siteAssets.brand.mark}
            width={22}
            height={22}
            alt=""
            className={styles.brandMark}
          />
          <span>{BRAND_NAME}</span>
        </Link>
      </header>

      <main className={styles.main}>
        <figure className={styles.artworkWrap}>
          <svg
            viewBox="0 0 1120 390"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            role="img"
            aria-labelledby="nf-svg-title nf-svg-desc"
            className={styles.svg}
          >
            <title id="nf-svg-title">404</title>
            <desc id="nf-svg-desc">
              A 404 illustration styled as a circuit with a broken fuse, a small chip
              inside the zero, a glowing diode on top of the four, and resistor and
              capacitor traces leading off the right edge.
            </desc>

            <defs>
              <radialGradient id="nf-amber-halo" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.42" />
                <stop offset="55%" stopColor="#f59e0b" stopOpacity="0.12" />
                <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* First "4" */}
            <path
              d="M 294 316 V 102 L 182 250 H 352"
              stroke="#0d1b14"
              strokeWidth="36"
              strokeLinejoin="round"
              strokeLinecap="square"
            />

            {/* Middle "0" — broken track with small 404 chip */}
            <g>
              <path
                d="M 556 116 C 520 100 454 102 434 164 C 414 226 424 304 492 316 C 560 328 606 288 604 216 C 603 194 598 176 590 160"
                stroke="#0d1b14"
                strokeWidth="36"
                strokeLinecap="butt"
              />
              <path
                d="M 550 116 C 518 102 456 104 436 166 C 416 228 426 302 492 314 C 558 326 604 286 602 216 C 601 196 597 180 590 164"
                stroke="#16a34a"
                strokeWidth="4"
                strokeLinecap="round"
                className={styles.signalFlow}
              />

              {/* Chip inside zero */}
              <g transform="translate(514, 214)">
                <g stroke="#0d1b14" strokeWidth="4" strokeLinecap="round">
                  <path d="M -68 -14 H -36" />
                  <path d="M -68 0 H -36" />
                  <path d="M -68 14 H -36" />
                  <path d="M 36 -14 H 68" />
                  <path d="M 36 0 H 68" />
                  <path d="M 36 14 H 68" />
                </g>
                <rect
                  x="-38"
                  y="-28"
                  width="76"
                  height="56"
                  rx="10"
                  fill="#ffffff"
                  stroke="#0d1b14"
                  strokeWidth="4"
                />
                <circle cx="-22" cy="-14" r="3.5" fill="#15803d" />
                <text
                  x="0"
                  y="6"
                  textAnchor="middle"
                  fill="#0d1b14"
                  fontFamily="var(--font-jetbrains-mono, 'JetBrains Mono'), ui-monospace, monospace"
                  fontSize="15"
                  fontWeight="600"
                  style={{ fontVariantNumeric: "slashed-zero tabular-nums", fontFeatureSettings: '"zero" 1' }}
                >
                  404
                </text>
              </g>

              {/* Broken amber fuse across the gap */}
              <g transform="translate(580, 134)">
                <circle cx="0" cy="0" r="40" fill="url(#nf-amber-halo)" className={styles.sparkGlow} />
                <g transform="rotate(42)">
                  <rect x="-32" y="-7.5" width="27" height="15" rx="7.5" fill="#f59e0b" />
                  <rect x="6" y="-7.5" width="27" height="15" rx="7.5" fill="#d97706" />
                  <path
                    d="M -2 -12 L 2 -3 L -2 3 L 2 12"
                    stroke="#b45309"
                    strokeWidth="1.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              </g>
            </g>

            {/* Second "4" */}
            <g>
              <path
                d="M 796 316 V 102 L 684 250 H 854"
                stroke="#0d1b14"
                strokeWidth="36"
                strokeLinejoin="round"
                strokeLinecap="square"
              />
              <path
                d="M 796 112 V 286 H 844"
                stroke="#16a34a"
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
                className={styles.signalFlow}
              />
            </g>

            {/* Diode / LED on top of second "4" */}
            <g transform="translate(796, 76)">
              <circle cx="0" cy="-14" r="46" fill="url(#nf-amber-halo)" className={styles.ledGlow} />
              <g stroke="#f59e0b" strokeWidth="3.5" strokeLinecap="round" className={styles.ledGlow}>
                <path d="M -22 -40 L -28 -50" />
                <path d="M 0 -46 V -58" />
                <path d="M 22 -40 L 28 -50" />
              </g>
              <path d="M -24 6 L 24 6 L 0 -28 Z" fill="#fbbf24" stroke="#0d1b14" strokeWidth="4" strokeLinejoin="round" />
              <path d="M -26 -30 H 26" stroke="#0d1b14" strokeWidth="4.5" strokeLinecap="round" />
              <path d="M 0 6 V 26" stroke="#0d1b14" strokeWidth="4.5" strokeLinecap="round" />
            </g>

            {/* Right-side branching traces, resistor & capacitor */}
            <g>
              <path d="M 852 166 H 878" stroke="#0d1b14" strokeWidth="4" strokeLinecap="round" />
              <path
                d="M 878 166 L 885 152 L 897 180 L 909 152 L 921 180 L 933 152 L 942 166"
                stroke="#15803d"
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path d="M 942 166 L 976 132 H 1120" stroke="#0d1b14" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M 946 162 L 976 132 H 1120" stroke="#16a34a" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" className={styles.signalFlowSlow} />
              <circle cx="848" cy="166" r="8.5" fill="#ffffff" stroke="#0d1b14" strokeWidth="4" />

              <path d="M 874 248 H 926" stroke="#0d1b14" strokeWidth="4" strokeLinecap="round" />
              <path d="M 926 222 V 274" stroke="#15803d" strokeWidth="5" strokeLinecap="round" />
              <path d="M 946 222 V 274" stroke="#15803d" strokeWidth="5" strokeLinecap="round" />
              <path d="M 946 248 H 1120" stroke="#0d1b14" strokeWidth="4" strokeLinecap="round" />
              <path d="M 950 248 H 1120" stroke="#16a34a" strokeWidth="4" strokeLinecap="round" className={styles.signalFlow} />
              <circle cx="868" cy="248" r="8.5" fill="#ffffff" stroke="#0d1b14" strokeWidth="4" />

              <path d="M 940 306 L 976 334 H 1120" stroke="#0d1b14" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
              <circle cx="934" cy="302" r="8" fill="#ffffff" stroke="#0d1b14" strokeWidth="4" />
            </g>
          </svg>
        </figure>

        <div className={styles.copy}>
          <h1 className={styles.title}>{title}</h1>
          <p className={styles.message}>{message}</p>
          <div className={styles.actions}>
            <Link href={primaryHref} className={styles.primaryBtn}>
              {primaryLabel}
            </Link>
            {secondaryHref && secondaryLabel && (
              <Link href={secondaryHref} className={styles.secondaryLink}>
                {secondaryLabel}
              </Link>
            )}
          </div>
        </div>
      </main>

      <div className={styles.footerSpacer} aria-hidden="true" />
    </div>
  );
}
