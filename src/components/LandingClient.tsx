"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { BRAND_NAME } from "../lib/brand";
import { siteAssets } from "../lib/siteAssets";
import { legalLinks } from "../lib/legal";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
  type MotionValue,
} from "motion/react";
import dynamic from "next/dynamic";
import styles from "../app/landing.module.css";
import type { CircuitLabFocus } from "./InteractiveCircuitLab";

const InteractiveCircuitLab = dynamic(
  () =>
    import("./InteractiveCircuitLab").then((mod) => ({
      default: mod.InteractiveCircuitLab,
    })),
  { ssr: true },
);

const LandingScrollStory = dynamic(
  () =>
    import("./LandingScrollStory").then((mod) => ({
      default: mod.LandingScrollStory,
    })),
  { ssr: true },
);

export interface LandingWorkbenchView {
  title: string;
  category: string;
  src: string;
  width: number;
  height: number;
  alt: string;
}

export interface LandingEngineCapability {
  name: string;
  tag: string;
  detail: string;
}

export interface LandingDeviceGroup {
  category: string;
  names: string[];
  count: number;
}

export interface LandingTemplateSummary {
  id: string;
  title: string;
  level: string;
  summary: string;
  partCount: number;
  wireCount: number;
}

export interface LandingLessonSummary {
  slug: string;
  title: string;
  summary: string;
  sectionCount: number;
}

interface LandingClientProps {
  heroArtwork: React.ReactNode;
  isLoggedIn: boolean;
  userName: string | null;
  deviceCount: number;
  workbenchViews: LandingWorkbenchView[];
  engineCapabilities: LandingEngineCapability[];
  deviceGroups: LandingDeviceGroup[];
  templates: LandingTemplateSummary[];
  lessons: LandingLessonSummary[];
}

const EASE_EDITORIAL = [0.22, 1, 0.36, 1] as const;
const STAGGER_DELAYS = [0, 0.04, 0.07, 0.1, 0.13] as const;

function getStaggerDelay(index: number) {
  return STAGGER_DELAYS[Math.min(index, STAGGER_DELAYS.length - 1)];
}

const CAPABILITY_FOCUS_MODES: CircuitLabFocus[] = [
  "live",
  "wiring",
  "alert",
  "export",
];

const CATEGORY_FOCUS_MODES: Record<string, CircuitLabFocus> = {
  Power: "power",
  Basic: "basic",
  Input: "input",
  Output: "output",
  Instruments: "instruments",
  Logic: "logic",
  Microcontrollers: "microcontrollers",
  "Digital Sensors": "digital-sensors",
  "Analog Sensors": "analog-sensors",
  Prototyping: "prototyping",
};

interface StackedViewCardProps {
  view: LandingWorkbenchView;
  index: number;
  total: number;
  deckProgress: MotionValue<number>;
  disableStickyStack: boolean;
  prefersReducedMotion: boolean;
}

