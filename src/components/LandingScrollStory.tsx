"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
} from "motion/react";
import styles from "../app/landing.module.css";
import { BRAND_NAME } from "../lib/brand";
import { siteAssets } from "../lib/siteAssets";

interface LandingScrollStoryProps {
  isLoggedIn: boolean;
}

interface StoryStep {
  id: string;
  step: string;
  title: string;
  description: string;
  ctaLabel: string;
  ctaHref: string;
  startFrame: number;
}

interface BuildFrame {
  src: string;
  alt: string;
  stepIndex: number;
  caption: string;
}

const BUILD_FRAMES: BuildFrame[] = [
  {
    src: siteAssets.showcase.build[0],
    alt: `${BRAND_NAME} editor showing a 5 V power supply placed on the circuit grid`,
    stepIndex: 0,
    caption: "Place a power supply from the parts library onto the grid",
  },
  {
    src: siteAssets.showcase.build[1],
    alt: `${BRAND_NAME} editor with a power supply, 150 ohm resistor, and green LED arranged in a row`,
    stepIndex: 0,
    caption: "Add a resistor and an LED next to it in the workspace",
  },
  {
    src: siteAssets.showcase.build[2],
    alt: `${BRAND_NAME} editor showing green wires connecting the power supply positive terminal through the resistor to the LED`,
    stepIndex: 1,
    caption: "Click any pin to draw clean wires from part to part",
  },
  {
    src: siteAssets.showcase.build[3],
    alt: `${BRAND_NAME} editor showing a complete closed LED circuit loop saved automatically`,
    stepIndex: 1,
    caption: "Close the loop back to the negative terminal and save automatically",
  },
  {
    src: siteAssets.showcase.build[4],
    alt: `${BRAND_NAME} running live simulation with 5.00 V, 0.020 A, and a brightly glowing green LED`,
    stepIndex: 2,
    caption: "Press Start Simulation to see 5.00 V, 0.020 A, and the lit LED live",
  },
  {
    src: siteAssets.showcase.build[5],
    alt: `${BRAND_NAME} schematic view displaying the finished LED circuit with SVG and PDF download buttons`,
    stepIndex: 2,
    caption: "Switch to Schematic View anytime to download SVG or PDF",
  },
];

interface StoryFrameLayerProps {
  frame: BuildFrame;
  isActive: boolean;
}

function StoryFrameLayer({ frame, isActive }: StoryFrameLayerProps) {
  return (
    <div
      className={styles.storyFrameLayer}
      style={{
        opacity: isActive ? 1 : 0,
        zIndex: isActive ? 2 : 1,
        visibility: isActive ? "visible" : "hidden",
      }}
      aria-hidden={!isActive}
    >
      <Image
        src={frame.src}
        alt={frame.alt}
        fill
        sizes="(max-width: 960px) 100vw, 56vw"
        loading="lazy"
        className={styles.storyFrameImg}
      />
    </div>
  );
}

interface StoryCaptionLayerProps {
  frame: BuildFrame;
  stepTitle: string;
  isActive: boolean;
}

function StoryCaptionLayer({
  frame,
  stepTitle,
  isActive,
}: StoryCaptionLayerProps) {
  return (
    <div
      className={styles.storyCaptionLayer}
      style={{
        opacity: isActive ? 1 : 0,
        visibility: isActive ? "visible" : "hidden",
      }}
      aria-hidden={!isActive}
    >
      <span className={styles.caseTitle}>{stepTitle}</span>
      <span className={styles.caseDesc}>{frame.caption}</span>
    </div>
  );
}

interface StoryStepItemProps {
  step: StoryStep;
  isActive: boolean;
  onSelect: () => void;
}

function StoryStepItem({
  step,
  isActive,
  onSelect,
}: StoryStepItemProps) {
  return (
    <li
      className={`${styles.storyStepRow} ${
        isActive ? styles.storyStepRowActive : ""
      }`}
    >
      <button
        type="button"
        onClick={onSelect}
        className={styles.storyStepBtn}
        aria-current={isActive ? "step" : undefined}
      >
        <span
          className={styles.storyStepBar}
          aria-hidden="true"
          style={{
            opacity: isActive ? 1 : 0,
          }}
        />
        <div className={styles.specRowHeader}>
          <span className={styles.storyStepTitle}>{step.title}</span>
          <span className={styles.specTag}>{step.step}</span>
        </div>
        <p className={styles.storyStepDesc}>{step.description}</p>
      </button>
    </li>
  );
}

