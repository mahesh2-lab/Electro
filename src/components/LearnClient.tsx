"use client";

import { friendlyError, responseError, RequestError } from "../lib/requestError";

import { ErrorNotice } from "./ui/ErrorState";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, CheckCircle2, Play } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";
import type { CircuitLesson } from "../content/lessons";
import { circuitTemplates } from "../content/templates";
import { validateDevicesRegistry } from "../registry/deviceLoader";
import type { DeviceDefinition } from "../types/circuit";
import { serializeProject } from "../utils/storage";
import { CircuitPreview } from "./CircuitPreview";
import { LoadingButton } from "./ui/CircuitLoader";

const COMPLETED_KEY = "cirkit:completed-lessons:v1";
const listeners = new Set<() => void>();

function readCompletedRaw(): string {
  try {
    if (typeof window === "undefined") return "[]";
    return window.localStorage.getItem(COMPLETED_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function parseCompleted(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

function subscribeCompleted(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function toggleCompletedSlug(slug: string) {
  const current = parseCompleted(readCompletedRaw());
  const next = current.includes(slug)
    ? current.filter((item) => item !== slug)
    : [...current, slug];
  try {
    window.localStorage.setItem(COMPLETED_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  listeners.forEach((listener) => listener());
}

const REFERENCE_ITEMS = [
  {
    title: "Ohm’s law",
    formula: "V = I × R",
    note: "Voltage across a resistor for a given current.",
  },
  {
    title: "LED series resistor",
    formula: "R = (Vs − Vf) / I",
    note: "Size a resistor from supply, LED drop, and target current.",
  },
  {
    title: "Voltage divider",
    formula: "Vout = Vin · R2 / (R1 + R2)",
    note: "Unloaded midpoint voltage between two series resistors.",
  },
  {
    title: "DC power",
    formula: "P = V × I",
    note: "Keep dissipation safely below the resistor rating.",
  },
] as const;

export function LearnClient({ lessons }: { lessons: CircuitLesson[] }) {
  const [devices, setDevices] = useState<DeviceDefinition[]>([]);
  const rawCompleted = useSyncExternalStore(
    subscribeCompleted,
    readCompletedRaw,
    () => "[]",
  );
  const completed = parseCompleted(rawCompleted);
  const completedCount = lessons.filter((lesson) => completed.includes(lesson.slug)).length;
  const progressPct = lessons.length ? (completedCount / lessons.length) * 100 : 0;

  useEffect(() => {
    const controller = new AbortController();
    fetch("/devices.json", { cache: "no-store", signal: controller.signal })
      .then((res) => res.json().catch(() => null))
      .then((payload) => {
        if (controller.signal.aborted || !payload) return;
        setDevices(validateDevicesRegistry(payload).devices);
      })
      .catch(() => {
        // Preview falls back gracefully if device library fails to load
      });
    return () => controller.abort();
  }, []);

  return (
    <main className="cb-app-page cb-learn-page">
      <header className="cb-learn-header">
        <div>
          <h1>Learn</h1>
          <p>Short, hands-on guides for building, calculating, and testing DC circuits.</p>
        </div>
        <div className="cb-learn-progress" aria-label={`${completedCount} of ${lessons.length} lessons completed`}>
          <span>
            {completedCount} of {lessons.length} completed
          </span>
          <div className="cb-learn-progress-track" aria-hidden="true">
            <div
              className="cb-learn-progress-fill"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </header>

      <section className="cb-learn-cards" aria-label="Circuit lessons">
        {lessons.map((lesson, index) => {
          const done = completed.includes(lesson.slug);
          const stepNumber = String(index + 1).padStart(2, "0");
          const template = lesson.templateId
            ? circuitTemplates.find((item) => item.id === lesson.templateId)
            : undefined;

          return (
            <Link
              className={`cb-learn-card${done ? " is-done" : ""}`}
              href={`/learn/${lesson.slug}`}
              key={lesson.slug}
            >
              <div className="cb-learn-card-preview">
                {template ? (
                  <CircuitPreview project={template.project} devices={devices} compact />
                ) : null}
              </div>

              <div className="cb-learn-card-body">
                <div className="cb-learn-card-eyebrow">
                  <span className="cb-learn-step">
                    {stepNumber} · {lesson.level} · {lesson.readTime}
                  </span>
                  {done && (
                    <span className="cb-learn-done-tag">
                      <Check size={11} strokeWidth={2.5} aria-hidden="true" />
                      Done
                    </span>
                  )}
                </div>

                <h2>{lesson.title}</h2>
                <p>{lesson.summary}</p>
              </div>

              <div className="cb-learn-card-foot">
                <span className="cb-learn-card-foot-label">
                  {template ? "Starter circuit" : "Reading guide"}
                </span>
                <span className="cb-learn-card-cta">
                  {done ? "Review" : "Start lesson"}
                  <ArrowRight size={13} aria-hidden="true" />
                </span>
              </div>
            </Link>
          );
        })}
      </section>

      <section className="cb-learn-ref" aria-labelledby="cb-ref-heading">
        <div className="cb-learn-ref-header">
          <h2 id="cb-ref-heading">Quick reference</h2>
          <p>Core DC formulas to check before you wire or power a circuit.</p>
        </div>

        <div className="cb-learn-ref-strip">
          {REFERENCE_ITEMS.map((item) => (
            <div className="cb-learn-ref-cell" key={item.title}>
              <span className="cb-learn-ref-label">{item.title}</span>
              <code className="cb-learn-ref-eq">{item.formula}</code>
              <p className="cb-learn-ref-desc">{item.note}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}

export function LessonActions({
  slug,
  templateId,
}: {
  slug: string;
  templateId?: string;
}) {
  const router = useRouter();
  const rawCompleted = useSyncExternalStore(
    subscribeCompleted,
    readCompletedRaw,
    () => "[]",
  );
  const done = parseCompleted(rawCompleted).includes(slug);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const template = templateId
    ? circuitTemplates.find((item) => item.id === templateId)
    : undefined;

  async function openStarterCircuit() {
    if (!template) return;
    setOpening(true);
    setError(null);
    try {
      const { project } = template;
      const body = serializeProject({
        name: project.name,
        parts: project.parts.map((part) => ({
          ...part,
          properties: { ...part.properties },
        })),
        wires: project.wires.map((wire) => ({
          ...wire,
          from: { ...wire.from },
          to: { ...wire.to },
          points: wire.points.map((point) => ({ ...point })),
        })),
        notes: project.notes.map((note) => ({ ...note })),
        viewport: project.viewport ? { ...project.viewport } : undefined,
      });
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json().catch(() => null)) as
        | { project?: { id?: string }; id?: string; error?: string }
        | null;
      const id = payload?.project?.id ?? payload?.id;
      if (!response.ok) throw responseError(response.status, payload, "Could not create starter circuit.");
      if (typeof id !== "string") throw new RequestError("Could not confirm starter circuit creation. Check My Projects before retrying.");
      router.push(`/editor?projectId=${encodeURIComponent(id)}`);
    } catch (err) {
      setError(friendlyError(err, "Could not open starter circuit. Check My Projects before retrying."));
      setOpening(false);
    }
  }

  return (
    <div className="cb-lesson-actions-bar">
      <div className="cb-lesson-actions-row">
        <button
          type="button"
          className={`cb-settings-btn cb-lesson-complete-btn${done ? " is-done" : ""}`}
          onClick={() => toggleCompletedSlug(slug)}
        >
          <CheckCircle2 size={14} strokeWidth={1.8} aria-hidden="true" />
          <span>{done ? "Completed" : "Mark as complete"}</span>
        </button>

        {template ? (
          <LoadingButton
            className="cb-dash-button primary"
            loading={opening}
            loadingLabel="Opening starter circuit…"
            loaderVariant="inverse"
            onClick={() => void openStarterCircuit()}
          >
            <Play size={14} aria-hidden="true" />
            <span>Open starter circuit</span>
          </LoadingButton>
        ) : (
          <Link className="cb-lesson-template-link" href="/templates">
            Browse templates <ArrowRight size={14} aria-hidden="true" />
          </Link>
        )}
      </div>
      {error && (
        <ErrorNotice message={error} onDismiss={() => setError(null)} />
      )}
    </div>
  );
}