function StackedViewCard({
  view,
  index,
  total,
  deckProgress,
  disableStickyStack,
  prefersReducedMotion,
}: StackedViewCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);

  const { scrollYProgress: rawEnter } = useScroll({
    target: cardRef,
    offset: ["start end", "start 0.72"],
  });
  const enterProgress = useSpring(rawEnter, {
    stiffness: 170,
    damping: 26,
    restDelta: 0.001,
  });

  const enterScale = useTransform(enterProgress, [0, 1], [0.96, 1]);
  const enterOpacity = useTransform(enterProgress, [0, 0.45, 1], [0.4, 0.92, 1]);
  const innerImgScale = useTransform(enterProgress, [0, 1], [1.04, 1]);

  // Recede smoothly as subsequent cards stack on top
  const stackStart = index / Math.max(1, total - 1);
  const targetStackScale = 1 - (total - 1 - index) * 0.032;
  const stackScale = useTransform(
    deckProgress,
    [Math.min(0.95, stackStart), 1],
    [1, targetStackScale],
  );
  const stackScrimOpacity = useTransform(
    deckProgress,
    [Math.min(0.95, stackStart), 1],
    [0, (total - 1 - index) * 0.04],
  );

  const isDarkCard = index === total - 1;

  return (
    <div
      ref={cardRef}
      data-stack-card={index}
      className={styles.stackCardSlot}
      style={
        disableStickyStack
          ? undefined
          : {
              top: `${156 + index * 14}px`,
              zIndex: index + 1,
            }
      }
    >
      <motion.figure
        className={`${styles.stackCard} ${
          isDarkCard ? styles.stackCardDark : styles.stackCardLight
        }`}
        style={
          prefersReducedMotion
            ? undefined
            : disableStickyStack
              ? { scale: enterScale, opacity: enterOpacity }
              : {
                  scale: stackScale,
                  opacity: enterOpacity,
                  transformOrigin: "center top",
                }
        }
      >
        {!disableStickyStack && !prefersReducedMotion && (
          <motion.div
            className={styles.stackCardScrim}
            aria-hidden="true"
            style={{ opacity: stackScrimOpacity }}
          />
        )}

        <div className={styles.stackCardMedia}>
          <motion.div
            className={styles.stackCardImgWrap}
            style={prefersReducedMotion ? undefined : { scale: innerImgScale }}
          >
            <Image
              src={view.src}
              alt={view.alt}
              width={view.width}
              height={view.height}
              sizes="(max-width: 960px) 100vw, 1080px"
              className={styles.stackCardImage}
            />
          </motion.div>
        </div>
      </motion.figure>
    </div>
  );
}

