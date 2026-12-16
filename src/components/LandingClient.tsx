"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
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
import styles from "../app/landing.module.css";
import { HeroCircuitArtwork } from "./HeroCircuitArtwork";
import { LandingScrollStory } from "./LandingScrollStory";
import {
  LandingThreeCircuit,
  type ThreeCircuitFocus,
} from "./LandingThreeCircuit";

export interface LandingWorkbenchView {
  title: string;
  category: string;
  src: string;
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
const STAGGER_DELAYS = [0, 0.05, 0.09, 0.12, 0.15] as const;

function getStaggerDelay(index: number) {
  return STAGGER_DELAYS[Math.min(index, STAGGER_DELAYS.length - 1)];
}

const CAPABILITY_THREE_MODES: ThreeCircuitFocus[] = [
  "live",
  "wiring",
  "alert",
  "export",
];

const CATEGORY_THREE_MODES: Record<string, ThreeCircuitFocus> = {
  Basic: "basic",
  Output: "output",
  Power: "power",
  Input: "input",
  Instruments: "instruments",
};

const CARD_MAT_CLASSES = [
  styles.stackCardMat0,
  styles.stackCardMat1,
  styles.stackCardMat2,
  styles.stackCardMat3,
] as const;

const CARD_REST_TILTS = [-0.85, 0.85, -0.55, 0] as const;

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

  const restTilt = CARD_REST_TILTS[index % CARD_REST_TILTS.length];
  const enterScale = useTransform(enterProgress, [0, 1], [0.95, 1]);
  const enterOpacity = useTransform(enterProgress, [0, 0.45, 1], [0.35, 0.9, 1]);
  const enterRotateZ = useTransform(enterProgress, [0, 1], [restTilt, 0]);
  const innerImgScale = useTransform(enterProgress, [0, 1], [1.05, 1]);

  // Recede smoothly as subsequent cards stack on top
  const stackStart = index / Math.max(1, total - 1);
  const targetStackScale = 1 - (total - 1 - index) * 0.038;
  const stackScale = useTransform(
    deckProgress,
    [Math.min(0.95, stackStart), 1],
    [1, targetStackScale],
  );
  const stackRotateX = useTransform(
    deckProgress,
    [Math.min(0.95, stackStart), 1],
    [0, (total - 1 - index) * -0.7],
  );
  const stackScrimOpacity = useTransform(
    deckProgress,
    [Math.min(0.95, stackStart), 1],
    [0, (total - 1 - index) * 0.045],
  );

  const matClass = CARD_MAT_CLASSES[index % CARD_MAT_CLASSES.length];

