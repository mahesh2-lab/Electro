"use client";

import { friendlyError, responseError, RequestError } from "../lib/requestError";

import { ErrorState } from "./ui/ErrorState";

import { Component, useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, Globe2, Search, X } from "lucide-react";
import { CircuitPreview, galleryPreviewIds, PUBLIC_PREVIEW_BUDGET } from "./CircuitPreview";
import { ProjectTime } from "./ProjectTime";
import { LoadingButton, PanelSkeleton } from "./ui/CircuitLoader";
import { Input } from "./ui/input";
import { validateDevicesRegistry } from "../registry/deviceLoader";
import { BRAND_NAME } from "../lib/brand";
import type { DeviceDefinition, SavedProject } from "../types/circuit";

type GalleryFilter = "all" | "mcu" | "sensors" | "analog";
type GallerySort = "newest" | "name";

const GALLERY_FILTERS: ReadonlyArray<{ id: GalleryFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "mcu", label: "Microcontrollers" },
  { id: "sensors", label: "Sensors" },
  { id: "analog", label: "Analog" },
];

function matchesGalleryFilter(
  project: SavedProject,
  filter: GalleryFilter,
  deviceMap: Map<string, DeviceDefinition>,
): boolean {
  if (filter === "all") return true;
  const idsAndCategories = project.parts.map((part) => {
    const dev = deviceMap.get(part.deviceId);
    return `${part.deviceId} ${dev?.category ?? ""} ${dev?.name ?? ""}`.toLowerCase();
  });
  if (filter === "mcu") {
    return idsAndCategories.some((text) =>
      /arduino|esp32|pico|rp2040|microcontroller/.test(text),
    );
  }
  if (filter === "sensors") {
    return idsAndCategories.some((text) =>
      /sensor|ldr|ultrasonic|dht|temp|soil|motion|pir|ir/.test(text),
    );
  }
  return idsAndCategories.some((text) =>
    /resistor|capacitor|led|diode|transistor|potentiometer|supply|battery/.test(text),
  );
}

interface PublicProject extends SavedProject {
  id: string;
  ownerName: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseProjectSummary(value: unknown): PublicProject | null {
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.name !== "string") {
    return null;
  }
  return {
    id: value.id,
    version: 1,
    name: value.name,
    ownerName:
      typeof value.ownerName === "string" && value.ownerName.trim()
        ? value.ownerName.trim()
        : `${BRAND_NAME} user`,
    updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : "",
    parts: Array.isArray(value.parts) ? (value.parts as SavedProject["parts"]) : [],
    wires: Array.isArray(value.wires) ? (value.wires as SavedProject["wires"]) : [],
    notes: Array.isArray(value.notes) ? (value.notes as SavedProject["notes"]) : [],
    viewport: isRecord(value.viewport)
      ? (value.viewport as unknown as SavedProject["viewport"])
      : undefined,
  };
}

class GalleryPreviewBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="cb-dash-preview compact">
          <span className="cb-dash-preview-empty-copy">Preview unavailable</span>
        </div>
      );
    }
    return this.props.children;
  }
}

