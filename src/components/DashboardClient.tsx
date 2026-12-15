"use client";

import React, {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import {
  AlertTriangle,
  Activity,
  ArrowRight,
  Check,
  CircuitBoard,
  LayoutGrid,
  Lightbulb,
  List,
  BookOpen,
  FolderOpen,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  UserRound,
  X,
  Play,
} from "lucide-react";
import { circuitTemplates, type CircuitTemplate } from "../content/templates";
import { authClient } from "../lib/auth-client";
import { getInitials } from "../lib/utils";
import { CircuitPreview } from "./CircuitPreview";
import { AppHeaderActionsContext } from "./AppHeaderActionsContext";
import { ProjectCard } from "./ProjectCard";
import { Button } from "./ui/button";
import {
  LoadingButton,
  PanelSkeleton,
  ResistorTraceLoader,
} from "./ui/CircuitLoader";
import { Input } from "./ui/input";
import { validateDevicesRegistry } from "../registry/deviceLoader";
import type { DeviceDefinition, SavedProject } from "../types/circuit";
import type { DashboardProject } from "../types/dashboard-project";
import {
  downloadProjectJson,
  serializeProject,
  validateProjectJson,
} from "../utils/storage";

type SortMode = "recent" | "name";
type ViewMode = "grid" | "list";
type TemplateFilter = "all" | "beginner" | "arduino" | "analog";

const templateFilters: { id: TemplateFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "beginner", label: "Beginner" },
  { id: "arduino", label: "Arduino" },
  { id: "analog", label: "Analog" },
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function fetchJson(url: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(url, { cache: "no-store", ...init });
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const message =
      isRecord(payload) && typeof payload.error === "string"
        ? payload.error
        : `${response.status} ${response.statusText}`.trim();
    throw new Error(message || `Request failed (${response.status}).`);
  }
  return payload;
}

function readProjectResponse(payload: unknown): DashboardProject | null {
  if (!isRecord(payload) || !("project" in payload)) {
    throw new Error("The project service returned an unexpected response.");
  }
  if (payload.project === null) return null;

  const validated = validateProjectJson(payload.project);
  if (
    !validated ||
    !isRecord(payload.project) ||
    typeof payload.project.id !== "string"
  ) {
    throw new Error("The saved project is incomplete or invalid.");
  }
  const visibility =
    payload.project.visibility === "PUBLIC" ? "PUBLIC" : "PRIVATE";
  const publishedAt =
    typeof payload.project.publishedAt === "string"
      ? payload.project.publishedAt
      : null;
  return {
    ...validated,
    id: payload.project.id,
    visibility,
    publishedAt,
  };
}

function readProjectsResponse(payload: unknown): DashboardProject[] {
  if (!isRecord(payload) || !Array.isArray(payload.projects)) {
    throw new Error("The project service returned an unexpected response.");
  }
  return payload.projects.map((rawProject) => {
    const project = readProjectResponse({ project: rawProject });
    if (!project) {
      throw new Error("The project service returned an incomplete project.");
    }
    return project;
  });
}

function formatSavedTime(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Time unavailable";
  return new Intl.DateTimeFormat(undefined, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function summarizeProjectParts(
  project: Pick<SavedProject, "parts">,
  devices: DeviceDefinition[],
): string {
  const deviceNames = [
    ...new Set(
      project.parts
        .map((part) => devices.find((device) => device.id === part.deviceId)?.name)
        .filter((name): name is string => Boolean(name)),
    ),
  ];
  const deviceSummary =
    deviceNames.length > 1
      ? `${deviceNames[0]} & ${deviceNames[deviceNames.length - 1]}`
      : deviceNames[0];
  return `${project.parts.length} ${
    project.parts.length === 1 ? "component" : "components"
  }${deviceSummary ? ` · ${deviceSummary}` : ""}`;
}

function matchesTemplateFilter(
  template: CircuitTemplate,
  filter: TemplateFilter,
): boolean {
  if (filter === "all") return true;
  if (filter === "beginner") return template.level === "Getting started";
  if (filter === "arduino") {
    return template.project.parts.some((part) =>
      part.deviceId.toLowerCase().includes("arduino"),
    );
  }
  return template.category.toLowerCase().includes("voltage");
}

function ProjectSkeleton({ mode }: { mode: "home" | "projects" }) {
  if (mode === "home") {
    return (
      <PanelSkeleton variant="dashboard" label="Loading your dashboard" />
    );
  }
  return (
    <section
      className="cb-app-skeleton projects"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <span className="sr-only">Loading your projects</span>
      <div className="cb-app-skeleton-heading">
        <span />
        <span />
      </div>
      <div className="cb-app-skeleton-grid">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index}>
            <span />
            <span />
            <span />
          </div>
        ))}
      </div>
    </section>
  );
}

