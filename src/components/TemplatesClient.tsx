"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowRight, BookOpen, Search, X } from "lucide-react";
import { circuitTemplates, type CircuitTemplate } from "../content/templates";
import { validateDevicesRegistry } from "../registry/deviceLoader";
import type { DeviceDefinition } from "../types/circuit";
import { serializeProject } from "../utils/storage";
import { CircuitPreview } from "./CircuitPreview";
import { LoadingButton, PanelSkeleton, ResistorTraceLoader } from "./ui/CircuitLoader";
import { Input } from "./ui/input";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function responseError(payload: unknown, status: number, statusText: string) {
  return isRecord(payload) && typeof payload.error === "string"
    ? payload.error
    : `${status} ${statusText}`.trim();
}

function TemplateSkeleton() {
  return (
    <PanelSkeleton
      variant="cards"
      count={3}
      label="Loading circuit templates"
    />
  );
}

function copyTemplateProject(template: CircuitTemplate) {
  const { project } = template;
  return serializeProject({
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
}

const TEMPLATE_FILTERS = [
  { id: "all", label: "All" },
  { id: "beginner", label: "Getting started" },
  { id: "leds", label: "LEDs" },
  { id: "arduino", label: "Arduino" },
  { id: "analog", label: "Analog" },
] as const;

type TemplateFilterId = (typeof TEMPLATE_FILTERS)[number]["id"];

function matchesTemplateCategory(template: CircuitTemplate, filter: TemplateFilterId): boolean {
  if (filter === "all") return true;
  if (filter === "beginner") return template.level === "Getting started";
  if (filter === "leds") return template.category.toLowerCase().includes("led");
  if (filter === "arduino") {
    return template.project.parts.some((p) => p.deviceId.toLowerCase().includes("arduino"));
  }
  return /voltage|divider|resistor|analog/.test(
    `${template.category} ${template.title} ${template.summary}`.toLowerCase(),
  );
}

export function TemplatesClient() {
  const router = useRouter();
  const [devices, setDevices] = useState<DeviceDefinition[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<TemplateFilterId>("all");
  const [creatingId, setCreatingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const loadDevices = async () => {
      try {
        const response = await fetch("/devices.json", { cache: "no-store" });
        const payload: unknown = await response.json().catch(() => null);
        if (!response.ok) {
          throw new Error(responseError(payload, response.status, response.statusText));
        }
        const registry = validateDevicesRegistry(payload);
        if (!active) return;
        setDevices(registry.devices);
        setLoadError(null);
      } catch (error) {
        if (!active) return;
        setLoadError(
          error instanceof Error ? error.message : "Could not load the device library.",
        );
      } finally {
        if (active) setIsLoading(false);
      }
    };
    void loadDevices();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const visibleTemplates = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return circuitTemplates.filter(
      (template) =>
        matchesTemplateCategory(template, categoryFilter) &&
        `${template.title} ${template.summary} ${template.category}`
          .toLocaleLowerCase()
          .includes(query),
    );
  }, [search, categoryFilter]);

  const createFromTemplate = async (template: CircuitTemplate) => {
    setCreatingId(template.id);
    setActionError(null);
    try {
      const response = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(copyTemplateProject(template)),
      });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(responseError(payload, response.status, response.statusText));
      }
      if (
        !isRecord(payload) ||
        !isRecord(payload.project) ||
        typeof payload.project.id !== "string"
      ) {
        throw new Error("The project service returned an unexpected response.");
      }
      router.push(`/editor?projectId=${encodeURIComponent(payload.project.id)}`);
    } catch (error) {
      setActionError(
        error instanceof Error ? error.message : "Could not create a project from this template.",
      );
      setCreatingId(null);
    }
  };

  return (
    <main className="cb-app-page cb-templates-page">
      <header className="cb-gallery-header">
        <div>
          <h1>Templates</h1>
          <p>Start from a working circuit and modify it in the editor.</p>
        </div>

        <label className="cb-content-search cb-gallery-search">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">Search templates</span>
          <Input
            id="cb-templates-search"
            name="templatesSearch"
            type="search"
            placeholder="Search templates"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear template search"
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </label>
      </header>

      <div className="cb-toolbar-filter-row" aria-label="Filter templates">
        <div className="cb-filter-pills" role="group" aria-label="Template category">
          {TEMPLATE_FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={categoryFilter === item.id ? "is-active" : undefined}
              aria-pressed={categoryFilter === item.id}
              onClick={() => setCategoryFilter(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <span className="cb-filter-count">
          {visibleTemplates.length} {visibleTemplates.length === 1 ? "template" : "templates"}
        </span>
      </div>

      {actionError && (
        <div className="cb-app-inline-error" role="alert">
          <AlertTriangle size={15} aria-hidden="true" />
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError(null)} aria-label="Dismiss error">
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}

        {isLoading ? (
          <TemplateSkeleton />
        ) : loadError ? (
          <section className="cb-app-state" role="alert">
            <AlertTriangle size={22} aria-hidden="true" />
            <h2>Templates could not be loaded</h2>
            <p>{loadError}</p>
            <LoadingButton
              className="cb-dash-button primary"
              loading={isLoading}
              loadingLabel="Retrying templates…"
              loaderVariant="inverse"
              onClick={() => {
                setIsLoading(true);
                setReloadKey((key) => key + 1);
              }}
            >
              Retry
            </LoadingButton>
          </section>
        ) : visibleTemplates.length ? (
          <div className="cb-content-card-grid">
            {visibleTemplates.map((template) => (
              <button
                type="button"
                className="cb-template-card"
                key={template.id}
                disabled={creatingId !== null}
                onClick={() => void createFromTemplate(template)}
              >
                <CircuitPreview project={template.project} devices={devices} compact />
                <span className="cb-template-card-copy">
                  <span className="cb-template-category">{template.category}</span>
                  <strong>{template.title}</strong>
                  <span className="cb-template-summary">{template.summary}</span>
                  <span className="cb-template-card-footer">
                    <span>
                      {template.level} · {template.project.parts.length}{" "}
                      {template.project.parts.length === 1 ? "part" : "parts"}
                    </span>
                    <span className="cb-template-use">
                      {creatingId === template.id ? (
                        <>
                          <ResistorTraceLoader
                            decorative
                            variant="interactive"
                            width={24}
                            height={11}
                          />
                          <span>Opening project…</span>
                        </>
                      ) : (
                        <>
                          <span>Use template</span>
                          <ArrowRight size={15} aria-hidden="true" />
                        </>
                      )}
                    </span>
                  </span>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <section className="cb-app-state cb-app-no-results">
            <Search size={21} aria-hidden="true" />
            <h2>No matching templates</h2>
            <p>Try another search or clear the current one.</p>
            <button
              type="button"
              className="cb-dash-button subtle"
              onClick={() => setSearch("")}
            >
              Clear search
            </button>
          </section>
        )}

        <p className="cb-content-secondary-link">
          Want to learn the basics?{" "}
          <Link href="/learn">
            <BookOpen size={15} aria-hidden="true" /> Learn
          </Link>
        </p>
    </main>
  );
}