  return (
    <div
      ref={cardRef}
      data-stack-card={index}
      className={styles.stackCardSlot}
      style={
        disableStickyStack
          ? undefined
          : {
              top: `${122 + index * 16}px`,
              zIndex: index + 1,
            }
      }
    >
      <motion.figure
        className={`${styles.stackCard} ${matClass}`}
        style={
          prefersReducedMotion
            ? undefined
            : disableStickyStack
              ? { scale: enterScale, opacity: enterOpacity }
              : {
                  scale: stackScale,
                  rotateX: stackRotateX,
                  rotateZ: enterRotateZ,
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

        <motion.div
          className={styles.stackCardMedia}
          style={
            prefersReducedMotion || disableStickyStack
              ? undefined
              : { scale: enterScale }
          }
        >
          <motion.div
            className={styles.stackCardImgWrap}
            style={prefersReducedMotion ? undefined : { scale: innerImgScale }}
          >
            <Image
              src={view.src}
              alt={view.alt}
              width={2880}
              height={1800}
              sizes="(max-width: 960px) 100vw, 1020px"
              className={styles.stackCardImage}
            />
          </motion.div>
        </motion.div>

        {disableStickyStack && (
          <figcaption className={styles.stackCardCompactCaption}>
            <span className={styles.specTag}>0{index + 1}</span>
            <span className={styles.stackCardCompactTitle}>{view.title}</span>
            <span className={styles.stackCardCompactDesc}>{view.category}</span>
          </figcaption>
        )}
      </motion.figure>
    </div>
  );
}

export function LandingClient({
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

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 960px)");
    const update = () => setIsCompact(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const [threeFocus, setThreeFocus] = useState<{
    mode: ThreeCircuitFocus;
    label: string;
  }>({
    mode: "idle",
    label: "Live board · Hover or tap any row below",
  });

  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 32,
    restDelta: 0.001,
  });

  const disableScrollMotion = Boolean(prefersReducedMotion || isCompact);

  // Hero dissolve as the 3D-tilted editor stage rises
  const { scrollYProgress: heroRaw } = useScroll({
    target: heroRef,
    offset: ["start start", "end start"],
  });
  const heroProgress = useSpring(heroRaw, { stiffness: 170, damping: 28, restDelta: 0.001 });
  const heroY = useTransform(heroProgress, [0, 1], [0, -40]);
  const heroScale = useTransform(heroProgress, [0, 1], [1, 0.965]);
  const heroOpacity = useTransform(heroProgress, [0, 0.85, 1], [1, 0.45, 0.2]);
  const heroArtY = useTransform(heroProgress, [0, 1], [0, -64]);
  const heroArtRotate = useTransform(heroProgress, [0, 1], [0, -2]);

  // Apple-style 3D perspective unfold on the #workbench editor image
  const { scrollYProgress: mediaRaw } = useScroll({
    target: mediaSectionRef,
    offset: ["start end", "end start"],
  });
  const mediaProgress = useSpring(mediaRaw, { stiffness: 150, damping: 26, restDelta: 0.001 });
  const mediaRotateX = useTransform(mediaProgress, [0, 0.34, 0.66, 1], [16, 0, 0, -5]);
  const mediaScale = useTransform(mediaProgress, [0, 0.34, 0.54, 0.72, 1], [0.85, 1, 1.02, 1, 0.955]);
  const mediaY = useTransform(mediaProgress, [0, 0.34, 0.66, 1], [48, 0, 0, -28]);
  const mediaOpacity = useTransform(mediaProgress, [0, 0.22, 0.78, 1], [0.55, 1, 1, 0.75]);
  const mediaSheenOpacity = useTransform(mediaProgress, [0.15, 0.42, 0.65], [0.15, 0.6, 0.15]);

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
  const [activeViewIndex, setActiveViewIndex] = useState(0);

  useMotionValueEvent(viewsDeckProgress, "change", (latest) => {
    const count = workbenchViews.length;
    if (count <= 1) return;
    const next = Math.min(
      count - 1,
      Math.max(0, Math.round(latest * (count - 1))),
    );
    setActiveViewIndex((prev) => (prev === next ? prev : next));
  });

  const handleSelectView = (idx: number) => {
    setActiveViewIndex(idx);
    const slot = viewsDeckRef.current?.querySelector<HTMLElement>(
      `[data-stack-card="${idx}"]`,
    );
    slot?.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "start",
    });
  };

  const activeView = workbenchViews[activeViewIndex] ?? workbenchViews[0];

  // Scroll-driven 3D circuit board orbit + column parallax for #devices
  const { scrollYProgress: devicesRaw } = useScroll({
    target: devicesSectionRef,
    offset: ["start end", "end start"],
  });
  const devicesProgress = useSpring(devicesRaw, { stiffness: 160, damping: 28, restDelta: 0.001 });
  const devicesLeftY = useTransform(devicesProgress, [0, 1], [18, -10]);
  const devicesRightY = useTransform(devicesProgress, [0, 1], [34, -18]);

  // Editorial column parallax for #templates
  const { scrollYProgress: templatesRaw } = useScroll({
    target: templatesSectionRef,
    offset: ["start end", "end start"],
  });
  const templatesProgress = useSpring(templatesRaw, { stiffness: 160, damping: 28, restDelta: 0.001 });
  const templatesLeftY = useTransform(templatesProgress, [0, 1], [18, -8]);
  const templatesRightY = useTransform(templatesProgress, [0, 1], [36, -14]);

  // Monumental footer wordmark parallax reveal
  const { scrollYProgress: footerRaw } = useScroll({
    target: footerRef,
    offset: ["start end", "end end"],
  });
  const footerProgress = useSpring(footerRaw, { stiffness: 160, damping: 28, restDelta: 0.001 });
  const footerWordmarkY = useTransform(footerProgress, [0.25, 1], [48, 0]);
  const footerWordmarkScale = useTransform(footerProgress, [0.25, 1], [0.92, 1]);
  const footerWordmarkOpacity = useTransform(footerProgress, [0.2, 0.85], [0.25, 1]);

  const scrollViewport = { once: true, amount: "some" } as const;

  return (
    <MotionConfig reducedMotion="user">
      <div className={styles.page}>
        <a href="#main-content" className={styles.skipLink}>
          Skip to content
        </a>

        <div className={styles.progressTrack} aria-hidden="true">
          <motion.div className={styles.progressBar} style={{ scaleX }} />
        </div>

        <header className={styles.nav}>
          <Link href="/" className={styles.wordmark} translate="no">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className={styles.wordmarkIcon}
            >
              <rect width="24" height="24" rx="5" fill="currentColor" />
              <circle cx="7" cy="12" r="2.2" stroke="#6EE7B7" strokeWidth="1.9" />
              <circle cx="17" cy="7.5" r="2.2" stroke="#6EE7B7" strokeWidth="1.9" />
              <circle cx="17" cy="16.5" r="2.2" stroke="#6EE7B7" strokeWidth="1.9" />
              <path
                d="M9.4 12H12.4L14.9 8.6M12.4 12L14.9 15.4"
                stroke="#6EE7B7"
                strokeWidth="1.9"
                strokeLinecap="round"
              />
            </svg>
            <span>Cirkit</span>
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
              <Link href="/dashboard" className={styles.navActionBtn}>
                Open Workspace
              </Link>
            ) : (
              <Link href="/login" className={styles.navActionBtn}>
                Sign In
              </Link>
            )}
          </div>
        </header>

        <main id="main-content">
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
                  <p className={styles.eyebrowLabel}>Online circuit builder</p>
                </div>

                <h1 className={styles.displayHeadline}>
                  <span className={styles.lineMask}>
                    <span className={`${styles.displayLine} ${styles.heroLineOne}`}>
                      Build &amp;
                    </span>
                  </span>
                  <span className={styles.lineMask}>
                    <span className={`${styles.displayLine} ${styles.heroLineTwo}`}>
                      Test Circuits
                    </span>
                  </span>
                </h1>

                <div className={styles.heroBottom}>
                  <p className={styles.heroSummary}>
                    Pick from {deviceCount} everyday electronics parts, connect them
                    with wires, and test if everything works before you build it in
                    real life.
                  </p>
                  <div className={styles.ghostActions}>
                    {isLoggedIn ? (
                      <>
                        <Link href="/dashboard" className={styles.ghostLink}>
                          <span>Open Workspace</span>
                          <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
                        </Link>
                        <Link href="/projects" className={styles.ghostLinkMuted}>
                          My Projects
                        </Link>
                      </>
                    ) : (
                      <>
                        <Link href="/signup" className={styles.ghostLink}>
                          <span>Create Free Account</span>
                          <ArrowRight size={16} strokeWidth={1.5} aria-hidden="true" />
                        </Link>
                        <Link href="/login" className={styles.ghostLinkMuted}>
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
                style={
                  disableScrollMotion
                    ? undefined
                    : { y: heroArtY, rotate: heroArtRotate }
                }
              >
                <div className={styles.heroVisualGlow} aria-hidden="true" />
                <div className={styles.heroVisualStage}>
                  <HeroCircuitArtwork />
                </div>
              </motion.div>
            </motion.div>
          </section>

          <section
            ref={mediaSectionRef}
            id="workbench"
            className={styles.mediaBlock}
            aria-label="Cirkit live circuit workspace"
          >
            <div className={styles.mediaSticky}>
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
                  src="/showcase/circuit-live.png"
                  alt="Cirkit workspace showing a live motor and LED circuit"
                  width={2880}
                  height={1800}
                  sizes="(max-width: 1496px) 100vw, 1400px"
                  priority
                  className={styles.mediaImage}
                />
              </motion.div>
            </div>
          </section>

          <section id="views" className={styles.viewsSection}>
            <div className={styles.container}>
              <motion.div
                className={styles.sectionIntro}
                initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 22 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={scrollViewport}
                transition={{ duration: 0.55, ease: EASE_EDITORIAL }}
              >
                <div className={styles.eyebrowBlock}>
                  <p className={styles.eyebrowLabel}>Inside the app</p>
                  <p className={styles.eyebrowLead}>
                    4 simple ways to view and check every circuit you save.
                  </p>
                </div>
              </motion.div>

              <div className={styles.viewsStage}>
                {/* {activeView && (
                  <div className={styles.viewsToolbar}>
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={activeView.title}
                        className={styles.viewsActiveCopy}
                        initial={
                          prefersReducedMotion
                            ? { opacity: 0 }
                            : { opacity: 0, y: 6 }
                        }
                        animate={{ opacity: 1, y: 0 }}
                        exit={
                          prefersReducedMotion
                            ? { opacity: 0 }
                            : { opacity: 0, y: -6 }
                        }
                        transition={{ duration: 0.22, ease: EASE_EDITORIAL }}
                      >
                        <span className={styles.viewsActiveNum}>
                          0{activeViewIndex + 1} / 0{workbenchViews.length}
                        </span>
                        <div className={styles.viewsActiveText}>
                          <span className={styles.viewsActiveTitle}>
                            {activeView.title}
                          </span>
                          <span className={styles.viewsActiveDesc}>
                            {activeView.category}
                          </span>
                        </div>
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
                            className={`${styles.viewsTabBtn} ${isActive ? styles.viewsTabBtnActive : ""}`}
                          >
                            <span className={styles.viewsTabNum}>
                              0{idx + 1}
                            </span>
                            <span>{view.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )} */}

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

          <LandingScrollStory isLoggedIn={isLoggedIn} />

          <section
            ref={devicesSectionRef}
            id="devices"
            className={styles.fogSection}
            onMouseLeave={() =>
              setThreeFocus({
                mode: "idle",
                label: "Live board · Hover or tap any row below",
              })
            }
          >
            <div className={styles.container}>
              <LandingThreeCircuit
                focusMode={threeFocus.mode}
                focusLabel={threeFocus.label}
                scrollProgress={disableScrollMotion ? undefined : devicesProgress}
              />
            </div>

            <div className={`${styles.container} ${styles.specColumns}`}>
              <motion.div style={disableScrollMotion ? undefined : { y: devicesLeftY }}>
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={scrollViewport}
                  transition={{ duration: 0.5, ease: EASE_EDITORIAL }}
                >
                  <p className={styles.eyebrowLabel}>Built-in helpers</p>
                  <h3 className={styles.columnHeading}>
                    What it does for you
                  </h3>
                </motion.div>
                <ul className={styles.specList}>
                  {engineCapabilities.map((item, idx) => {
                    const mode = CAPABILITY_THREE_MODES[idx] ?? "idle";
                    const isFocused = threeFocus.mode === mode;
                    const activate = () =>
                      setThreeFocus({ mode, label: item.name });
                    return (
                      <motion.li
                        key={item.name}
                        className={`${styles.specRow} ${styles.specRowInteractive} ${
                          isFocused ? styles.specRowFocused : ""
                        }`}
                        initial={{ opacity: 0, y: 10 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={scrollViewport}
                        transition={{
                          duration: 0.36,
                          delay: getStaggerDelay(idx),
                          ease: EASE_EDITORIAL,
                        }}
                      >
                        <button
                          type="button"
                          className={styles.specRowBtn}
                          onMouseEnter={activate}
                          onFocus={activate}
                          onClick={activate}
                          aria-pressed={isFocused}
                        >
                          <div className={styles.specRowHeader}>
                            <span className={styles.specName}>{item.name}</span>
                            <span className={styles.specTag}>{item.tag}</span>
                          </div>
                          <p className={styles.specDetail}>{item.detail}</p>
                        </button>
                      </motion.li>
                    );
                  })}
                </ul>
              </motion.div>

              <motion.div style={disableScrollMotion ? undefined : { y: devicesRightY }}>
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={scrollViewport}
                  transition={{ duration: 0.5, delay: 0.08, ease: EASE_EDITORIAL }}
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
                    const mode = CATEGORY_THREE_MODES[group.category] ?? "idle";
                    const isFocused = threeFocus.mode === mode;
                    const activate = () =>
                      setThreeFocus({
                        mode,
                        label: `${group.category} (${group.count} ${
                          group.count === 1 ? "part" : "parts"
                        })`,
                      });
                    return (
                      <motion.li
                        key={group.category}
                        className={`${styles.specRow} ${styles.specRowInteractive} ${
                          isFocused ? styles.specRowFocused : ""
                        }`}
                        initial={{ opacity: 0, y: 10 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={scrollViewport}
                        transition={{
                          duration: 0.36,
                          delay: getStaggerDelay(idx),
                          ease: EASE_EDITORIAL,
                        }}
                      >
                        <button
                          type="button"
                          className={styles.specRowBtn}
                          onMouseEnter={activate}
                          onFocus={activate}
                          onClick={activate}
                          aria-pressed={isFocused}
                        >
                          <div className={styles.specRowHeader}>
                            <span className={styles.specName}>{group.category}</span>
                            <span className={styles.specTag}>
                              {group.count} {group.count === 1 ? "part" : "parts"}
                            </span>
                          </div>
                          <p className={styles.specDetail}>
                            {group.names.join(", ")}
                          </p>
                        </button>
                      </motion.li>
                    );
                  })}
                </ul>
              </motion.div>
            </div>
          </section>

          <section ref={templatesSectionRef} id="templates" className={styles.editorialSection}>
            <div className={styles.container}>
              <div className={styles.specColumns}>
                <motion.div style={disableScrollMotion ? undefined : { y: templatesLeftY }}>
                  <motion.div
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={scrollViewport}
                    transition={{ duration: 0.5, ease: EASE_EDITORIAL }}
                  >
                    <p className={styles.eyebrowLabel}>Starter circuits</p>
                    <h3 className={styles.columnHeading}>
                      {templates.length} ready-to-try examples
                    </h3>
                  </motion.div>
                  <ul className={styles.specList}>
                    {templates.map((template, idx) => (
                      <motion.li
                        key={template.id}
                        className={styles.specRow}
                        initial={{ opacity: 0, y: 10 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={scrollViewport}
                        transition={{
                          duration: 0.36,
                          delay: getStaggerDelay(idx),
                          ease: EASE_EDITORIAL,
                        }}
                      >
                        <div className={styles.specRowHeader}>
                          <span className={styles.specName}>
                            {template.title}
                          </span>
                          <span className={styles.specTag}>
                            {template.level}
                          </span>
                        </div>
                        <p className={styles.specDetail}>
                          {template.summary} ({template.partCount} parts,{" "}
                          {template.wireCount} wires)
                        </p>
                      </motion.li>
                    ))}
                  </ul>
                </motion.div>

                <motion.div style={disableScrollMotion ? undefined : { y: templatesRightY }}>
                  <motion.div
                    initial={{ opacity: 0, y: 16 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={scrollViewport}
                    transition={{ duration: 0.5, delay: 0.08, ease: EASE_EDITORIAL }}
                  >
                    <p className={styles.eyebrowLabel}>Step-by-step guides</p>
                    <h3 className={styles.columnHeading}>
                      {lessons.length} beginner lessons
                    </h3>
                  </motion.div>
                  <ul className={styles.specList}>
                    {lessons.map((lesson, idx) => (
                      <motion.li
                        key={lesson.slug}
                        className={styles.specRow}
                        initial={{ opacity: 0, y: 10 }}
                        whileInView={{ opacity: 1, y: 0 }}
                        viewport={scrollViewport}
                        transition={{
                          duration: 0.36,
                          delay: getStaggerDelay(idx),
                          ease: EASE_EDITORIAL,
                        }}
                      >
                        <div className={styles.specRowHeader}>
                          <span className={styles.specName}>{lesson.title}</span>
                          <span className={styles.specTag}>
                            {lesson.sectionCount} sections
                          </span>
                        </div>
                        <p className={styles.specDetail}>{lesson.summary}</p>
                      </motion.li>
                    ))}
                  </ul>
                </motion.div>
              </div>

            </div>
          </section>
        </main>

        <footer ref={footerRef} className={styles.footer}>
          <div className={styles.footerWhiteCap}>
            <div className={styles.footerCardInner}>
              <div className={styles.footerLeft}>
                <Link
                  href={isLoggedIn ? "/dashboard" : "/signup"}
                  className={styles.footerPrimaryBtn}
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
              Cirkit
            </span>
          </motion.div>
        </footer>
      </div>
    </MotionConfig>
  );
}
