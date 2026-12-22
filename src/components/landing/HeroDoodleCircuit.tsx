"use client";

import { useState } from "react";
import Image from "next/image";
import styles from "../../app/landing.module.css";

interface HeroDoodleCircuitProps {
  reducedMotion: boolean;
}

export function HeroDoodleCircuit({ reducedMotion }: HeroDoodleCircuitProps) {
  const [isOn, setIsOn] = useState(true);

  const toggle = () => setIsOn((prev) => !prev);

  return (
    <div className={styles.heroDoodleWrap}>
      <div className={styles.heroDoodleTape} aria-hidden="true" />
      <span className={styles.heroDoodleNote} aria-hidden="true">
        {isOn ? "It's alive! ⚡" : "Psst… flip me!"}
      </span>

      <svg
        viewBox="0 0 540 370"
        className={styles.heroDoodleSvg}
        role="img"
        aria-label={`Interactive doodle circuit, currently ${isOn ? "switched on with LED glowing" : "switched off"}`}
      >
        {/* Subtle graph-paper corner card */}
        <rect
          x="16"
          y="22"
          width="508"
          height="326"
          rx="16"
          fill="#ffffff"
          stroke="#0B2E22"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={styles.sketchStroke}
        />

        {/* Hand-drawn doodle circuit loop */}
        <path
          d="M 118 228 L 118 292 L 424 292 L 424 226"
          fill="none"
          stroke="#0B2E22"
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 118 156 L 118 96 L 188 96"
          fill="none"
          stroke={isOn ? "#15803d" : "#0B2E22"}
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 272 96 L 314 96"
          fill="none"
          stroke={isOn ? "#15803d" : "#0B2E22"}
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M 392 96 L 424 96 L 424 148"
          fill="none"
          stroke={isOn ? "#15803d" : "#0B2E22"}
          strokeWidth="4.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Animated current dashes when ON */}
        {isOn && (
          <path
            d="M 118 156 L 118 96 L 424 96 L 424 292 L 118 292 L 118 228"
            fill="none"
            stroke="#6EE7B7"
            strokeWidth="3"
            strokeDasharray="10 22"
            strokeLinecap="round"
            className={reducedMotion ? undefined : styles.doodleFlow}
          />
        )}

        {/* Doodle Battery */}
        <g transform="translate(118, 192)">
          <rect
            x="-32"
            y="-36"
            width="64"
            height="72"
            rx="9"
            fill="#FACC15"
            stroke="#0B2E22"
            strokeWidth="3.2"
          />
          <rect x="-12" y="-45" width="24" height="9" rx="3" fill="#0B2E22" />
          <path
            d="M -7 -13 L 7 -13 M 0 -20 L 0 -6"
            stroke="#0B2E22"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M -7 18 L 7 18"
            stroke="#0B2E22"
            strokeWidth="3"
            strokeLinecap="round"
          />
          <text
            x="-46"
            y="6"
            textAnchor="end"
            fill="#0B2E22"
            fontFamily="var(--font-jetbrains-mono), monospace"
            fontSize="14"
            fontWeight="700"
          >
            9V
          </text>
        </g>

        {/* Interactive Doodle Switch */}
        <g
          transform="translate(230, 96)"
          role="button"
          tabIndex={0}
          aria-pressed={isOn}
          aria-label={`Flip doodle circuit switch, currently ${isOn ? "on" : "off"}`}
          onClick={toggle}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              toggle();
            }
          }}
          className={styles.doodleSwitchBtn}
        >
          <rect x="-46" y="-36" width="92" height="68" fill="transparent" />
          <circle cx="-38" cy="0" r="8" fill="#ffffff" stroke="#0B2E22" strokeWidth="3.2" />
          <circle cx="38" cy="0" r="8" fill="#ffffff" stroke="#0B2E22" strokeWidth="3.2" />
          <line
            x1="-32"
            y1="0"
            x2="31"
            y2={isOn ? 0 : -28}
            stroke={isOn ? "#15803d" : "#EF4444"}
            strokeWidth="5.5"
            strokeLinecap="round"
            className={styles.doodleSwitchLever}
          />
          <text
            x="0"
            y="-40"
            textAnchor="middle"
            fill={isOn ? "#0B2E22" : "#EF4444"}
            fontFamily="var(--font-caveat), cursive"
            fontSize="20"
            fontWeight="700"
          >
            {isOn ? "click: ON" : "click: OFF"}
          </text>
        </g>

        {/* Doodle Resistor */}
        <g transform="translate(353, 96)">
          <path
            d="M -40 0 L -29 0 L -23 -14 L -13 14 L -3 -14 L 7 14 L 17 -14 L 25 14 L 30 0 L 40 0"
            fill="none"
            stroke="#0B2E22"
            strokeWidth="3.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <text
            x="0"
            y="32"
            textAnchor="middle"
            fill="#3B4F45"
            fontFamily="var(--font-jetbrains-mono), monospace"
            fontSize="13"
            fontWeight="600"
          >
            330 Ω
          </text>
        </g>

        {/* Doodle LED that glows when ON */}
        <g transform="translate(424, 188)">
          {isOn && (
            <g className={reducedMotion ? undefined : styles.doodleGlowPulse}>
              <circle cx="0" cy="-4" r="46" fill="#6EE7B7" opacity="0.35" />
              <path
                d="M -38 -36 L -50 -48 M 38 -36 L 50 -48 M 0 -52 L 0 -66 M -48 -4 L -62 -4 M 48 -4 L 62 -4"
                stroke="#FACC15"
                strokeWidth="4"
                strokeLinecap="round"
              />
            </g>
          )}
          <path
            d="M -22 18 L -22 -14 A 22 22 0 0 1 22 -14 L 22 18 Z"
            fill={isOn ? "#6EE7B7" : "#dbe5de"}
            stroke="#0B2E22"
            strokeWidth="3.4"
            strokeLinejoin="round"
          />
          <rect
            x="-26"
            y="18"
            width="52"
            height="10"
            rx="4"
            fill={isOn ? "#15803d" : "#94a39b"}
            stroke="#0B2E22"
            strokeWidth="3"
          />
          <ellipse cx="-8" cy="-14" rx="5" ry="9" transform="rotate(-18 -8 -14)" fill="#ffffff" opacity="0.65" />
          <circle cx="-7" cy="-2" r="2.6" fill="#0B2E22" />
          <circle cx="7" cy="-2" r="2.6" fill="#0B2E22" />
          <path
            d={isOn ? "M -7 6 Q 0 12 7 6" : "M -6 8 Q 0 6 6 8"}
            fill="none"
            stroke="#0B2E22"
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        </g>

        {/* Bottom sketchy label */}
        <text
          x="270"
          y="326"
          textAnchor="middle"
          fill="#3B4F45"
          fontFamily="var(--font-caveat), cursive"
          fontSize="21"
          fontWeight="600"
        >
          {isOn ? "closed loop → happy LED" : "open loop → sleepy LED"}
        </text>
      </svg>

      {/* Waving LED mascot perched on the corner */}
      <div className={styles.heroMascotFloat}>
        <Image
          src="/landing/sketch/mascot-wave.webp"
          alt="Cirkit LED mascot waving hello"
          width={190}
          height={190}
          priority
          className={styles.heroMascotImg}
        />
      </div>

      {/* Accessible button mirror for easy mobile & keyboard toggling */}
      <button
        type="button"
        onClick={toggle}
        aria-pressed={isOn}
        className={`${styles.doodleTogglePill} ${isOn ? styles.doodleTogglePillOn : ""}`}
      >
        <span className={styles.doodleToggleDot} aria-hidden="true" />
        <span>{isOn ? "Switch: ON" : "Switch: OFF"}</span>
      </button>
    </div>
  );
}
