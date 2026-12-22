"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import dynamic from "next/dynamic";
import { ArrowUpRight, GripVertical } from "lucide-react";
import { ReactLenis, type LenisRef } from "lenis/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import { MotionPathPlugin } from "gsap/MotionPathPlugin";
import { useGSAP } from "@gsap/react";
import { BRAND_NAME } from "../lib/brand";
import { siteAssets } from "../lib/siteAssets";
import { LightsOutHero } from "./landing/LightsOutHero";
import { MagicSketchbook } from "./landing/MagicSketchbook";
import { FirstLightFinale } from "./landing/FirstLightFinale";
import { CategoryDoodleIcon, DoodleArrow } from "./landing/SketchDoodles";
import { CursorSparks } from "./landing/CursorSparks";
import { installGlobalButtonSfx } from "../utils/sfx";
import type { CircuitLabFocus } from "./InteractiveCircuitLab";
import styles from "../app/landing.module.css";

gsap.registerPlugin(ScrollTrigger, DrawSVGPlugin, MotionPathPlugin, useGSAP);

const InteractiveCircuitLab = dynamic(
  () =>
    import("./InteractiveCircuitLab").then((mod) => ({
      default: mod.InteractiveCircuitLab,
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
  heroArtwork?: React.ReactNode;
  isLoggedIn: boolean;
  userName: string | null;
  deviceCount: number;
  workbenchViews: LandingWorkbenchView[];
  engineCapabilities: LandingEngineCapability[];
  deviceGroups: LandingDeviceGroup[];
  templates: LandingTemplateSummary[];
  lessons: LandingLessonSummary[];
}

const COMIC_PANELS = [
  {
    num: "01",
    label: "Wire it",
    title: "Snap parts and wire pins",
    caption: "Drag resistors, LEDs, switches, and boards onto the grid. Click any pin to draw a wire.",
    img: "/landing/sketch/comic-wire.webp",
    alt: "Cirkit LED mascot connecting red and green jumper wires on a breadboard",
    bubble: "Red to plus",
    tilt: "-1.2deg",
  },
  {
    num: "02",
    label: "Code it",
    title: "Write Arduino, Pico, or ESP32 code",
    caption: "Edit sketches right beside your wiring without juggling physical USB cables.",
    img: "/landing/sketch/comic-code.webp",
    alt: "Cirkit LED mascot typing code on a tiny laptop connected to a microcontroller board",
    bubble: "digitalWrite(13, HIGH)",
    tilt: "1deg",
  },
  {
    num: "03",
    label: "Simulate",
    title: "See what the circuit does",
    caption: "Run the simulation, check meters and warnings, and export a clean diagram.",
    img: "/landing/sketch/comic-light.webp",
    alt: "Cirkit LED mascot cheering as a breadboard LED lights up bright green",
    bubble: "It lights up",
    tilt: "-0.8deg",
  },
] as const;

const SPOT_DRAWINGS = [
  "/landing/sketch/spot-led.webp",
  "/landing/sketch/spot-divider.webp",
  "/landing/sketch/spot-pot.webp",
] as const;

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
  const pageRef = useRef<HTMLDivElement>(null);
  const lenisRef = useRef<LenisRef>(null);
  const signatureWireRef = useRef<SVGPathElement>(null);
  const signatureSparkRef = useRef<SVGCircleElement>(null);
  const workbenchWrapRef = useRef<HTMLDivElement>(null);
  const workbenchImgRef = useRef<HTMLDivElement>(null);
  const viewsSectionRef = useRef<HTMLElement>(null);
  const bookPinRef = useRef<HTMLDivElement>(null);
  const bookTriggerRef = useRef<ScrollTrigger | null>(null);
  const finaleRef = useRef<HTMLElement>(null);
  const daylightRef = useRef<HTMLDivElement>(null);
  const lastWireRef = useRef<SVGPathElement>(null);
  const lastSparkRef = useRef<SVGCircleElement>(null);

  useEffect(() => installGlobalButtonSfx(), []);

  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const [isCompact, setIsCompact] = useState(false);
  const [activeViewIdx, setActiveViewIdx] = useState(0);
  const [firstLightLit, setFirstLightLit] = useState(false);
  const [wireGeometry, setWireGeometry] = useState<{ w: number; h: number; d: string } | null>(null);
  const [labFocus, setLabFocus] = useState<{ mode: CircuitLabFocus; label: string }>({
    mode: "idle",
    label: "",
  });
  const [activePartCategory, setActivePartCategory] = useState<string | null>(null);
  const [dragOffsets, setDragOffsets] = useState<Record<string, { x: number; y: number }>>({});
  const dragStateRef = useRef<{
    id: string;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  useEffect(() => {
    const motionMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const compactMq = window.matchMedia("(max-width: 960px)");
    const sync = () => {
      setPrefersReducedMotion(motionMq.matches);
      setIsCompact(compactMq.matches);
    };
    sync();
    motionMq.addEventListener("change", sync);
    compactMq.addEventListener("change", sync);
    return () => {
      motionMq.removeEventListener("change", sync);
      compactMq.removeEventListener("change", sync);
    };
  }, []);

  // Compute full-page meandering S-curve wire ONCE per viewport width (NO ResizeObserver
  // on pageRef, so ScrollTrigger pin-spacers can NEVER trigger a height feedback loop).
  const lastWidthRef = useRef<number>(0);
  useEffect(() => {
    const computeWire = (force = false) => {
      const pageEl = pageRef.current;
      if (!pageEl) return;
      const w = pageEl.clientWidth;
      if (!force && Math.abs(w - lastWidthRef.current) < 4) return;
      lastWidthRef.current = w;

      const h = Math.max(pageEl.offsetHeight, pageEl.scrollHeight);
      if (w < 320 || h < 400) return;

      const pageTop = pageEl.getBoundingClientRect().top + window.scrollY;
      const anchorY = (id: string, fallbackPct: number) => {
        const el = document.getElementById(id);
        if (!el) return h * fallbackPct;
        return Math.max(120, Math.min(h - 80, el.getBoundingClientRect().top + window.scrollY - pageTop));
      };

      const padX = w > 960 ? Math.max(42, w * 0.048) : 16;
      const leftX = padX;
      const rightX = w - padX;
      const centerX = w * 0.5;

      const yWb = anchorY("workbench", 0.12);
      const yViews = anchorY("views", 0.28);
      const yComic = anchorY("how-it-works", 0.5);
      const yTry = anchorY("try-it", 0.64);
      const yParts = anchorY("parts", 0.77);
      const yExamples = anchorY("examples", 0.88);
      const yFinale = anchorY("first-light", 0.95);

      // Build waypoints that alternate cleanly left -> right -> left -> right
      // with extra mid-waypoints across tall pinned spans so every arc stays lush and curved.
      const waypoints: Array<[number, number]> = [
        [w > 960 ? w * 0.72 : w * 0.65, Math.max(40, yWb + 8)],
        [leftX, yWb + 150],
        [rightX, yViews + 140],
        [leftX, (yViews + yComic) * 0.52],
        [rightX, yComic - 20],
        [leftX, yComic + 240],
        [rightX, yTry + 180],
        [leftX, yParts + 160],
        [rightX, yExamples + 150],
        [centerX, Math.min(h - 44, yFinale + 18)],
      ];

      // Convert waypoints into a C1-continuous smooth Catmull-Rom -> Cubic Bezier path
      // so there are zero flat diagonals or awkward kinks anywhere on the page.
      const tension = 0.28;
      let d = `M ${waypoints[0][0].toFixed(1)} ${waypoints[0][1].toFixed(1)}`;
      for (let i = 0; i < waypoints.length - 1; i++) {
        const p0 = waypoints[Math.max(0, i - 1)];
        const p1 = waypoints[i];
        const p2 = waypoints[i + 1];
        const p3 = waypoints[Math.min(waypoints.length - 1, i + 2)];

        const cp1x = p1[0] + (p2[0] - p0[0]) * tension;
        const cp1y = p1[1] + (p2[1] - p0[1]) * tension;
        const cp2x = p2[0] - (p3[0] - p1[0]) * tension;
        const cp2y = p2[1] - (p3[1] - p1[1]) * tension;

        d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
      }

      setWireGeometry({ w, h, d });
    };

    const timer = window.setTimeout(() => computeWire(true), 120);
    const onResize = () => computeWire(false);
    document.fonts?.ready?.then(() => computeWire(true)).catch(() => {});
    window.addEventListener("resize", onResize);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("resize", onResize);
    };
  }, []);

  // Refresh ScrollTrigger after fonts and images finish loading
  useEffect(() => {
    let cancelled = false;
    const refresh = () => {
      if (!cancelled) ScrollTrigger.refresh();
    };
    document.fonts?.ready?.then(refresh).catch(() => {});
    const onLoad = () => refresh();
    window.addEventListener("load", onLoad);
    return () => {
      cancelled = true;
      window.removeEventListener("load", onLoad);
    };
  }, []);

  // Single rAF loop syncing Lenis and GSAP ScrollTrigger
  useEffect(() => {
    if (prefersReducedMotion) {
      setFirstLightLit(true);
      return;
    }

    const update = (time: number) => {
      lenisRef.current?.lenis?.raf(time * 1000);
    };
    gsap.ticker.add(update);
    gsap.ticker.lagSmoothing(0);

    const lenisInstance = lenisRef.current?.lenis;
    if (lenisInstance) {
      lenisInstance.on("scroll", ScrollTrigger.update);
    }

    return () => {
      if (lenisInstance) {
        lenisInstance.off("scroll", ScrollTrigger.update);
      }
      gsap.ticker.remove(update);
    };
  }, [prefersReducedMotion]);

  // 1) Isolated GSAP hook ONLY for the weaving wire (never resets Chapter 3 pins!)
  useGSAP(
    () => {
      if (prefersReducedMotion || !wireGeometry) return;
      const wire = signatureWireRef.current;
      const spark = signatureSparkRef.current;
      if (!wire || !pageRef.current) return;

      gsap.fromTo(
        wire,
        { drawSVG: "0%" },
        {
          drawSVG: "100%",
          ease: "none",
          scrollTrigger: {
            trigger: pageRef.current,
            start: "top top",
            end: "bottom bottom",
            scrub: 0.3,
          },
        },
      );
      if (spark) {
        gsap.to(spark, {
          motionPath: {
            path: wire,
            align: wire,
            alignOrigin: [0.5, 0.5],
          },
          ease: "none",
          scrollTrigger: {
            trigger: pageRef.current,
            start: "top top",
            end: "bottom bottom",
            scrub: 0.3,
          },
        });
      }
    },
    { scope: pageRef, dependencies: [prefersReducedMotion, wireGeometry?.d] },
  );

  // 2) Core scene ScrollTriggers (Chapter 3 Magic Sketchbook pin, Workbench, Finale, Reveals)
  useGSAP(
    () => {
      if (prefersReducedMotion) {
        setFirstLightLit(true);
        return;
      }

      const mm = gsap.matchMedia();

      // Scene 8: Closing the last wire gap -> Blink lights up & desk turns to daylight
      mm.add("all", () => {
        if (finaleRef.current) {
          const tl = gsap.timeline({
            scrollTrigger: {
              trigger: finaleRef.current,
              start: "top 86%",
              end: "top 24%",
              scrub: 0.35,
              onUpdate: (self) => {
                setFirstLightLit(self.progress > 0.62);
              },
            },
          });

          if (lastWireRef.current) {
            tl.fromTo(
              lastWireRef.current,
              { drawSVG: "0%" },
              { drawSVG: "100%", ease: "none", duration: 0.7 },
              0,
            );
          }
          if (lastSparkRef.current && lastWireRef.current) {
            tl.to(
              lastSparkRef.current,
              {
                motionPath: {
                  path: lastWireRef.current,
                  align: lastWireRef.current,
                  alignOrigin: [0.5, 0.5],
                },
                ease: "none",
                duration: 0.7,
              },
              0,
            );
          }
          if (daylightRef.current) {
            tl.fromTo(
              daylightRef.current,
              { opacity: 0, scale: 0.65 },
              { opacity: 1, scale: 1, ease: "power1.out", duration: 0.55 },
              0.45,
            );
          }
        }
      });

      // Desktop-only scroll motion (mobile uses simple vertical sections)
      mm.add("(min-width: 961px)", () => {
        if (workbenchWrapRef.current && workbenchImgRef.current) {
          gsap.fromTo(
            workbenchWrapRef.current,
            { scale: 0.92, rotate: -1 },
            {
              scale: 1,
              rotate: 0,
              ease: "none",
              scrollTrigger: {
                trigger: workbenchWrapRef.current,
                start: "top 88%",
                end: "center 45%",
                scrub: 0.4,
              },
            },
          );
          gsap.fromTo(
            workbenchImgRef.current,
            { scale: 1.1 },
            {
              scale: 1,
              ease: "none",
              scrollTrigger: {
                trigger: workbenchWrapRef.current,
                start: "top 88%",
                end: "center 45%",
                scrub: 0.4,
              },
            },
          );
        }

        // Scene 3: Magic Sketchbook pinned 3D page-turn flip (isolated from wire re-renders!)
        if (viewsSectionRef.current && bookPinRef.current) {
          const sheets = gsap.utils.toArray<HTMLElement>("[data-flip-page]");
          const shadows = gsap.utils.toArray<HTMLElement>("[data-flip-shadow]");
          const progressBar = bookPinRef.current.querySelector<HTMLElement>("[data-book-progress]");
          const totalFlips = Math.max(1, sheets.length - 1);

          // Ensure crisp initial state before pinning starts
          sheets.forEach((sheet, idx) => {
            gsap.set(sheet, {
              rotateY: 0,
              skewY: 0,
              opacity: 1,
              scale: idx === 0 ? 1 : 0.96,
              y: idx === 0 ? 0 : 12,
              transformOrigin: "left center",
            });
          });

          const bookTl = gsap.timeline({
            scrollTrigger: {
              trigger: viewsSectionRef.current,
              start: "top 72px",
              end: "+=135%",
              pin: true,
              scrub: 0.35,
              invalidateOnRefresh: true,
              onUpdate: (self) => {
                const p = self.progress;
                const idx = p < 0.28 ? 0 : p < 0.6 ? 1 : p < 0.88 ? 2 : 3;
                setActiveViewIdx((prev) => (prev === idx ? prev : idx));
                if (progressBar) {
                  progressBar.style.transform = `scaleX(${Math.max(0.06, p)})`;
                }
              },
            },
          });

          bookTriggerRef.current = bookTl.scrollTrigger ?? null;

          // Build clean sequential flips with small rest beats so every page reads clearly
          sheets.forEach((sheet, idx) => {
            if (idx >= totalFlips) return;
            const startAt = idx * 1.05 + 0.08;
            bookTl.to(
              sheet,
              {
                rotateY: -96,
                skewY: -3.2,
                ease: "power2.inOut",
                duration: 0.92,
              },
              startAt,
            );
            bookTl.to(
              sheet,
              {
                opacity: 0,
                ease: "power1.in",
                duration: 0.28,
              },
              startAt + 0.64,
            );
            const shadow = shadows[idx];
            if (shadow) {
              bookTl.fromTo(
                shadow,
                { opacity: 0 },
                { opacity: 0.5, ease: "power1.inOut", duration: 0.72 },
                startAt,
              );
            }
            const nextSheet = sheets[idx + 1];
            if (nextSheet) {
              bookTl.to(
                nextSheet,
                { scale: 1, y: 0, ease: "power2.out", duration: 0.75 },
                startAt + 0.2,
              );
            }
          });
        }

        gsap.utils.toArray<HTMLElement>("[data-sketch-reveal]").forEach((el, idx) => {
          gsap.fromTo(
            el,
            { y: 24, opacity: 0, rotate: idx % 2 === 0 ? -1.5 : 1.5 },
            {
              y: 0,
              opacity: 1,
              rotate: 0,
              duration: 0.55,
              ease: "back.out(1.2)",
              scrollTrigger: {
                trigger: el,
                start: "top 88%",
                once: true,
              },
            },
          );
        });

        gsap.utils.toArray<HTMLElement>("[data-parallax-speed]").forEach((el) => {
          const speed = Number(el.dataset.parallaxSpeed ?? 16);
          gsap.fromTo(
            el,
            { y: speed },
            {
              y: -speed,
              ease: "none",
              scrollTrigger: {
                trigger: el,
                start: "top bottom",
                end: "bottom top",
                scrub: 0.5,
              },
            },
          );
        });
      });

      return () => mm.revert();
    },
    { scope: pageRef, dependencies: [prefersReducedMotion] },
  );

  // Pointer drag handlers for playful Parts Drawer chips
  const handleChipPointerDown = (id: string, e: React.PointerEvent<HTMLButtonElement>) => {
    if (isCompact) return;
    const current = dragOffsets[id] ?? { x: 0, y: 0 };
    dragStateRef.current = {
      id,
      startX: e.clientX,
      startY: e.clientY,
      origX: current.x,
      origY: current.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleChipPointerMove = (id: string, e: React.PointerEvent<HTMLButtonElement>) => {
    const state = dragStateRef.current;
    if (!state || state.id !== id) return;
    const dx = Math.max(-42, Math.min(42, e.clientX - state.startX));
    const dy = Math.max(-28, Math.min(28, e.clientY - state.startY));
    setDragOffsets((prev) => ({
      ...prev,
      [id]: { x: state.origX + dx * 0.45, y: state.origY + dy * 0.45 },
    }));
  };

  const handleChipPointerUp = (id: string) => {
    if (dragStateRef.current?.id === id) {
      dragStateRef.current = null;
      // Spring back home gently so the drawer stays tidy
      setDragOffsets((prev) => ({ ...prev, [id]: { x: 0, y: 0 } }));
    }
  };

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (!prefersReducedMotion && lenisRef.current?.lenis) {
      lenisRef.current.lenis.scrollTo(el, { offset: -72 });
    } else {
      el.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth" });
    }
  };

  const content = (
    <div ref={pageRef} className={styles.page}>
      <noscript>
        <style>{`.${styles.page} [data-sketch-reveal] { opacity: 1 !important; transform: none !important; }`}</style>
      </noscript>
      <CursorSparks disabled={prefersReducedMotion || isCompact} />

      <a href="#main-content" className={styles.skipLink}>
        Skip to content
      </a>

      {/* Signature full-page weaving wire (desktop only so mobile copy stays clean) */}
      {/* {wireGeometry && !isCompact && (
        <svg
          width={wireGeometry.w}
          height={wireGeometry.h}
          viewBox={`0 0 ${wireGeometry.w} ${wireGeometry.h}`}
          className={styles.fullPageWireSvg}
          aria-hidden="true"
        >
          <path
            d={wireGeometry.d}
            fill="none"
            stroke="rgba(11, 46, 34, 0.14)"
            strokeWidth={isCompact ? 3.5 : 5}
            strokeLinecap="round"
            strokeDasharray="10 12"
          />
          <path
            ref={signatureWireRef}
            d={wireGeometry.d}
            fill="none"
            stroke="#16a34a"
            strokeWidth={isCompact ? 3.5 : 5.5}
            strokeLinecap="round"
            className={prefersReducedMotion ? undefined : styles.signatureWireLive}
          />
          {!prefersReducedMotion && (
            <circle
              ref={signatureSparkRef}
              r={isCompact ? 6 : 8}
              fill="#facc15"
              stroke="#0b2e22"
              strokeWidth="2.5"
              className={styles.signatureSpark}
            />
          )}
        </svg>
      )} */}

      {/* Sketchy sticky navigation */}
      <header className={styles.nav}>
        <Link href="/" className={styles.wordmark} translate="no">
          <Image
            src={siteAssets.brand.mark}
            width={24}
            height={24}
            alt=""
            priority
            className={styles.wordmarkIcon}
          />
          <span>{BRAND_NAME}</span>
        </Link>

        <nav className={styles.navLinks} aria-label="Primary navigation">
          <a
            href="#views"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection("views");
            }}
            className={styles.navLink}
          >
            Views
          </a>
          <a
            href="#how-it-works"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection("how-it-works");
            }}
            className={styles.navLink}
          >
            How it works
          </a>
          <a
            href="#try-it"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection("try-it");
            }}
            className={styles.navLink}
          >
            Try it
          </a>
          <a
            href="#parts"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection("parts");
            }}
            className={styles.navLink}
          >
            Parts
          </a>
          <a
            href="#examples"
            onClick={(e) => {
              e.preventDefault();
              scrollToSection("examples");
            }}
            className={styles.navLink}
          >
            Examples
          </a>
        </nav>

        <div className={styles.navRight}>
          {isLoggedIn ? (
            <Link href="/dashboard" className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}>
              Open Workspace
            </Link>
          ) : (
            <Link href="/signup" className={`${styles.btn} ${styles.btnPrimary} ${styles.btnSm}`}>
              Create Free Account
            </Link>
          )}
        </div>
      </header>

      <main id="main-content">
        {/* 1. SCENE 1: LIGHTS OUT (Midnight desk, swinging lamp, Blink waking) */}
        <LightsOutHero
          isLoggedIn={isLoggedIn}
          userName={userName}
          deviceCount={deviceCount}
          reducedMotion={prefersReducedMotion}
        />

        {/* 2. WORKBENCH (Tightly cropped real screenshot — no cluttered backdrop) */}
        <section
          id="workbench"
          className={styles.workbenchSection}
          aria-label={`${BRAND_NAME} real circuit workbench screenshot`}
        >
          <div className={styles.container}>
            <div className={styles.sectionHeader} data-sketch-reveal="">
              <p className={styles.sectionKicker}>Workbench</p>
              <h2 className={styles.sectionHeading}>
                Your desk, minus the dropped resistors
              </h2>
              <p className={styles.sectionLead}>
                The real {BRAND_NAME} editor measuring a 10 V voltage divider in the browser.
              </p>
            </div>

            <div className={styles.workbenchStage}>
              <div ref={workbenchWrapRef} className={styles.workbenchFrame}>
                <span className={styles.tapeTopLeft} aria-hidden="true" />
                <span className={styles.tapeTopRight} aria-hidden="true" />

                <div className={styles.calloutLeft} aria-hidden="true">
                  <span className={styles.calloutText}>live meters</span>
                  <DoodleArrow direction="down-right" className={styles.calloutArrow} />
                </div>
                <div className={styles.calloutRight} aria-hidden="true">
                  <span className={styles.calloutText}>routed wires</span>
                  <DoodleArrow direction="down-left" className={styles.calloutArrow} />
                </div>

                <div ref={workbenchImgRef} className={styles.workbenchMedia}>
                  <Image
                    {...siteAssets.showcase.circuitLive}
                    alt={`${BRAND_NAME} live workspace measuring a 10 V voltage divider circuit with a multimeter`}
                    sizes="(max-width: 960px) 100vw, 1080px"
                    loading="lazy"
                    className={styles.workbenchScreenshot}
                  />
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 3. SCENE 3: MAGIC SKETCHBOOK (Pinned 3D page-turn flip!) */}
        <MagicSketchbook
          views={workbenchViews}
          activeIndex={activeViewIdx}
          onSelectView={(idx) => {
            setActiveViewIdx(idx);
            if (!prefersReducedMotion && !isCompact && bookTriggerRef.current) {
              const st = bookTriggerRef.current;
              const stops = [0.01, 0.35, 0.7, 0.99];
              const targetY = st.start + (st.end - st.start) * (stops[idx] ?? 0);
              if (lenisRef.current?.lenis) {
                lenisRef.current.lenis.scrollTo(targetY);
              } else {
                window.scrollTo({ top: targetY, behavior: "smooth" });
              }
              return;
            }
            const target = document.getElementById(`sketch-view-${idx}`);
            target?.scrollIntoView({
              behavior: prefersReducedMotion ? "auto" : "smooth",
              block: "center",
            });
          }}
          sectionRef={viewsSectionRef}
          pinWrapRef={bookPinRef}
          reducedMotion={prefersReducedMotion}
          isCompact={isCompact}
        />

        {/* 4. HOW IT WORKS (3-panel comic strip + calm hairline helpers strip) */}
        <section id="how-it-works" className={styles.comicSection}>
          <div className={styles.container}>
            <div className={styles.sectionHeader} data-sketch-reveal="">
              <p className={styles.sectionKicker}>How it works</p>
              <h2 className={styles.sectionHeading}>
                Wire, code, and test in three steps
              </h2>
            </div>

            <div className={styles.comicStrip}>
              {COMIC_PANELS.map((panel, idx) => (
                <article
                  key={panel.num}
                  data-sketch-reveal=""
                  className={styles.comicPanel}
                  style={isCompact ? undefined : { ["--panel-tilt" as string]: panel.tilt }}
                >
                  <div className={styles.comicPanelTop}>
                    <span className={styles.comicBadge}>{panel.num}</span>
                    <span className={styles.comicLabel}>{panel.label}</span>
                  </div>

                  <div className={styles.comicArtFrame}>
                    <span className={styles.comicBubble}>{panel.bubble}</span>
                    <Image
                      src={panel.img}
                      alt={panel.alt}
                      width={640}
                      height={480}
                      sizes="(max-width: 960px) 100vw, 33vw"
                      loading="lazy"
                      className={styles.comicImg}
                    />
                  </div>

                  <h3 className={styles.comicTitle}>{panel.title}</h3>
                  <p className={styles.comicDesc}>{panel.caption}</p>

                  {idx < COMIC_PANELS.length - 1 && (
                    <DoodleArrow
                      direction="right"
                      className={styles.comicConnectorArrow}
                      color="#0B2E22"
                    />
                  )}
                </article>
              ))}
            </div>

            {/* Quiet hairline helper list — no duplicate yellow card boxes */}
            <ul className={styles.helpersStrip} aria-label="Built-in helpers">
              {engineCapabilities.map((item) => (
                <li key={item.name} className={styles.helperStripItem}>
                  <span className={styles.helperStripTag}>{item.tag}</span>
                  <strong className={styles.helperName}>{item.name}</strong>
                  <span className={styles.helperDetail}>{item.detail}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* 5. TRY IT (Interactive Circuit Lab with cartoon smoke puff) */}
        <section
          id="try-it"
          className={styles.labSection}
          onMouseLeave={() => setLabFocus({ mode: "idle", label: "" })}
        >
          <div className={styles.container}>
            <div className={styles.sectionHeader} data-sketch-reveal="">
              <p className={styles.sectionKicker}>Try it live</p>
              <h2 className={styles.sectionHeading}>
                Turn up the voltage and see what the LED does
              </h2>
              <p className={styles.sectionLead}>
                Try 12 V with a 100 Ω resistor to see the overcurrent warning and smoke cloud, then hit Reset.
              </p>
            </div>

            <div className={styles.labSketchFrame}>
              <InteractiveCircuitLab
                focusMode={labFocus.mode}
                focusLabel={labFocus.label}
                isLoggedIn={isLoggedIn}
                reducedMotion={prefersReducedMotion}
              />
            </div>
          </div>
        </section>

        {/* 6. PARTS DRAWER (Content-shaped grid — wide for large categories, compact for small) */}
        <section id="parts" className={styles.partsSection}>
          <div className={styles.container}>
            <div className={styles.sectionHeader} data-sketch-reveal="">
              <p className={styles.sectionKicker}>Parts</p>
              <h2 className={styles.sectionHeading}>
                {deviceCount} real parts, sorted by what they do
              </h2>
              <p className={styles.sectionLead}>
                Pick a category to highlight it in the lab above, or give a drawer card a tug.
              </p>
            </div>

            <div className={styles.drawerGrid}>
              {deviceGroups.map((group) => {
                const offset = dragOffsets[group.category] ?? { x: 0, y: 0 };
                const isSelected = activePartCategory === group.category;
                const mode = CATEGORY_FOCUS_MODES[group.category] ?? "idle";
                const isWide = group.count >= 6;
                return (
                  <button
                    key={group.category}
                    type="button"
                    aria-pressed={isSelected}
                    onPointerDown={(e) => handleChipPointerDown(group.category, e)}
                    onPointerMove={(e) => handleChipPointerMove(group.category, e)}
                    onPointerUp={() => handleChipPointerUp(group.category)}
                    onPointerCancel={() => handleChipPointerUp(group.category)}
                    onClick={() => {
                      setActivePartCategory(isSelected ? null : group.category);
                      setLabFocus({
                        mode: isSelected ? "idle" : mode,
                        label: isSelected ? "" : `${group.category} (${group.count})`,
                      });
                    }}
                    className={`${styles.drawerCard} ${isWide ? styles.drawerCardWide : ""} ${
                      isSelected ? styles.drawerCardActive : ""
                    }`}
                    style={
                      offset.x !== 0 || offset.y !== 0
                        ? { transform: `translate(${offset.x}px, ${offset.y}px)` }
                        : undefined
                    }
                  >
                    <div className={styles.drawerCardTop}>
                      <CategoryDoodleIcon category={group.category} />
                      <span className={styles.drawerCountPlain}>
                        {group.count} {group.count === 1 ? "part" : "parts"}
                      </span>
                      <GripVertical
                        size={14}
                        className={styles.drawerGrip}
                        aria-hidden="true"
                      />
                    </div>
                    <h3 className={styles.drawerTitle}>{group.category}</h3>
                    <p className={styles.drawerList}>{group.names.join(", ")}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* 7. EXAMPLES & LESSONS (Illustrated template cards + hairline numbered lesson list) */}
        <section id="examples" className={styles.notebookSection}>
          <div className={styles.container}>
            <div className={styles.sectionHeader} data-sketch-reveal="">
              <p className={styles.sectionKicker}>Examples and lessons</p>
              <h2 className={styles.sectionHeading}>
                Open a pre-wired circuit or read a short guide
              </h2>
            </div>

            <div className={styles.notebookColumns}>
              <div className={styles.notebookCol}>
                <div className={styles.notebookColHead}>
                  <h3 className={styles.notebookColTitle}>
                    {templates.length} starter circuits
                  </h3>
                  <Link
                    href="/templates"
                    prefetch={isLoggedIn ? undefined : false}
                    className={styles.notebookMoreLink}
                  >
                    All templates
                  </Link>
                </div>

                <ul className={styles.notebookList}>
                  {templates.map((template, idx) => (
                    <li key={template.id}>
                      <Link
                        href="/templates"
                        prefetch={isLoggedIn ? undefined : false}
                        className={styles.notebookCard}
                      >
                        <div className={styles.notebookSpotWrap}>
                          <Image
                            src={SPOT_DRAWINGS[idx % SPOT_DRAWINGS.length]}
                            alt=""
                            width={84}
                            height={84}
                            loading="lazy"
                            className={styles.notebookSpotImg}
                          />
                        </div>
                        <div className={styles.notebookCardBody}>
                          <div className={styles.notebookCardMeta}>
                            <span className={styles.notebookMetaPlain}>
                              {template.level} — {template.partCount} parts, {template.wireCount} wires
                            </span>
                          </div>
                          <h4 className={styles.notebookCardTitle}>{template.title}</h4>
                          <p className={styles.notebookCardDesc}>{template.summary}</p>
                        </div>
                        <ArrowUpRight size={17} className={styles.notebookArrow} aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>

              <div className={styles.notebookCol}>
                <div className={styles.notebookColHead}>
                  <h3 className={styles.notebookColTitle}>
                    {lessons.length} beginner lessons
                  </h3>
                  <Link href="/electronics-tutorials" className={styles.notebookMoreLink}>
                    All lessons
                  </Link>
                </div>

                <ol className={styles.lessonIndexList}>
                  {lessons.map((lesson, idx) => (
                    <li key={lesson.slug} className={styles.lessonIndexItem}>
                      <Link
                        href={`/electronics-tutorials/${lesson.slug}`}
                        className={styles.lessonIndexLink}
                      >
                        <span className={styles.lessonIndexNum}>0{idx + 1}</span>
                        <div className={styles.notebookCardBody}>
                          <span className={styles.notebookMetaPlain}>
                            {lesson.sectionCount} sections
                          </span>
                          <h4 className={styles.lessonIndexTitle}>{lesson.title}</h4>
                          <p className={styles.notebookCardDesc}>{lesson.summary}</p>
                        </div>
                        <ArrowUpRight size={17} className={styles.notebookArrow} aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* 8. SCENE 8: FIRST LIGHT (Wire closes gap -> daylight blooms -> Blink shines!) */}
      <FirstLightFinale
        isLoggedIn={isLoggedIn}
        deviceCount={deviceCount}
        finaleRef={finaleRef}
        daylightRef={daylightRef}
        lastWireRef={lastWireRef}
        lastSparkRef={lastSparkRef}
        firstLightLit={firstLightLit}
      />
    </div>
  );

  if (prefersReducedMotion) {
    return content;
  }

  return (
    <ReactLenis
      ref={lenisRef}
      root
      options={{ autoRaf: false, lerp: 0.1, smoothWheel: true }}
    >
      {content}
    </ReactLenis>
  );
}