export const DashboardClient: React.FC<{
  mode?: "home" | "projects";
}> = ({ mode = "home" }) => {
  const router = useRouter();
  const headerActionsTarget = useContext(AppHeaderActionsContext);
  const { data: sessionData } = authClient.useSession();
  const [projects, setProjects] = useState<DashboardProject[]>([]);
  const [devices, setDevices] = useState<DeviceDefinition[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [templateFilter, setTemplateFilter] = useState<TemplateFilter>("all");
  const [sortMode, setSortMode] = useState<SortMode>("recent");
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [isWorking, setIsWorking] = useState(false);
  const [creatingBlank, setCreatingBlank] = useState(false);
  const [creatingTemplateId, setCreatingTemplateId] = useState<string | null>(null);
  const [openingProjectId, setOpeningProjectId] = useState<string | null>(null);
  const [busyProjectId, setBusyProjectId] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [projectsPayload, devicesPayload] = await Promise.all([
          fetchJson("/api/projects"),
          fetchJson("/devices.json"),
        ]);
        const nextProjects = readProjectsResponse(projectsPayload);
        const nextDevices = validateDevicesRegistry(devicesPayload).devices;
        if (!active) return;
        setProjects(nextProjects);
        setDevices(nextDevices);
        setHasLoaded(true);
        setLoadError(null);
      } catch (error) {
        if (!active) return;
        setLoadError(
          error instanceof Error ? error.message : "Could not load your projects.",
        );
        setHasLoaded(true);
      } finally {
        if (active) setIsLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [reloadKey]);

  const retryLoad = () => {
    setLoadError(null);
    setIsLoading(true);
    setHasLoaded(false);
    setReloadKey((key) => key + 1);
  };

  const featuredProject = useMemo(
    () =>
      [...projects].sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      )[0] ?? null,
    [projects],
  );
  const openProject = useCallback(
    (project: DashboardProject) => {
      setOpeningProjectId(project.id);
      router.push(`/editor?projectId=${encodeURIComponent(project.id)}`);
    },
    [router],
  );
  const visibleProjects = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return projects
      .filter((project) => project.name.toLocaleLowerCase().includes(query))
      .sort((a, b) =>
        sortMode === "name"
          ? a.name.localeCompare(b.name)
          : new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
      );
  }, [projects, search, sortMode]);
  const recentProjects = useMemo(
    () =>
      [...projects]
        .sort(
          (a, b) =>
            new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
        )
        .filter((project) => project.id !== featuredProject?.id)
        .slice(0, 4),
    [projects, featuredProject],
  );
  const visibleTemplates = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return circuitTemplates.filter((template) =>
      `${template.title} ${template.summary} ${template.category} ${template.level}`
        .toLocaleLowerCase()
        .includes(query),
    );
  }, [search]);
  const starterTemplates = useMemo(
    () =>
      visibleTemplates.filter((template) =>
        matchesTemplateFilter(template, templateFilter),
      ),
    [visibleTemplates, templateFilter],
  );

  const exportProject = useCallback((project: DashboardProject) => {
    downloadProjectJson({
      version: 1,
      name: project.name,
      updatedAt: project.updatedAt,
      parts: project.parts,
      wires: project.wires,
      notes: project.notes,
      viewport: project.viewport,
    });
    setActionNotice("Project exported as JSON.");
    setActionError(null);
  }, []);

  const createProject = useCallback(async (
    source?: Pick<SavedProject, "name" | "parts" | "wires" | "notes" | "viewport">,
    options: { name?: string; notice?: string } = {},
  ): Promise<DashboardProject | null> => {
    setIsWorking(true);
    setActionError(null);
    setActionNotice(null);
    try {
      const createdPayload = serializeProject({
        name:
          options.name ??
          (source ? `Copy of ${source.name}` : "Untitled Circuit"),
        parts: source?.parts ?? [],
        wires: source?.wires ?? [],
        notes: source?.notes ?? [],
        viewport: source?.viewport ?? { panX: 0, panY: 0, zoom: 1 },
      });
      const response = await fetchJson("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(createdPayload),
      });
      const created = readProjectResponse(response);
      if (!created) throw new Error("The project service did not return the new project.");
      setProjects((current) =>
        [created, ...current.filter((item) => item.id !== created.id)].sort(
          (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
        ),
      );
      setActionNotice(
        options.notice ?? (source ? "Project duplicated." : "Project created."),
      );
      return created;
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Could not create project.");
      return null;
    } finally {
      setIsWorking(false);
    }
  }, []);

  const createFromTemplate = useCallback(
    async (template: CircuitTemplate) => {
      setCreatingTemplateId(template.id);
      try {
        const created = await createProject(template.project, {
          name: template.project.name,
          notice: `Created “${template.title}”.`,
        });
        if (created) openProject(created);
      } finally {
        setCreatingTemplateId(null);
      }
    },
    [createProject, openProject],
  );

  const startBlankProject = useCallback(async () => {
    setCreatingBlank(true);
    try {
      const created = await createProject();
      if (created) openProject(created);
    } finally {
      setCreatingBlank(false);
    }
  }, [createProject, openProject]);

  const duplicateProject = useCallback(
    async (project: DashboardProject) => {
      setBusyProjectId(project.id);
      try {
        await createProject(project);
      } finally {
        setBusyProjectId(null);
      }
    },
    [createProject],
  );

  const deleteProject = useCallback(async (project: DashboardProject) => {
    if (!window.confirm(`Delete “${project.name}”? This cannot be undone.`)) return;
    setIsWorking(true);
    setBusyProjectId(project.id);
    setActionError(null);
    setActionNotice(null);
    try {
      await fetchJson(`/api/projects/${encodeURIComponent(project.id)}`, {
        method: "DELETE",
      });
      setProjects((current) => current.filter((item) => item.id !== project.id));
      setActionNotice(`“${project.name}” deleted.`);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "Could not delete project.");
    } finally {
      setIsWorking(false);
      setBusyProjectId(null);
    }
  }, []);

  const changeProjectVisibility = useCallback(
    async (
      project: DashboardProject,
      visibility: "PRIVATE" | "PUBLIC",
    ) => {
      setIsWorking(true);
      setBusyProjectId(project.id);
      setActionError(null);
      setActionNotice(null);
      try {
        const body = await fetchJson(
          `/api/projects/${encodeURIComponent(project.id)}/visibility`,
          {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ visibility }),
          },
        );
        const saved = readProjectResponse(body);
        if (!saved) {
          throw new Error("The project service did not return the updated project.");
        }
        setProjects((current) =>
          current.map((item) => (item.id === saved.id ? saved : item)),
        );
        setActionNotice(
          visibility === "PUBLIC"
            ? "Project published to Community."
            : "Project made private.",
        );
      } catch (error) {
        setActionError(
          error instanceof Error
            ? error.message
            : "Could not update project visibility.",
        );
      } finally {
        setIsWorking(false);
        setBusyProjectId(null);
      }
    },
    [],
  );

  const renderProjectCard = (
    project: DashboardProject,
    cardViewMode: ViewMode = viewMode,
  ) => (
    <ProjectCard
      key={project.id}
      project={project}
      devices={devices}
      viewMode={cardViewMode}
      disabled={isWorking}
      busy={busyProjectId === project.id}
      onOpen={openProject}
      onExport={exportProject}
      onDuplicate={(target) => void duplicateProject(target)}
      onDelete={deleteProject}
      onVisibilityChange={changeProjectVisibility}
    />
  );
  const renderTemplateCard = (template: CircuitTemplate) => {
    const Icon =
      template.id === "led-current-limiter"
        ? Lightbulb
        : template.id === "measure-a-voltage-divider"
          ? Activity
          : SlidersHorizontal;
    const voltagePart = template.project.parts.find(
      (part) => typeof part.properties.voltage === "number",
    );
    const voltage =
      typeof voltagePart?.properties.voltage === "number"
        ? voltagePart.properties.voltage
        : null;
    const audience =
      template.level === "Getting started"
        ? "Beginner"
        : template.category === "Voltage and resistance"
          ? "Analog"
          : "Intermediate";
    const detail = [
      audience,
      voltage ? `${voltage}V DC` : null,
      `${template.project.parts.length} parts`,
    ]
      .filter(Boolean)
      .join(" · ");

    return (
      <button
        key={template.id}
        type="button"
        className="cb-home-template-card"
        disabled={isWorking}
        onClick={() => void createFromTemplate(template)}
      >
        <span className="cb-home-template-top">
          <span className="cb-home-template-icon" aria-hidden="true">
            <Icon size={17} strokeWidth={1.8} />
          </span>
          <ArrowRight size={15} aria-hidden="true" />
        </span>
        <span className="cb-home-template-copy">
          <strong>{template.title}</strong>
          <span className="cb-home-template-summary">
            {creatingTemplateId === template.id ? (
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <ResistorTraceLoader
                  decorative
                  variant="interactive"
                  width={22}
                  height={10}
                />
                <span>Opening project…</span>
              </span>
            ) : (
              detail
            )}
          </span>
        </span>
      </button>
    );
  };

  const headerActions =
    mode === "home" && headerActionsTarget
      ? createPortal(
          <div className="cb-app-page-heading-actions">
            <div
              className="cb-home-search"
              role="search"
              aria-label="Search circuits and templates"
            >
              <Search size={16} aria-hidden="true" />
              <Input
                type="search"
                aria-label="Search circuits and templates"
                placeholder="Search circuits, templates..."
                value={search}
                onChange={(event) => setSearch(event.target.value)}
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear dashboard search"
                  onClick={() => setSearch("")}
                >
                  <X size={15} aria-hidden="true" />
                </button>
              )}
            </div>
            <Button
              type="button"
              variant="circuitbench"
              size="auto"
              className="cb-dash-button primary"
              loading={creatingBlank}
              loadingLabel="Creating project…"
              loaderVariant="inverse"
              disabled={isWorking}
              onClick={() => void startBlankProject()}
            >
              <Plus size={16} aria-hidden="true" />
              <span>New project</span>
            </Button>
            <Link
              href="/profile"
              className="cb-home-account"
              aria-label="Profile and settings"
              title="Profile and settings"
            >
              {sessionData?.user ? (
                getInitials(sessionData.user.name, sessionData.user.email)
              ) : (
                <UserRound size={17} strokeWidth={1.8} aria-hidden="true" />
              )}
            </Link>
          </div>,
          headerActionsTarget,
        )
      : null;

  if (isLoading && !hasLoaded) {
    return (
      <>
        {headerActions}
        <main className={`cb-app-page${mode === "home" ? " cb-home-page" : ""}`}>
          <ProjectSkeleton mode={mode} />
        </main>
      </>
    );
  }
  if (loadError && projects.length === 0 && devices.length === 0) {
    return (
      <>
        {headerActions}
        <main className={`cb-app-page${mode === "home" ? " cb-home-page" : ""}`}>
          <section className="cb-app-state" role="alert">
            <AlertTriangle size={22} aria-hidden="true" />
            <h1>Workspace could not be loaded</h1>
            <p>{loadError}</p>
            <LoadingButton
              className="cb-dash-button primary"
              loading={isLoading}
              loadingLabel="Retrying workspace…"
              loaderVariant="inverse"
              onClick={retryLoad}
            >
              <RefreshCw size={15} aria-hidden="true" />
              <span>Retry</span>
            </LoadingButton>
          </section>
        </main>
      </>
    );
  }

  return (
    <>
      {headerActions}
      <main className={`cb-app-page${mode === "home" ? " cb-home-page" : ""}`}>
        {loadError && (
          <div className="cb-app-inline-error" role="alert">
            <AlertTriangle size={15} aria-hidden="true" />
            <span>Refresh failed: {loadError}</span>
            <button type="button" onClick={retryLoad} disabled={isLoading}>
              Retry
            </button>
          </div>
        )}

        {actionError && (
          <div className="cb-app-inline-error" role="alert">
            <AlertTriangle size={15} aria-hidden="true" />
            <span>{actionError}</span>
            <button type="button" onClick={() => setActionError(null)} aria-label="Dismiss error">
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}

        {actionNotice && (
          <p className="cb-app-action-notice" role="status" aria-live="polite">
            {actionNotice}
          </p>
        )}

        {mode === "home" ? (
          search.trim() ? (
            <div className="cb-home-search-results">
              <div className="cb-home-section-heading">
                <h2>Search results</h2>
                <button
                  type="button"
                  className="cb-home-text-button"
                  onClick={() => setSearch("")}
                >
                  Clear search
                </button>
              </div>
              {visibleProjects.length > 0 && (
                <section className="cb-home-section" aria-labelledby="cb-home-circuit-results">
                  <div className="cb-home-section-heading">
                    <h3 id="cb-home-circuit-results">Your circuits</h3>
                  </div>
                  <div className="cb-home-recent-grid">
                    {visibleProjects.map((project) =>
                      renderProjectCard(project, "grid"),
                    )}
                  </div>
                </section>
              )}
              {visibleTemplates.length > 0 && (
                <section className="cb-home-section" aria-labelledby="cb-home-template-results">
                  <div className="cb-home-section-heading">
                    <h3 id="cb-home-template-results">Templates</h3>
                  </div>
                  <div className="cb-home-template-grid">
                    {visibleTemplates.map(renderTemplateCard)}
                  </div>
                </section>
              )}
              {visibleProjects.length === 0 && visibleTemplates.length === 0 && (
                <div className="cb-app-state cb-app-no-results">
                  <Search size={21} aria-hidden="true" />
                  <h2>No matching circuits or templates</h2>
                  <p>Try a different search or clear your search.</p>
                  <button
                    type="button"
                    className="cb-dash-button subtle"
                    onClick={() => setSearch("")}
                  >
                    Clear search
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="cb-home-content">
              <div className="cb-home-grid">
                <section
                  className="cb-home-resume"
                  aria-labelledby="cb-home-resume-title"
                >
                  <h2 id="cb-home-resume-title">Continue</h2>
                  {featuredProject ? (
                    <article className="cb-home-resume-card">
                      <button
                        type="button"
                        className="cb-home-resume-preview"
                        onClick={() => openProject(featuredProject)}
                        aria-label={`Open ${featuredProject.name} in the editor`}
                      >
                        <CircuitPreview
                          project={featuredProject}
                          devices={devices}
                          compact
                        />
                      </button>
                      <div className="cb-home-resume-copy">
                        <span className="cb-home-resume-kicker">
                          <Check size={13} aria-hidden="true" />
                          Auto-saved{" "}
                          <time dateTime={featuredProject.updatedAt}>
                            {formatSavedTime(featuredProject.updatedAt)}
                          </time>
                        </span>
                        <h3>{featuredProject.name}</h3>
                        <p>
                          {summarizeProjectParts(featuredProject, devices)}
                        </p>
                        <LoadingButton
                          className="cb-dash-button primary"
                          loading={openingProjectId === featuredProject.id}
                          loadingLabel={`Opening ${featuredProject.name}…`}
                          loaderVariant="inverse"
                          onClick={() => openProject(featuredProject)}
                        >
                          <span>Resume project</span>
                          <Play size={14} fill="currentColor" aria-hidden="true" />
                        </LoadingButton>
                      </div>
                    </article>
                  ) : (
                    <div className="cb-home-empty">
                      <CircuitBoard
                        size={26}
                        strokeWidth={1.7}
                        aria-hidden="true"
                      />
                      <h3>No projects yet</h3>
                      <p>Start a circuit or choose a template.</p>
                      <LoadingButton
                        className="cb-dash-button primary"
                        loading={creatingBlank}
                        loadingLabel="Creating project…"
                        loaderVariant="inverse"
                        disabled={isWorking}
                        onClick={() => void startBlankProject()}
                      >
                        <Plus size={15} aria-hidden="true" />
                        <span>Create new project</span>
                      </LoadingButton>
                    </div>
                  )}
                </section>
                <nav
                  className="cb-home-shortcuts"
                  aria-label="More ways to start"
                >
                  <Link className="cb-home-shortcut template" href="/templates">
                    <span className="cb-home-shortcut-icon" aria-hidden="true">
                      <BookOpen size={19} strokeWidth={1.8} />
                    </span>
                    <span className="cb-home-shortcut-copy">
                      <strong>Start from a template</strong>
                      <span>
                        Explore working circuits and build on them.
                      </span>
                    </span>
                    <ArrowRight size={17} aria-hidden="true" />
                  </Link>
                  <Link className="cb-home-shortcut projects" href="/projects">
                    <span className="cb-home-shortcut-icon" aria-hidden="true">
                      <FolderOpen size={19} strokeWidth={1.8} />
                    </span>
                    <span className="cb-home-shortcut-copy">
                      <strong>Find a project</strong>
                      <span>Search and sort your saved circuits.</span>
                    </span>
                    <ArrowRight size={17} aria-hidden="true" />
                  </Link>
                </nav>
              </div>

              {recentProjects.length > 0 && (
                <section
                  className="cb-home-section"
                  aria-labelledby="cb-home-recent-title"
                >
                  <div className="cb-home-section-heading">
                    <h2 id="cb-home-recent-title">Recent projects</h2>
                    <Link href="/projects" className="cb-home-text-link">
                      View all <ArrowRight size={14} aria-hidden="true" />
                    </Link>
                  </div>
                  <div className="cb-home-recent-grid">
                    {recentProjects.map((project) =>
                      renderProjectCard(project, "grid"),
                    )}
                  </div>
                </section>
              )}

              <section
                className="cb-home-section"
                aria-labelledby="cb-home-templates-title"
              >
                <div className="cb-home-section-heading">
                  <h2 id="cb-home-templates-title">Starter templates</h2>
                  <div
                    className="cb-home-template-filters"
                    role="group"
                    aria-label="Filter starter templates"
                  >
                    {templateFilters.map((filter) => (
                      <button
                        key={filter.id}
                        type="button"
                        aria-pressed={templateFilter === filter.id}
                        onClick={() => setTemplateFilter(filter.id)}
                      >
                        {filter.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="cb-home-template-grid">
                  {starterTemplates.length > 0 ? (
                    starterTemplates.map(renderTemplateCard)
                  ) : (
                    <p className="cb-home-template-empty">
                      No templates in this category yet.
                    </p>
                  )}
                </div>
              </section>
            </div>
          )
        ) : (
          <section className="cb-project-library" aria-label="Your projects">
            <div className="cb-dash-project-controls">
              <Button
                type="button"
                variant="circuitbench"
                size="auto"
                className="cb-dash-button primary"
                loading={creatingBlank}
                loadingLabel="Creating project…"
                loaderVariant="inverse"
                disabled={isWorking}
                onClick={() => void startBlankProject()}
              >
                <Plus size={16} aria-hidden="true" />
                <span>New project</span>
              </Button>
              <div className="cb-dash-project-filter-controls">
                <label className="cb-dash-search">
                  <Search size={16} aria-hidden="true" />
                  <span className="sr-only">Search projects by name</span>
                  <input
                    type="search"
                    placeholder="Search projects"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                  />
                  {search && (
                    <button
                      type="button"
                      aria-label="Clear project search"
                      onClick={() => setSearch("")}
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  )}
                </label>
                <label className="cb-dash-sort">
                  <span className="sr-only">Sort projects</span>
                  <select
                    value={sortMode}
                    onChange={(event) => setSortMode(event.target.value as SortMode)}
                  >
                    <option value="recent">Last edited</option>
                    <option value="name">Name</option>
                  </select>
                </label>
                <div className="cb-dash-view-toggle" role="group" aria-label="Project layout">
                  <button
                    type="button"
                    aria-label="Grid view"
                    aria-pressed={viewMode === "grid"}
                    onClick={() => setViewMode("grid")}
                  >
                    <LayoutGrid size={17} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="List view"
                    aria-pressed={viewMode === "list"}
                    onClick={() => setViewMode("list")}
                  >
                    <List size={17} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            {visibleProjects.length > 0 ? (
              <div className={`cb-dash-project-grid ${viewMode}`}>
                {visibleProjects.map((project) =>
                  renderProjectCard(project, viewMode),
                )}
              </div>
            ) : projects.length > 0 ? (
              <div className="cb-app-state cb-app-no-results">
                <Search size={21} aria-hidden="true" />
                <h2>No matching projects</h2>
                <p>Try another name or clear your search.</p>
                <button
                  type="button"
                  className="cb-dash-button subtle"
                  onClick={() => setSearch("")}
                >
                  Clear search
                </button>
              </div>
            ) : (
              <div className="cb-app-state cb-app-empty">
                <CircuitBoard size={26} strokeWidth={1.7} aria-hidden="true" />
                <h2>No projects yet</h2>
                <p>Use New project to start your first circuit.</p>
              </div>
            )}
          </section>
        )}
      </main>
    </>
  );
};