export function CommunityClient() {
  const [projects, setProjects] = useState<PublicProject[]>([]);
  const [devices, setDevices] = useState<DeviceDefinition[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<GalleryFilter>("all");
  const [sort, setSort] = useState<GallerySort>("newest");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [request, setRequest] = useState<{ cursor?: string }>({});

  function changeSearch(value: string) {
    setLoading(true);
    setLoadingMore(false);
    setError(null);
    setSearch(value);
    setRequest({});
  }

  useEffect(() => {
    const controller = new AbortController();
    fetch("/devices.json", { cache: "no-store", signal: controller.signal })
      .then((res) => res.json().catch(() => null))
      .then((payload) => {
        if (controller.signal.aborted || !payload) return;
        setDevices(validateDevicesRegistry(payload).devices);
      })
      .catch(() => {
        // Preview falls back cleanly if registry fails to load
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const { cursor } = request;

    async function load() {
      const params = new URLSearchParams({ search: search.trim() });
      if (cursor) params.set("cursor", cursor);
      try {
        const response = await fetch(`/api/gallery?${params}`, { cache: "no-store", signal });
        const payload: unknown = await response.json().catch(() => null);
        if (signal.aborted) return;
        if (!response.ok) {
          if (response.status >= 500) {
            throw new RequestError("The Gallery is temporarily unavailable. Try again in a moment.", response.status);
          }
          throw responseError(response.status, payload, "Check your connection and try again.");
        }
        if (
          !isRecord(payload) ||
          !Array.isArray(payload.projects) ||
          (payload.nextCursor !== null && typeof payload.nextCursor !== "string")
        ) {
          throw new RequestError("Gallery returned an unexpected response. Try again.");
        }
        const page = payload.projects
          .map(parseProjectSummary)
          .filter((project): project is PublicProject => project !== null);
        setProjects((current) => {
          if (!cursor) return page;
          const ids = new Set(current.map((project) => project.id));
          return [...current, ...page.filter((project) => !ids.has(project.id))];
        });
        setNextCursor(payload.nextCursor);
        setError(null);
      } catch (err) {
        if (!signal.aborted) {
          setError(friendlyError(err, "Could not load Gallery circuits. Try again."));
        }
      } finally {
        if (!signal.aborted) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    }

    const timer = window.setTimeout(load, cursor ? 0 : 250);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [request, search]);

  const deviceMap = useMemo(
    () => new Map(devices.map((device) => [device.id, device])),
    [devices],
  );

  const visibleProjects = useMemo(() => {
    const filtered = projects.filter((project) =>
      matchesGalleryFilter(project, filter, deviceMap),
    );
    if (sort === "name") {
      return [...filtered].sort((a, b) => a.name.localeCompare(b.name));
    }
    return filtered;
  }, [projects, filter, sort, deviceMap]);
  const previewIds = useMemo(() => galleryPreviewIds(visibleProjects, deviceMap), [visibleProjects, deviceMap]);

  return (
    <main className="cb-app-page cb-gallery-page">
      <header className="cb-gallery-header">
        <div>
          <h1>Gallery</h1>
          <p>Explore public circuits shared by the community and build on them.</p>
        </div>

        <label className="cb-content-search cb-gallery-search">
          <Search size={16} aria-hidden="true" />
          <span className="sr-only">Search public circuits</span>
          <Input
            id="cb-gallery-search"
            name="gallerySearch"
            type="search"
            placeholder="Search public circuits"
            value={search}
            onChange={(event) => changeSearch(event.target.value)}
          />
          {search && (
            <button
              type="button"
              onClick={() => changeSearch("")}
              aria-label="Clear Gallery search"
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </label>
      </header>

      {!loading && !error && projects.length > 0 && (
        <div className="cb-toolbar-filter-row" aria-label="Filter circuits">
          <div className="cb-filter-pills" role="group" aria-label="Category filter">
            {GALLERY_FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={filter === item.id ? "is-active" : undefined}
                aria-pressed={filter === item.id}
                onClick={() => setFilter(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <div className="cb-toolbar-filter-right">
            <span className="cb-filter-count">
              {visibleProjects.length} {visibleProjects.length === 1 ? "circuit" : "circuits"}
            </span>
            <select
              className="cb-filter-select"
              aria-label="Sort circuits"
              value={sort}
              onChange={(event) => setSort(event.target.value as GallerySort)}
            >
              <option value="newest">Newest</option>
              <option value="name">Name (A–Z)</option>
            </select>
          </div>
        </div>
      )}

      {loading ? (
        <PanelSkeleton
          variant="cards"
          count={4}
          label="Loading public circuits"
          className="cb-gallery-grid"
        />
      ) : error ? (
        <ErrorState title="Gallery could not be loaded" message={error} onRetry={() => { setLoading(true); setRequest({}); }} />
      ) : visibleProjects.length ? (
        <>
          <div className="cb-gallery-grid">
            {visibleProjects.map((project) => (
              <Link
                className="cb-community-card"
                href={`/gallery/${project.id}`}
                key={project.id}
              >
                <GalleryPreviewBoundary>
                  <CircuitPreview project={project} devices={devices} compact
                    complexityBudget={previewIds.has(project.id) ? PUBLIC_PREVIEW_BUDGET : 0} />
                </GalleryPreviewBoundary>
                <span className="cb-community-card-copy">
                  <strong>{project.name}</strong>
                  <span className="cb-community-card-owner">
                    By {project.ownerName}
                  </span>
                  <span className="cb-community-card-meta">
                    <span className="cb-community-card-time">
                      {project.updatedAt ? (
                        <ProjectTime value={project.updatedAt} format="relative" />
                      ) : (
                        "Public"
                      )}
                    </span>
                    <span className="cb-community-open">
                      Build on this <ArrowRight size={13} aria-hidden="true" />
                    </span>
                  </span>
                </span>
              </Link>
            ))}
          </div>
          {nextCursor && (
            <div className="cb-community-load-more">
              <LoadingButton
                className="cb-dash-button subtle"
                loading={loadingMore}
                loadingLabel="Loading more circuits…"
                onClick={() => {
                  setLoadingMore(true);
                  setRequest({ cursor: nextCursor });
                }}
              >
                Load more circuits
              </LoadingButton>
            </div>
          )}
        </>
      ) : (
        <section className="cb-app-state">
          {search || filter !== "all" ? (
            <Search size={22} aria-hidden="true" />
          ) : (
            <Globe2 size={22} aria-hidden="true" />
          )}
          <h2>
            {search || filter !== "all"
              ? "No matching circuits"
              : "No circuits in the Gallery yet"}
          </h2>
          <p>
            {search || filter !== "all"
              ? "Try another filter or clear the current search."
              : "Publish a project from My Projects to let other users explore and build on it."}
          </p>
          {(search || filter !== "all") && (
            <button
              type="button"
              className="cb-dash-button subtle"
              onClick={() => {
                setFilter("all");
                if (search) changeSearch("");
              }}
            >
              Reset filters
            </button>
          )}
          {!search && filter === "all" && (
            <Link className="cb-dash-button subtle" href="/projects">
              Go to My Projects
            </Link>
          )}
        </section>
      )}
    </main>
  );
}
