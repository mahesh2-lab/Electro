"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AlertTriangle, ArrowRight, Globe2, Search, X } from "lucide-react";
import { CircuitPreview } from "./CircuitPreview";
import { Input } from "./ui/input";
import { validateDevicesRegistry } from "../registry/deviceLoader";
import type { DeviceDefinition, SavedProject } from "../types/circuit";

interface PublicProject extends SavedProject {
  id: string;
  ownerName: string;
  visibility: "PUBLIC";
  publishedAt: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function CommunityClient() {
  const [projects, setProjects] = useState<PublicProject[]>([]);
  const [devices, setDevices] = useState<DeviceDefinition[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [projectsResponse, devicesResponse] = await Promise.all([
          fetch("/api/gallery", { cache: "no-store" }),
          fetch("/devices.json", { cache: "no-store" }),
        ]);
        const [projectsPayload, devicesPayload] = await Promise.all([
          projectsResponse.json().catch(() => null),
          devicesResponse.json().catch(() => null),
        ]);
        if (!projectsResponse.ok) {
          throw new Error(
            isRecord(projectsPayload) && typeof projectsPayload.error === "string"
              ? projectsPayload.error
            : "Could not load Gallery circuits.",
          );
        }
        if (!devicesResponse.ok) {
          throw new Error("Could not load the component library.");
        }
        if (
          !isRecord(projectsPayload) ||
          !Array.isArray(projectsPayload.projects)
        ) {
          throw new Error("Gallery returned an unexpected response.");
        }
        const registry = validateDevicesRegistry(devicesPayload);
        const publicProjects = projectsPayload.projects.flatMap((raw) => {
          if (
            !isRecord(raw) ||
            typeof raw.id !== "string" ||
            typeof raw.name !== "string" ||
            !Array.isArray(raw.parts) ||
            !Array.isArray(raw.wires)
          ) {
            return [];
          }
          return [{
            id: raw.id,
            version: 1 as const,
            name: raw.name,
            ownerName:
              typeof raw.ownerName === "string" && raw.ownerName.trim()
                ? raw.ownerName.trim()
                : "CircuitBench user",
            updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : "",
            publishedAt:
              typeof raw.publishedAt === "string" ? raw.publishedAt : null,
            visibility: "PUBLIC" as const,
            parts: raw.parts,
            wires: raw.wires,
            notes: Array.isArray(raw.notes) ? raw.notes : [],
            viewport:
              isRecord(raw.viewport)
                ? raw.viewport as unknown as SavedProject["viewport"]
                : undefined,
          }];
        });
        if (!active) return;
        setProjects(publicProjects);
        setDevices(registry.devices);
        setError(null);
      } catch (loadError) {
        if (!active) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Could not load Gallery circuits.",
        );
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const visibleProjects = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return projects.filter((project) =>
      project.name.toLocaleLowerCase().includes(query),
    );
  }, [projects, search]);

  return (
    <main className="cb-app-page">
        <label className="cb-content-search">
          <Search size={17} aria-hidden="true" />
          <span className="sr-only">Search public circuits</span>
          <Input
            type="search"
            placeholder="Search public circuits"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              aria-label="Clear Gallery search"
            >
              <X size={15} aria-hidden="true" />
            </button>
          )}
        </label>

        {loading ? (
          <div className="cb-content-card-grid" role="status" aria-busy="true">
            <span className="sr-only">Loading public circuits</span>
            {Array.from({ length: 3 }, (_, index) => (
              <div className="cb-template-skeleton" key={index}>
                <span /><span /><span />
              </div>
            ))}
          </div>
        ) : error ? (
          <section className="cb-app-state" role="alert">
            <AlertTriangle size={22} aria-hidden="true" />
            <h2>Gallery could not be loaded</h2>
            <p>{error}</p>
            <button
              type="button"
              className="cb-dash-button primary"
              onClick={() => {
                setLoading(true);
                setReloadKey((key) => key + 1);
              }}
            >
              Retry
            </button>
          </section>
        ) : visibleProjects.length ? (
          <div className="cb-content-card-grid">
            {visibleProjects.map((project) => (
              <Link
                className="cb-community-card"
                href={`/gallery/${project.id}`}
                key={project.id}
              >
                <CircuitPreview project={project} devices={devices} compact />
                <span className="cb-community-card-copy">
                  <strong>{project.name}</strong>
                  <span className="cb-community-card-owner">
                    By {project.ownerName}
                  </span>
                  <span className="cb-community-open">
                    View circuit <ArrowRight size={15} aria-hidden="true" />
                  </span>
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <section className="cb-app-state">
            {search ? <Search size={22} aria-hidden="true" /> : <Globe2 size={22} aria-hidden="true" />}
            <h2>{search ? "No matching circuits" : "No circuits in the Gallery yet"}</h2>
            <p>
              {search
                ? "Try another search or clear the current one."
                : "Publish a project from My Projects to let other users view and fork it."}
            </p>
            {search && (
              <button
                type="button"
                className="cb-dash-button subtle"
                onClick={() => setSearch("")}
              >
                Clear search
              </button>
            )}
            {!search && (
              <Link className="cb-dash-button subtle" href="/projects">
                Go to My Projects
              </Link>
            )}
          </section>
        )}
    </main>
  );
}