export function LandingScrollStory({
  isLoggedIn,
}: LandingScrollStoryProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReducedMotion = useReducedMotion();
  const [activeFrame, setActiveFrame] = useState(0);
  const [isCompact, setIsCompact] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 960px)");
    const update = () => setIsCompact(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const steps: StoryStep[] = [
    {
      id: "place",
      step: "01",
      title: "Place your parts",
      description:
        "Double-click or drag parts from the library onto the grid and arrange them cleanly.",
      ctaLabel: isLoggedIn ? "Open Workspace" : "Start Building",
      ctaHref: isLoggedIn ? "/dashboard" : "/signup",
      startFrame: 0,
    },
    {
      id: "wire",
      step: "02",
      title: "Connect the wires",
      description:
        "Click terminal pins to route tidy green wires from power through each part and back.",
      ctaLabel: "Try Examples",
      ctaHref: "/templates",
      startFrame: 2,
    },
    {
      id: "test",
      step: "03",
      title: "Test live and save diagram",
      description:
        "Start the simulation to watch LEDs light up with live readings, then export a schematic.",
      ctaLabel: "Explore Lessons",
      ctaHref: "/learn",
      startFrame: 4,
    },
  ];

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });

  useMotionValueEvent(scrollYProgress, "change", (latest) => {
    if (isCompact) return;
    const clamped = Math.max(0, Math.min(0.9999, latest));
    const nextFrame = Math.min(
      BUILD_FRAMES.length - 1,
      Math.floor(clamped * BUILD_FRAMES.length),
    );
    setActiveFrame((prev) => (prev === nextFrame ? prev : nextFrame));
  });

  const handleSelectStep = (stepIndex: number) => {
    const targetFrame = steps[stepIndex]?.startFrame ?? 0;
    if (isCompact) {
      setActiveFrame(targetFrame);
      return;
    }
    const section = sectionRef.current;
    if (!section) return;

    const sectionTop = section.getBoundingClientRect().top + window.scrollY;
    const maxScrollInSection = Math.max(0, section.offsetHeight - window.innerHeight);
    const targetProgress = (targetFrame + 0.35) / BUILD_FRAMES.length;
    window.scrollTo({
      top: sectionTop + maxScrollInSection * targetProgress,
      behavior: "smooth",
    });
  };

  if (prefersReducedMotion) {
    const staticFrames = [BUILD_FRAMES[1], BUILD_FRAMES[3], BUILD_FRAMES[4]];
    return (
      <section id="engine" className={styles.storySectionStatic}>
        <div className={styles.container}>
          <div className={styles.sectionIntro}>
            <div className={styles.eyebrowBlock}>
              <p className={styles.eyebrowLabel}>How it works</p>
              <h2 className={styles.sectionHeading}>
                Build and test a circuit step by step
              </h2>
            </div>
          </div>

          <div className={styles.storyReducedGrid}>
            {steps.map((step, idx) => {
              const frame = staticFrames[idx];
              return (
                <article key={step.id} className={styles.caseCard}>
                  <div className={styles.caseMedia}>
                    <Image
                      src={frame.src}
                      alt={frame.alt}
                      width={2880}
                      height={1800}
                      sizes="(max-width: 960px) 100vw, 33vw"
                      className={styles.caseImage}
                    />
                  </div>
                  <div className={styles.caseCaption}>
                    <span className={styles.caseTitle}>{step.title}</span>
                    <span className={styles.caseDesc}>{step.description}</span>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>
    );
  }

  const currentFrame = BUILD_FRAMES[activeFrame];
  const activeStepIndex = currentFrame.stepIndex;
  const currentStep = steps[activeStepIndex];

  return (
    <section
      ref={sectionRef}
      id="engine"
      className={styles.storySection}
      aria-label={`How ${BRAND_NAME} works`}
    >
      <div className={styles.storySticky}>
        <div className={styles.storyLayout}>
          <div className={styles.storyLeftCol}>
            <div className={styles.eyebrowBlock}>
              <p className={styles.eyebrowLabel}>How it works</p>
              <h2 className={styles.sectionHeading}>
                Build and test a circuit step by step
              </h2>
            </div>

            <ul className={styles.storyStepList}>
              {steps.map((step, idx) => (
                <StoryStepItem
                  key={step.id}
                  step={step}
                  isActive={activeStepIndex === idx}
                  onSelect={() => handleSelectStep(idx)}
                />
              ))}
            </ul>

            <div className={styles.storyActionRow}>
              <Link
                href={currentStep.ctaHref}
                prefetch={isLoggedIn || currentStep.ctaHref === "/signup" ? undefined : false}
                className={`${styles.btn} ${styles.btnPrimary}`}
              >
                <span>{currentStep.ctaLabel}</span>
                <ArrowRight size={16} strokeWidth={1.6} aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className={styles.storyRightCol}>
            <div className={styles.storyMediaBox}>
              {BUILD_FRAMES.map((frame, idx) => Math.abs(idx - activeFrame) <= 1 && (
                <StoryFrameLayer
                  key={frame.src}
                  frame={frame}
                  isActive={idx === activeFrame}
                />
              ))}
              {!isCompact && (
                <div className={styles.storyScrubTrack} aria-hidden="true">
                  <motion.div
                    className={styles.storyScrubFill}
                    style={{ scaleX: scrollYProgress }}
                  />
                </div>
              )}
            </div>

            <div className={styles.storyCaptionBar}>
              <div className={styles.storyCaptionSlot}>
                {BUILD_FRAMES.map((frame, idx) => (
                  <StoryCaptionLayer
                    key={frame.src}
                    frame={frame}
                    stepTitle={steps[frame.stepIndex].title}
                    isActive={idx === activeFrame}
                  />
                ))}
              </div>

              <div className={styles.storyFrameDots} role="group" aria-label="Build steps">
                {BUILD_FRAMES.map((frame, idx) => (
                  <button
                    key={frame.src}
                    type="button"
                    aria-label={`View build step ${idx + 1} of ${BUILD_FRAMES.length}`}
                    aria-pressed={idx === activeFrame}
                    onClick={() => {
                      if (isCompact) {
                        setActiveFrame(idx);
                        return;
                      }
                      const section = sectionRef.current;
                      if (!section) return;
                      const sectionTop = section.getBoundingClientRect().top + window.scrollY;
                      const maxScrollInSection = Math.max(
                        0,
                        section.offsetHeight - window.innerHeight,
                      );
                      window.scrollTo({
                        top:
                          sectionTop +
                          maxScrollInSection * ((idx + 0.35) / BUILD_FRAMES.length),
                        behavior: "smooth",
                      });
                    }}
                    className={`${styles.storyFrameDot} ${
                      idx === activeFrame ? styles.storyFrameDotActive : ""
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
