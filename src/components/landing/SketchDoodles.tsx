import styles from "../../app/landing.module.css";

export function DoodleArrow({
  className,
  direction = "down-right",
  color = "#2563EB",
}: {
  className?: string;
  direction?: "down-right" | "down-left" | "right" | "up-right";
  color?: string;
}) {
  const paths = {
    "down-right": "M 8 10 Q 34 8 44 48 M 34 40 L 44 50 L 52 38",
    "down-left": "M 52 10 Q 26 8 16 48 M 8 38 L 16 50 L 26 40",
    right: "M 6 24 Q 32 16 56 24 M 46 15 L 58 24 L 46 33",
    "up-right": "M 8 46 Q 26 38 48 12 M 36 12 L 49 11 L 48 24",
  };

  return (
    <svg
      viewBox="0 0 64 56"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d={paths[direction]}
        stroke={color}
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function CartoonSmokeCloud({ active }: { active: boolean }) {
  if (!active) return null;
  return (
    <svg
      viewBox="0 0 120 90"
      className={styles.smokeCloudSvg}
      aria-hidden="true"
    >
      <path
        d="M 28 72 C 12 72, 10 50, 26 44 C 24 26, 46 16, 62 28 C 76 14, 102 22, 98 44 C 114 48, 112 72, 94 72 Z"
        fill="#e5e7eb"
        stroke="#0B2E22"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <path
        d="M 40 50 Q 52 44 64 52 M 72 44 Q 82 40 88 48"
        fill="none"
        stroke="#9ca3af"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d="M 52 24 L 46 10 M 70 20 L 76 6 M 92 26 L 104 18"
        fill="none"
        stroke="#EF4444"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function CategoryDoodleIcon({ category }: { category: string }) {
  const key = category.toLowerCase();
  let glyph = (
    <path
      d="M 6 16 L 12 16 L 15 9 L 19 23 L 23 9 L 27 23 L 30 16 L 36 16"
      stroke="#0B2E22"
      strokeWidth="2.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
    />
  );

  if (key.includes("power")) {
    glyph = (
      <>
        <rect x="11" y="9" width="20" height="18" rx="3" fill="#FACC15" stroke="#0B2E22" strokeWidth="2.4" />
        <rect x="17" y="5" width="8" height="4" rx="1" fill="#0B2E22" />
        <path d="M 22 13 L 18 19 L 22 19 L 19 24" stroke="#0B2E22" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none" />
      </>
    );
  } else if (key.includes("output")) {
    glyph = (
      <>
        <path d="M 13 21 L 13 14 A 8 8 0 0 1 29 14 L 29 21 Z" fill="#6EE7B7" stroke="#0B2E22" strokeWidth="2.4" />
        <path d="M 17 21 L 17 27 M 25 21 L 25 27 M 21 3 L 21 6 M 8 8 L 11 10 M 34 8 L 31 10" stroke="#0B2E22" strokeWidth="2.2" strokeLinecap="round" />
      </>
    );
  } else if (key.includes("input")) {
    glyph = (
      <>
        <circle cx="11" cy="18" r="3.5" fill="#fff" stroke="#0B2E22" strokeWidth="2.4" />
        <circle cx="31" cy="18" r="3.5" fill="#fff" stroke="#0B2E22" strokeWidth="2.4" />
        <path d="M 14 16 L 28 9" stroke="#EF4444" strokeWidth="2.8" strokeLinecap="round" />
      </>
    );
  } else if (key.includes("instrument")) {
    glyph = (
      <>
        <rect x="10" y="5" width="22" height="24" rx="4" fill="#FACC15" stroke="#0B2E22" strokeWidth="2.4" />
        <rect x="14" y="9" width="14" height="7" rx="1.5" fill="#d9f99d" stroke="#0B2E22" strokeWidth="1.8" />
        <circle cx="21" cy="22" r="4" fill="#0B2E22" />
      </>
    );
  } else if (key.includes("logic")) {
    glyph = (
      <path
        d="M 8 11 L 14 11 M 8 21 L 14 21 M 14 8 L 22 8 A 8 8 0 0 1 22 24 L 14 24 Z M 30 16 L 36 16"
        stroke="#2563EB"
        strokeWidth="2.4"
        fill="#dbeafe"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    );
  } else if (key.includes("microcontroller")) {
    glyph = (
      <>
        <rect x="11" y="7" width="20" height="18" rx="3" fill="#0B2E22" stroke="#0B2E22" strokeWidth="2" />
        <path d="M 15 4 V 7 M 21 4 V 7 M 27 4 V 7 M 15 25 V 28 M 21 25 V 28 M 27 25 V 28" stroke="#0B2E22" strokeWidth="2.2" strokeLinecap="round" />
        <circle cx="17" cy="13" r="2" fill="#6EE7B7" />
        <rect x="21" y="12" width="6" height="6" rx="1" fill="#FACC15" />
      </>
    );
  } else if (key.includes("digital sensor")) {
    glyph = (
      <>
        <rect x="7" y="7" width="28" height="18" rx="3" fill="#dbeafe" stroke="#0B2E22" strokeWidth="2.2" />
        <path d="M 11 20 H 15 V 12 H 21 V 20 H 25 V 12 H 31" stroke="#2563EB" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </>
    );
  } else if (key.includes("sensor")) {
    glyph = (
      <>
        <circle cx="21" cy="16" r="6" fill="#6EE7B7" stroke="#0B2E22" strokeWidth="2.4" />
        <path d="M 11 10 A 12 12 0 0 0 11 22 M 31 10 A 12 12 0 0 1 31 22" stroke="#2563EB" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      </>
    );
  } else if (key.includes("prototyp")) {
    glyph = (
      <>
        <rect x="7" y="8" width="28" height="16" rx="2.5" fill="#fff" stroke="#0B2E22" strokeWidth="2.4" />
        <circle cx="13" cy="13" r="1.4" fill="#0B2E22" />
        <circle cx="18" cy="13" r="1.4" fill="#0B2E22" />
        <circle cx="23" cy="13" r="1.4" fill="#0B2E22" />
        <circle cx="28" cy="13" r="1.4" fill="#0B2E22" />
        <circle cx="13" cy="19" r="1.4" fill="#15803d" />
        <circle cx="18" cy="19" r="1.4" fill="#15803d" />
        <circle cx="23" cy="19" r="1.4" fill="#EF4444" />
        <circle cx="28" cy="19" r="1.4" fill="#EF4444" />
      </>
    );
  }

  return (
    <svg viewBox="0 0 42 32" width="42" height="32" aria-hidden="true">
      {glyph}
    </svg>
  );
}
