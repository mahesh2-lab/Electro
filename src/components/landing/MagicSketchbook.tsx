"use client";

import Image from "next/image";
import type { LandingWorkbenchView } from "../LandingClient";
import styles from "../../app/landing.module.css";

interface MagicSketchbookProps {
  views: LandingWorkbenchView[];
  activeIndex: number;
  onSelectView: (index: number) => void;
  sectionRef: React.RefObject<HTMLElement | null>;
  pinWrapRef: React.RefObject<HTMLDivElement | null>;
  reducedMotion: boolean;
  isCompact: boolean;
}

export function MagicSketchbook({
  views,
  activeIndex,
  onSelectView,
  sectionRef,
  pinWrapRef,
  reducedMotion,
  isCompact,
}: MagicSketchbookProps) {
  const staticMode = reducedMotion || isCompact;

  return (
    <section
      id="views"
      ref={sectionRef}
      className={styles.magicBookSection}
      aria-label="Four app views"
    >
      <div className={styles.container}>
        <div ref={pinWrapRef} className={styles.magicBookStage}>
          <div className={styles.magicBookIndex}>
            <p className={styles.sectionKicker}>Four views</p>
            <h2 className={styles.magicBookHeading}>
              One circuit, four ways to inspect it
            </h2>
            <p className={styles.magicBookLead}>
              Flip between building, schematics, the parts table, and the component library.
            </p>

            <div className={styles.magicBookTabs} role="tablist" aria-label="App views">
              {views.map((view, idx) => {
                const isActive = idx === activeIndex;
                return (
                  <button
                    key={view.title}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => onSelectView(idx)}
                    className={`${styles.magicBookTab} ${
                      isActive ? styles.magicBookTabActive : ""
                    }`}
                  >
                    <span className={styles.magicBookTabNum}>0{idx + 1}</span>
                    <span className={styles.magicBookTabLabel}>{view.title}</span>
                    <span className={styles.magicBookTabDot} aria-hidden="true" />
                  </button>
                );
              })}
            </div>

            {!staticMode && (
              <div className={styles.magicBookCounter} aria-live="polite">
                <span className={styles.magicBookCounterNum}>
                  Page {activeIndex + 1} of {views.length}
                </span>
                <div className={styles.magicBookProgressTrack} aria-hidden="true">
                  <div
                    className={styles.magicBookProgressFill}
                    data-book-progress=""
                  />
                </div>
              </div>
            )}
          </div>

          {staticMode ? (
            <div className={styles.magicBookStaticList}>
              {views.map((view, idx) => (
                <article
                  key={view.title}
                  id={`sketch-view-${idx}`}
                  className={styles.magicBookStaticCard}
                >
                  <div className={styles.magicSheetTop}>
                    <span className={styles.sketchPageBadge}>Page {idx + 1}</span>
                    <h3 className={styles.sketchPageTitle}>{view.title}</h3>
                    <p className={styles.sketchPageDesc}>{view.category}</p>
                  </div>
                  <div className={styles.magicSheetMedia}>
                    <Image
                      src={view.src}
                      alt={view.alt}
                      width={view.width}
                      height={view.height}
                      sizes="(max-width: 960px) 100vw, 720px"
                      loading="lazy"
                      className={styles.sketchPageImg}
                    />
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className={styles.magicBookBinder}>
              <div className={styles.magicBookCover} aria-hidden="true" />
              <div className={styles.magicBookCoil} aria-hidden="true">
                {Array.from({ length: 9 }).map((_, i) => (
                  <span key={i} className={styles.magicBookRing} />
                ))}
              </div>

              <div className={styles.magicBookPages}>
                {views.map((view, idx) => (
                  <article
                    key={view.title}
                    id={`sketch-view-${idx}`}
                    data-flip-page={idx}
                    className={styles.magicSheet}
                    style={{ zIndex: views.length - idx }}
                    aria-hidden={activeIndex !== idx}
                  >
                    <div className={styles.magicSheetFront}>
                      <div className={styles.magicSheetShadow} data-flip-shadow={idx} aria-hidden="true" />
                      <div className={styles.magicSheetTop}>
                        <div className={styles.magicSheetMeta}>
                          <span className={styles.sketchPageBadge}>
                            Page {idx + 1} of {views.length}
                          </span>
                          <h3 className={styles.magicSheetTitle}>{view.title}</h3>
                        </div>
                        <p className={styles.magicSheetDesc}>{view.category}</p>
                      </div>
                      <div className={styles.magicSheetMedia}>
                        <Image
                          src={view.src}
                          alt={view.alt}
                          width={view.width}
                          height={view.height}
                          sizes="(max-width: 1220px) 66vw, 780px"
                          loading="lazy"
                          className={styles.magicSheetImg}
                        />
                      </div>
                    </div>

                    <div className={styles.magicSheetBack} aria-hidden="true" />
                  </article>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
