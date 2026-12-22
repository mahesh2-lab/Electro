"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import styles from "../../app/landing.module.css";

interface LightsOutHeroProps {
  isLoggedIn: boolean;
  userName: string | null;
  deviceCount: number;
  reducedMotion: boolean;
}

export function LightsOutHero({
  isLoggedIn,
  userName,
  deviceCount,
  reducedMotion,
}: LightsOutHeroProps) {
  const [lampOn, setLampOn] = useState(reducedMotion);
  const [userInteracted, setUserInteracted] = useState(false);

  useEffect(() => {
    if (reducedMotion) {
      setLampOn(true);
      return;
    }
    if (userInteracted || lampOn) return;
    const timer = window.setTimeout(() => {
      setLampOn(true);
    }, 2600);
    return () => window.clearTimeout(timer);
  }, [reducedMotion, userInteracted, lampOn]);

  const toggleLamp = () => {
    setUserInteracted(true);
    setLampOn((prev) => !prev);
  };

  return (
    <section
      className={`${styles.lightsOutHero} ${lampOn ? styles.lightsOutHeroLit : ""}`}
      aria-label="Blink's First Light opening scene"
    >
      {/* Simple crescent moon above the desk */}
      <div className={styles.nightSkyDecor} aria-hidden="true">
        <svg viewBox="0 0 1200 180" className={styles.nightSkySvg} preserveAspectRatio="xMidYMin slice">
          <path
            d="M 1084 36 A 30 30 0 1 0 1118 82 A 22 22 0 1 1 1084 36 Z"
            fill="#fef08a"
            opacity={lampOn ? 0.45 : 0.85}
          />
        </svg>
      </div>

      <div className={styles.container}>
        <div className={styles.heroGrid}>
          <div className={styles.heroCopy}>
            <p className={styles.chapterKicker}>
              Blink&apos;s First Light
            </p>

            <h1 className={styles.nightHeroTitle}>
              Online Circuit{" "}
              <span className={styles.nightHeroHighlight}>Simulator</span>
            </h1>

            <p className={styles.nightHeroLead}>
              Meet Blink, a small LED who has never lit up. Wire, code, and test a real circuit in your browser with {deviceCount} components.
            </p>

            <div className={styles.heroActions}>
              {isLoggedIn ? (
                <>
                  <Link href="/dashboard" className={`${styles.btn} ${styles.btnMint}`}>
                    Open Workspace
                  </Link>
                  <Link href="/projects" className={`${styles.btn} ${styles.btnFooterGhost}`}>
                    My Projects
                  </Link>
                </>
              ) : (
                <>
                  <Link href="/signup" className={`${styles.btn} ${styles.btnMint}`}>
                    Create Free Account
                  </Link>
                  <Link href="/login" className={`${styles.btn} ${styles.btnFooterGhost}`}>
                    Sign In
                  </Link>
                </>
              )}
            </div>

            <p className={styles.nightHeroSubnote}>
              {isLoggedIn
                ? userName
                  ? `Signed in as ${userName}. Your circuits save automatically.`
                  : "Your circuits save automatically."
                : "Free account. Save your circuits and revisit them anytime."}
            </p>
          </div>

          <div className={styles.heroVisual}>
            <div className={styles.lampStage}>
              <div
                className={`${styles.lampFixture} ${lampOn ? styles.lampFixtureOn : ""} ${
                  reducedMotion ? styles.lampFixtureStatic : ""
                }`}
                aria-hidden="true"
              >
                <svg viewBox="0 0 260 210" className={styles.lampSvg}>
                  <defs>
                    <linearGradient id="lamp-warm-cone" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#fef08a" stopOpacity="0.48" />
                      <stop offset="60%" stopColor="#fde047" stopOpacity="0.14" />
                      <stop offset="100%" stopColor="#fde047" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <line x1="130" y1="0" x2="130" y2="52" stroke="#64748b" strokeWidth="3" strokeLinecap="round" />
                  {lampOn && (
                    <polygon points="96,84 164,84 248,208 12,208" fill="url(#lamp-warm-cone)" />
                  )}
                  <path
                    d="M 88 84 L 106 52 L 154 52 L 172 84 Z"
                    fill={lampOn ? "#1f4d3d" : "#163329"}
                    stroke="#0b2e22"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                  />
                  <circle
                    cx="130"
                    cy="86"
                    r="10"
                    fill={lampOn ? "#fef08a" : "#475569"}
                    stroke="#0b2e22"
                    strokeWidth="2"
                  />
                </svg>
              </div>

              <div className={styles.lampDeskCard}>
                <svg
                  viewBox="0 0 500 248"
                  className={styles.lampDeskSvg}
                  role="img"
                  aria-label={
                    lampOn
                      ? "Desk lamp switched on, waking Blink the LED beside a 9V battery"
                      : "Dark desk with Blink the LED asleep beside a 9V battery"
                  }
                >
                  <line x1="24" y1="220" x2="476" y2="220" stroke={lampOn ? "#d1fae5" : "#334155"} strokeWidth="3" strokeLinecap="round" />

                  <path
                    d="M 152 186 L 210 186 L 210 206 L 296 206"
                    fill="none"
                    stroke={lampOn ? "#6ee7b7" : "#475569"}
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  <g transform="translate(110, 170)">
                    <rect x="-34" y="-42" width="68" height="90" rx="8" fill={lampOn ? "#facc15" : "#a16207"} stroke="#0b2e22" strokeWidth="3" />
                    <rect x="-16" y="-52" width="14" height="10" rx="2" fill="#94a3b8" stroke="#0b2e22" strokeWidth="2.2" />
                    <rect x="4" y="-52" width="14" height="10" rx="2" fill="#64748b" stroke="#0b2e22" strokeWidth="2.2" />
                    <text x="0" y="-6" textAnchor="middle" fill="#0b2e22" fontFamily="var(--font-jetbrains-mono), monospace" fontSize="18" fontWeight="600">9V</text>
                    <text x="0" y="20" textAnchor="middle" fill="#0b2e22" fontFamily="var(--font-jetbrains-mono), monospace" fontSize="12" fontWeight="600">+  −</text>
                  </g>

                  <g
                    transform="translate(232, 158)"
                    role="button"
                    tabIndex={0}
                    aria-pressed={lampOn}
                    aria-label={lampOn ? "Turn desk lamp off" : "Turn desk lamp on and wake Blink"}
                    onClick={toggleLamp}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        toggleLamp();
                      }
                    }}
                    className={styles.doodleSwitchBtn}
                  >
                    <rect x="-32" y="-32" width="64" height="64" fill="transparent" />
                    <circle cx="0" cy="0" r="20" fill={lampOn ? "#6ee7b7" : "#1e293b"} stroke={lampOn ? "#ecfdf5" : "#94a3b8"} strokeWidth="2.5" />
                    <path
                      d="M 0 -8 V 2 M -7 -4 A 9 9 0 1 0 7 -4"
                      fill="none"
                      stroke={lampOn ? "#0b2e22" : "#fef08a"}
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  </g>

                  <g transform="translate(362, 158)">
                    {lampOn && (
                      <circle cx="0" cy="-6" r="64" fill="#6ee7b7" opacity="0.2" />
                    )}
                    <path d="M -16 34 L -16 60 M 16 34 L 16 60" stroke={lampOn ? "#e2e8f0" : "#64748b"} strokeWidth="4" strokeLinecap="round" />
                    <path
                      d={lampOn ? "M -42 -4 L -64 -26 M 42 -4 L 64 -26" : "M -42 2 L -56 20 M 42 2 L 56 20"}
                      stroke={lampOn ? "#e2e8f0" : "#64748b"}
                      strokeWidth="4"
                      strokeLinecap="round"
                    />
                    <path
                      d="M -42 22 L -42 -18 A 42 42 0 0 1 42 -18 L 42 22 Z"
                      fill={lampOn ? "#4ade80" : "#1e4d3a"}
                      stroke="#0b2e22"
                      strokeWidth="3.5"
                    />
                    <rect x="-48" y="20" width="96" height="16" rx="6" fill={lampOn ? "#22c55e" : "#143528"} stroke="#0b2e22" strokeWidth="3" />
                    <ellipse cx="-18" cy="-22" rx="7" ry="13" transform="rotate(-18 -18 -22)" fill="#ffffff" opacity={lampOn ? 0.5 : 0.14} />
                    <rect x="14" y="25" width="12" height="5" rx="2.5" fill="#ef4444" />

                    {lampOn ? (
                      <>
                        <circle cx="-15" cy="-4" r="5" fill="#0b2e22" />
                        <circle cx="15" cy="-4" r="5" fill="#0b2e22" />
                        <path d="M -11 8 Q 0 18 11 8" fill="none" stroke="#0b2e22" strokeWidth="3" strokeLinecap="round" />
                        <path d="M -52 -42 L -64 -54 M 52 -42 L 64 -54 M 0 -66 L 0 -80" stroke="#fef08a" strokeWidth="3" strokeLinecap="round" />
                      </>
                    ) : (
                      <>
                        <path d="M -22 -4 Q -15 3 -8 -4" fill="none" stroke="#0b2e22" strokeWidth="3" strokeLinecap="round" />
                        <path d="M 8 -4 Q 15 3 22 -4" fill="none" stroke="#0b2e22" strokeWidth="3" strokeLinecap="round" />
                        <circle cx="0" cy="8" r="3" fill="#0b2e22" />
                        <text x="52" y="-34" fill="#94a3b8" fontFamily="var(--font-jetbrains-mono), monospace" fontSize="18" fontWeight="600">z</text>
                        <text x="68" y="-50" fill="#cbd5e1" fontFamily="var(--font-jetbrains-mono), monospace" fontSize="22" fontWeight="600">z</text>
                        <text x="86" y="-68" fill="#e2e8f0" fontFamily="var(--font-jetbrains-mono), monospace" fontSize="26" fontWeight="600">Z</text>
                      </>
                    )}
                  </g>
                </svg>
              </div>

              <button
                type="button"
                onClick={toggleLamp}
                aria-pressed={lampOn}
                className={`${styles.lampTogglePill} ${lampOn ? styles.lampTogglePillOn : ""}`}
              >
                <span className={styles.lampToggleDot} aria-hidden="true" />
                <span>{lampOn ? "Lamp on — Blink is awake" : "Turn on desk lamp"}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