export function LandingClient({
  heroArtwork,
  isLoggedIn,
  userName,
  deviceCount,
  workbenchViews,
  engineCapabilities,
  deviceGroups,
  templates,
  lessons,
}: LandingClientProps) {
  const heroRef = useRef<HTMLElement>(null);
  const mediaSectionRef = useRef<HTMLElement>(null);
  const viewsDeckRef = useRef<HTMLDivElement>(null);
  const devicesSectionRef = useRef<HTMLElement>(null);
  const templatesSectionRef = useRef<HTMLElement>(null);
  const footerRef = useRef<HTMLElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const [isCompact, setIsCompact] = useState(false);
  const [activeViewIndex, setActiveViewIndex] = useState(0);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 960px)");
    const update = () => setIsCompact(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const [labFocus, setLabFocus] = useState<{
    mode: CircuitLabFocus;
    label: string;
  }>({
    mode: "idle",
    label: "",
  });

  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 32,
    restDelta: 0.001,
  });

  const disableScrollMotion = Boolean(prefersReducedMotion || isCompact);

  // Hero dissolve as the workbench stage rises
  const { scrollYProgress: heroRaw } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const heroProgress = useSpring(heroRaw, {
    stiffness: 170,
    damping: 28,
    restDelta: 0.001,
  });
  const heroY = useTransform(heroProgress, [0, 1], [0, -36]);
  const heroScale = useTransform(heroProgress, [0, 1], [1, 0.97]);
  const heroOpacity = useTransform(heroProgress, [0, 0.85, 1], [1, 0.5, 0.25]);
  const heroArtY = useTransform(heroProgress, [0, 1], [0, -56]);

  // Smooth perspective unfold on the #workbench editor image
  const { scrollYProgress: mediaRaw } = useScroll({
    target: mediaSectionRef,
    offset: ["start end", "end start"],
  });
  const mediaProgress = useSpring(mediaRaw, {
    stiffness: 150,
    damping: 26,
    restDelta: 0.001,
  });
  const mediaRotateX = useTransform(mediaProgress, [0, 0.34, 0.66, 1], [14, 0, 0, -4]);
  const mediaScale = useTransform(
    mediaProgress,
    [0, 0.34, 0.54, 0.72, 1],
    [0.88, 1, 1.015, 1, 0.96],
  );
  const mediaY = useTransform(mediaProgress, [0, 0.34, 0.66, 1], [40, 0, 0, -24]);
  const mediaOpacity = useTransform(mediaProgress, [0, 0.22, 0.78, 1], [0.6, 1, 1, 0.8]);
  const mediaSheenOpacity = useTransform(mediaProgress, [0.15, 0.42, 0.65], [0.12, 0.5, 0.12]);

  // Sticky stacked-cards scroll progress for #views
  const { scrollYProgress: viewsDeckRaw } = useScroll({
    target: viewsDeckRef,
    offset: ["start start", "end end"],
  });
  const viewsDeckProgress = useSpring(viewsDeckRaw, {
    stiffness: 170,
    damping: 28,
    restDelta: 0.001,
  });

  useMotionValueEvent(viewsDeckRaw, "change", (latest) => {
    if (disableScrollMotion) return;
    const clamped = Math.max(0, Math.min(0.999, latest));
    const idx = Math.min(
      workbenchViews.length - 1,
      Math.floor(clamped * workbenchViews.length),
    );
    setActiveViewIndex((prev) => (prev === idx ? prev : idx));
  });

  const handleSelectView = (idx: number) => {
    setActiveViewIndex(idx);
    const deck = viewsDeckRef.current;
    const card = deck?.querySelector<HTMLElement>(`[data-stack-card="${idx}"]`);
    if (!card) return;
    card.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "center" });
  };

  // Subtle column parallax for #devices
  const { scrollYProgress: devicesRaw } = useScroll({
    target: devicesSectionRef,
    offset: ["start end", "end start"],
  });
  const devicesProgress = useSpring(devicesRaw, {
    stiffness: 160,
    damping: 28,
    restDelta: 0.001,
  });
  const devicesLeftY = useTransform(devicesProgress, [0, 1], [14, -8]);
  const devicesRightY = useTransform(devicesProgress, [0, 1], [24, -14]);

  // Subtle column parallax for #templates
  const { scrollYProgress: templatesRaw } = useScroll({
    target: templatesSectionRef,
    offset: ["start end", "end start"],
  });
  const templatesProgress = useSpring(templatesRaw, {
    stiffness: 160,
    damping: 28,
    restDelta: 0.001,
  });
  const templatesLeftY = useTransform(templatesProgress, [0, 1], [12, -6]);
  const templatesRightY = useTransform(templatesProgress, [0, 1], [22, -12]);

  // Monumental footer wordmark parallax reveal
  const { scrollYProgress: footerRaw } = useScroll({
    target: footerRef,
    offset: ["start end", "end end"],
  });
  const footerProgress = useSpring(footerRaw, {
    stiffness: 160,
    damping: 28,
    restDelta: 0.001,
  });
  const footerWordmarkY = useTransform(footerProgress, [0.25, 1], [40, 0]);
  const footerWordmarkScale = useTransform(footerProgress, [0.25, 1], [0.94, 1]);
  const footerWordmarkOpacity = useTransform(footerProgress, [0.2, 0.85], [0.3, 1]);

  const scrollViewport = { once: true, amount: "some" } as const;
  const activeView = workbenchViews[activeViewIndex];

  function renderSpecRow(
    { name, tag, detail }: LandingEngineCapability,
    idx: number,
    isFocused: boolean,
    activate: () => void,
    toggle: () => void,
  ) {
    return (
      <motion.li
        key={name}
        data-scroll-reveal=""
        className={`${styles.specRow} ${styles.specRowInteractive} ${
          isFocused ? styles.specRowFocused : ""
        }`}
        initial={{ opacity: 0, y: 10 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={scrollViewport}
        transition={{
          duration: 0.34,
          delay: getStaggerDelay(idx),
          ease: EASE_EDITORIAL,
        }}
      >
        <button
          type="button"
          className={styles.specRowBtn}
          onMouseEnter={activate}
          onFocus={activate}
          onClick={toggle}
          aria-pressed={isFocused}
        >
          <div className={styles.specRowHeader}>
            <span className={styles.specName}>{name}</span>
            <span className={styles.specTag}>{tag}</span>
          </div>
          <p className={styles.specDetail}>{detail}</p>
        </button>
      </motion.li>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className={styles.page}>
        <noscript><style>{`.${styles.page} [data-scroll-reveal] { opacity: 1 !important; transform: none !important; }`}</style></noscript>
        <a href="#main-content" className={styles.skipLink}>
          Skip to content
        </a>

        <div className={styles.progressTrack} aria-hidden="true">
          <motion.div className={styles.progressBar} style={{ scaleX }} />
        </div>

        <header className={styles.nav}>
          <Link href="/" className={styles.wordmark} translate="no">
            <Image src={siteAssets.brand.mark} width={20} height={20} alt="" priority className={styles.wordmarkIcon} />
            <span>{BRAND_NAME}</span>
          </Link>

          <nav className={styles.navLinks} aria-label="Primary navigation">
            <a href="#views" className={styles.navLink}>
              Views
            </a>
            <a href="#engine" className={styles.navLink}>
              How it works
            </a>
            <a href="#devices" className={styles.navLink}>
              Parts
            </a>
            <a href="#templates" className={styles.navLink}>
              Examples
            </a>
          </nav>

          <div className={styles.navRight}>
            {isLoggedIn ? (
              <Link
                href="/dashboard"
                className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
              >
                Open Workspace
              </Link>
            ) : (
              <Link
                href="/login"
                className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}
              >
                Sign In
              </Link>
            )}
          </div>
        </header>

        <main id="main-content">
          {/* 1. Hero */}
          <section ref={heroRef} className={styles.hero}>
            <motion.div
              className={styles.heroInner}
              style={
                disableScrollMotion
                  ? undefined
                  : { y: heroY, scale: heroScale, opacity: heroOpacity }
              }
            >
              <div className={styles.heroTextCol}>
                <div className={`${styles.eyebrowBlock} ${styles.heroEyebrowEnter}`}>
                  <p className={styles.eyebrowLabel}>Design and test electronics</p>
                </div>

                <h1 className={styles.displayHeadline}>
                  <span className={styles.lineMask}>
                    <span className={`${styles.displayLine} ${styles.heroLineOne}`}>
                      Online Circuit
                    </span>
                  </span>{" "}
                  <span className={styles.lineMask}>
                    <span className={`${styles.displayLine} ${styles.heroLineTwo}`}>
                      Simulator
                    </span>
                  </span>
                </h1>

                <div className={styles.heroBottom}>
                  <p className={styles.heroSummary}>
                    Design, wire, and simulate circuits in your browser with {deviceCount} electronic components. Explore how circuits behave before working with physical hardware.
                  </p>
                  <div className={styles.ghostActions}>
                    {isLoggedIn ? (
                      <>
                        <Link
                          href="/dashboard"
                          className={`${styles.btn} ${styles.btnPrimary}`}
                        >
                          <span>Open Workspace</span>
                          <ArrowRight size={16} strokeWidth={1.6} aria-hidden="true" />
                        </Link>
                        <Link
                          href="/projects"
                          className={`${styles.btn} ${styles.btnSecondary}`}
                        >
                          My Projects
                        </Link>
                      </>
                    ) : (
                      <>
                        <Link
                          href="/signup"
                          className={`${styles.btn} ${styles.btnPrimary}`}
                        >
                          <span>Create Free Account</span>
                          <ArrowRight size={16} strokeWidth={1.6} aria-hidden="true" />
                        </Link>
                        <Link
                          href="/login"
                          className={`${styles.btn} ${styles.btnSecondary}`}
                        >
                          Sign In
                        </Link>
                      </>
                    )}
                  </div>
                  <p className={styles.captionNote}>
                    {isLoggedIn
                      ? userName
                        ? `Signed in as ${userName} — your circuits save automatically.`
                        : "Signed in — your circuits save automatically."
                      : "Free account — save and revisit your circuits anytime."}
                  </p>
                </div>
              </div>

              <motion.div
                className={styles.heroVisualCol}
                style={disableScrollMotion ? undefined : { y: heroArtY }}
              >
                <div className={styles.heroVisualGlow} aria-hidden="true" />
                <div className={styles.heroVisualStage}>
                  {heroArtwork}
                </div>
              </motion.div>
            </motion.div>
          </section>

          {/* 2. Workbench Showcase (Dark Emerald PCB Band) */}
          <section
            ref={mediaSectionRef}
            id="workbench"
            className={styles.mediaBlock}
            aria-label={`${BRAND_NAME} live circuit workspace`}
          >
            <div className={styles.mediaSticky}>
              <div className={styles.mediaInner}>
                <motion.div
                  className={styles.mediaFrame}
                  style={
                    disableScrollMotion
                      ? undefined
                      : {
                          rotateX: mediaRotateX,
                          scale: mediaScale,
                          y: mediaY,
                          opacity: mediaOpacity,
                        }
                  }
                >
                  <motion.div
                    className={styles.mediaSheen}
                    aria-hidden="true"
                    style={
                      disableScrollMotion ? undefined : { opacity: mediaSheenOpacity }
                    }
                  />
                  <Image
                    {...siteAssets.showcase.circuitLive}
                    alt={`${BRAND_NAME} workspace showing a live motor and LED circuit`}
                    sizes="(max-width: 1496px) 100vw, 1400px"
                    loading="lazy"
                    className={styles.mediaImage}
                  />
                </motion.div>
                <div className={styles.mediaCaptionRow}>
                  <span className={styles.mediaCaptionText}>
                    Real-time browser workspace · Orthogonal routing, live meters, and instant export
                  </span>
                  <a href="#views" className={styles.mediaCaptionLink}>
                    <span>Explore all 4 views</span>
                    <ArrowRight size={14} strokeWidth={1.7} aria-hidden="true" />
                  </a>
                </div>
              </div>
            </div>
          </section>

          {/* 3. Inside the App — Stacked Views */}
          <section id="views" className={styles.viewsSection}>
            <div className={styles.container}>
              <motion.div
                className={styles.sectionIntro}
                data-scroll-reveal=""
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={scrollViewport}
                transition={{ duration: 0.5, ease: EASE_EDITORIAL }}
              >
                <div className={styles.eyebrowBlock}>
                  <p className={styles.eyebrowLabel}>Inside the app</p>
                  <h2 className={styles.sectionHeading}>
                    Four views for every circuit
                  </h2>
                  <p className={styles.eyebrowLead}>
                    Switch seamlessly between building, clean diagrams, parts tables, and the component library.
                  </p>
                </div>
              </motion.div>

              <div className={styles.viewsStage}>
                {activeView && (
                  <div className={styles.viewsToolbar}>
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={activeView.title}
                        className={styles.viewsActiveCopy}
                        initial={
                          prefersReducedMotion
                            ? { opacity: 0 }
                            : { opacity: 0, y: 4 }
                        }
                        animate={{ opacity: 1, y: 0 }}
                        exit={
                          prefersReducedMotion
                            ? { opacity: 0 }
                            : { opacity: 0, y: -4 }
                        }
                        transition={{ duration: 0.2, ease: EASE_EDITORIAL }}
                      >
                        <span className={styles.viewsActiveNum}>
                          0{activeViewIndex + 1} / 0{workbenchViews.length}
                        </span>
                        <span className={styles.viewsActiveTitle}>
                          {activeView.title}
                        </span>
                      </motion.div>
                    </AnimatePresence>

                    <div
                      className={styles.viewsTabs}
                      role="tablist"
                      aria-label="App views"
                    >
                      {workbenchViews.map((view, idx) => {
                        const isActive = idx === activeViewIndex;
                        return (
                          <button
                            key={view.title}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            onClick={() => handleSelectView(idx)}
                            className={`${styles.viewsTabBtn} ${
                              isActive ? styles.viewsTabBtnActive : ""
                            }`}
                          >
                            {isActive && (
                              <motion.span
                                layoutId="viewsTabPill"
                                className={styles.viewsTabPill}
                                transition={
                                  prefersReducedMotion
                                    ? { duration: 0.01 }
                                    : { type: "spring", duration: 0.34, bounce: 0.14 }
                                }
                              />
                            )}
                            <span className={styles.viewsTabText}>
                              {view.title}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div ref={viewsDeckRef} className={styles.viewsDeck}>
                  {workbenchViews.map((view, idx) => (
                    <StackedViewCard
                      key={view.title}
                      view={view}
                      index={idx}
                      total={workbenchViews.length}
                      deckProgress={viewsDeckProgress}
                      disableStickyStack={disableScrollMotion}
                      prefersReducedMotion={Boolean(prefersReducedMotion)}
                    />
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* 4. Scroll Story — Step by Step */}
          <LandingScrollStory isLoggedIn={isLoggedIn} />

          {/* 5. Interactive Circuit Lab + Built-in Helpers + 50 Parts */}
          <section
            ref={devicesSectionRef}
            id="devices"
            className={styles.fogSection}
            onMouseLeave={() =>
              setLabFocus({
                mode: "idle",
                label: "",
              })
            }
          >
            <div className={styles.container}>
              <motion.div
                className={styles.sectionIntro}
                data-scroll-reveal=""
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={scrollViewport}
                transition={{ duration: 0.5, ease: EASE_EDITORIAL }}
              >
                <div className={styles.eyebrowBlock}>
                  <p className={styles.eyebrowLabel}>Interactive example</p>
                  <h2 className={styles.sectionHeading}>
                    Test the math live
                  </h2>
                  <p className={styles.eyebrowLead}>
                    Adjust voltage, swap the resistor, or flip the switch to see current, lens brightness, and safety limits respond.
                  </p>
                </div>
              </motion.div>

              <InteractiveCircuitLab
                focusMode={labFocus.mode}
                focusLabel={labFocus.label}
                isLoggedIn={isLoggedIn}
              />
            </div>

            <div className={`${styles.container} ${styles.specColumns}`}>
              <motion.div style={disableScrollMotion ? undefined : { y: devicesLeftY }}>
                <motion.div
                  data-scroll-reveal=""
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={scrollViewport}
                  transition={{ duration: 0.45, ease: EASE_EDITORIAL }}
                >
                  <p className={styles.eyebrowLabel}>Built-in helpers</p>
                  <h3 className={styles.columnHeading}>
                    What it does for you
                  </h3>
                </motion.div>
                <ul className={styles.specList}>
                  {engineCapabilities.map((item, idx) => {
                    const mode = CAPABILITY_FOCUS_MODES[idx] ?? "idle";
                    const isFocused = labFocus.mode === mode;
                    const activate = () =>
                      setLabFocus({
                        mode,
                        label: item.name,
                      });
                    const toggle = () =>
                      setLabFocus((prev) =>
                        prev.mode === mode
                          ? { mode: "idle", label: "" }
                          : { mode, label: item.name },
                      );
                    return renderSpecRow(item, idx, isFocused, activate, toggle);
                  })}
                </ul>
              </motion.div>

              <motion.div style={disableScrollMotion ? undefined : { y: devicesRightY }}>
                <motion.div
                  data-scroll-reveal=""
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={scrollViewport}
                  transition={{ duration: 0.45, delay: 0.06, ease: EASE_EDITORIAL }}
                >
                  <p className={styles.eyebrowLabel}>
                    {deviceCount} ready-to-use parts
                  </p>
                  <h3 className={styles.columnHeading}>
                    Everything in your toolkit
                  </h3>
                </motion.div>
                <ul className={styles.specList}>
                  {deviceGroups.map((group, idx) => {
                    const mode = CATEGORY_FOCUS_MODES[group.category] ?? "idle";
                    const isFocused = labFocus.mode === mode;
                    const tag = `${group.count} ${group.count === 1 ? "part" : "parts"}`;
                    const previewList = group.names.join(", ");
                    const activate = () =>
                      setLabFocus({
                        mode,
                        label: `${group.category} (${tag})`,
                      });
                    const toggle = () =>
                      setLabFocus((prev) =>
                        prev.mode === mode
                          ? { mode: "idle", label: "" }
                          : { mode, label: `${group.category} (${tag})` },
                      );
                    return renderSpecRow(
                      { name: group.category, tag, detail: previewList },
                      idx,
                      isFocused,
                      activate,
                      toggle,
                    );
                  })}
                </ul>
              </motion.div>
            </div>
          </section>

          {/* 6. Starter Circuits & Beginner Lessons */}
          <section
            ref={templatesSectionRef}
            id="templates"
            className={styles.editorialSection}
          >
            <div className={styles.container}>
              <motion.div
                className={styles.sectionIntro}
                data-scroll-reveal=""
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={scrollViewport}
                transition={{ duration: 0.5, ease: EASE_EDITORIAL }}
              >
                <div className={styles.eyebrowBlock}>
                  <p className={styles.eyebrowLabel}>Learn by doing</p>
                  <h2 className={styles.sectionHeading}>
                    Start from a working example
                  </h2>
                  <p className={styles.eyebrowLead}>
                    Open a pre-wired circuit to experiment right away, or walk through a short hands-on guide.
                  </p>
                </div>
              </motion.div>

              <div className={styles.specColumns}>
                <motion.div style={disableScrollMotion ? undefined : { y: templatesLeftY }}>
                  <div className={styles.columnHeaderRow}>
                    <div>
                      <p className={styles.eyebrowLabel}>Starter circuits</p>
                      <h3 className={styles.columnHeading}>
                        {templates.length} ready-to-try examples
                      </h3>
                    </div>
                    <Link href="/templates" prefetch={isLoggedIn ? undefined : false} className={styles.columnMoreLink}>
                      <span>All examples</span>
                      <ArrowRight size={14} strokeWidth={1.7} aria-hidden="true" />
                    </Link>
                  </div>
                  <ul className={styles.resourceCardList}>
                    {templates.map((template, idx) => (
                      <motion.li
                        key={template.id}
                        data-scroll-reveal=""
                        initial={{ opacity: 0, y: 10 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={scrollViewport}
                        transition={{
                          duration: 0.34,
                          delay: getStaggerDelay(idx),
                          ease: EASE_EDITORIAL,
                        }}
                      >
                        <Link
                          href="/templates"
                          prefetch={isLoggedIn ? undefined : false}
                          className={styles.resourceCard}
                        >
                          <div className={styles.resourceCardHeader}>
                            <span className={styles.specName}>
                              {template.title}
                            </span>
                            <span className={styles.specTag}>
                              {template.level}
                            </span>
                          </div>
                          <p className={styles.specDetail}>
                            {template.summary}
                          </p>
                          <div className={styles.resourceCardMeta}>
                            <span className={styles.resourceMetaText}>
                              {template.partCount} parts · {template.wireCount} wires
                            </span>
                            <ArrowUpRight
                              size={15}
                              strokeWidth={1.6}
                              className={styles.resourceArrow}
                              aria-hidden="true"
                            />
                          </div>
                        </Link>
                      </motion.li>
                    ))}
                  </ul>
                </motion.div>

                <motion.div style={disableScrollMotion ? undefined : { y: templatesRightY }}>
                  <div className={styles.columnHeaderRow}>
                    <div>
                      <p className={styles.eyebrowLabel}>Step-by-step guides</p>
                      <h3 className={styles.columnHeading}>
                        {lessons.length} beginner lessons
                      </h3>
                    </div>
                    <Link href="/electronics-tutorials" className={styles.columnMoreLink}>
                      <span>All lessons</span>
                      <ArrowRight size={14} strokeWidth={1.7} aria-hidden="true" />
                    </Link>
                  </div>
                  <ul className={styles.resourceCardList}>
                    {lessons.map((lesson, idx) => (
                      <motion.li
                        key={lesson.slug}
                        data-scroll-reveal=""
                        initial={{ opacity: 0, y: 10 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={scrollViewport}
                        transition={{
                          duration: 0.34,
                          delay: getStaggerDelay(idx),
                          ease: EASE_EDITORIAL,
                        }}
                      >
                        <Link
                          href={`/electronics-tutorials/${lesson.slug}`}
                          className={styles.resourceCard}
                        >
                          <div className={styles.resourceCardHeader}>
                            <span className={styles.specName}>{lesson.title}</span>
                            <span className={styles.specTag}>
                              {lesson.sectionCount} sections
                            </span>
                          </div>
                          <p className={styles.specDetail}>{lesson.summary}</p>
                          <div className={styles.resourceCardMeta}>
                            <span className={styles.resourceMetaText}>
                              Read guide
                            </span>
                            <ArrowUpRight
                              size={15}
                              strokeWidth={1.6}
                              className={styles.resourceArrow}
                              aria-hidden="true"
                            />
                          </div>
                        </Link>
                      </motion.li>
                    ))}
                  </ul>
                </motion.div>
              </div>
            </div>
          </section>
        </main>

        {/* 7. Footer — Deep Solder-Mask PCB Emerald */}
        <footer ref={footerRef} className={styles.footer}>
          <div className={styles.footerWhiteCap}>
            <div className={styles.footerCardInner}>
              <div className={styles.footerLeft}>
                <Link
                  href={isLoggedIn ? "/dashboard" : "/signup"}
                  className={`${styles.btn} ${styles.btnPrimary}`}
                >
                  <span>
                    {isLoggedIn ? "Open Workspace" : "Start Building Free"}
                  </span>
                  <ArrowRight size={15} strokeWidth={1.75} aria-hidden="true" />
                </Link>
                <nav className={styles.footerNav} aria-label="Footer navigation">
                  <a href="#views" className={styles.footerNavLink}>
                    Views
                  </a>
                  <a href="#engine" className={styles.footerNavLink}>
                    How it works
                  </a>
                  <a href="#devices" className={styles.footerNavLink}>
                    Parts
                  </a>
                  <Link href="/arduino-simulator" className={styles.footerNavLink}>Arduino simulator</Link>
                  <Link href="/breadboard-simulator" className={styles.footerNavLink}>Breadboard simulator</Link>
                  <Link href="/electronics-tutorials" className={styles.footerNavLink}>Electronics tutorials</Link>
                  <Link href="/circuit-design-software" className={styles.footerNavLink}>Circuit design software</Link>
                  <Link href="/logic-gate-simulator" className={styles.footerNavLink}>Logic gate simulator</Link>
                  <Link href="/schematic-editor" className={styles.footerNavLink}>Schematic editor</Link>
                  <a href="#templates" className={styles.footerNavLink}>
                    Examples
                  </a>
                </nav>
              </div>

              <div className={styles.footerRight}>
                <p className={styles.footerFinePrint}>
                  Build circuits with {deviceCount} everyday parts, test live
                  voltage and current, and export clean diagrams anytime.
                </p>
                <nav className={styles.legalFooterNav} aria-label="Legal and support">
                  <Link href="/about" className={styles.footerNavLink}>About Cirkit</Link>
                  {legalLinks.map((link) => (
                    <Link key={link.href} href={link.href} className={styles.footerNavLink}>{link.label}</Link>
                  ))}
                </nav>
              </div>
            </div>
          </div>

          <motion.div
            className={styles.footerWordmarkBand}
            style={
              disableScrollMotion
                ? undefined
                : {
                    y: footerWordmarkY,
                    scale: footerWordmarkScale,
                    opacity: footerWordmarkOpacity,
                  }
            }
          >
            <span
              className={styles.footerGiantWordmark}
              translate="no"
              aria-hidden="true"
            >
              {BRAND_NAME}
            </span>
          </motion.div>
        </footer>
      </div>
    </MotionConfig>
  );
}
