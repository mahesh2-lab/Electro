"use client";

import React, {
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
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
  Search,
  SlidersHorizontal,
  X,
  Play,
} from "lucide-react";
import { circuitTemplates, type CircuitTemplate } from "../content/templates";
import { CircuitPreview } from "./CircuitPreview";
import { AppHeaderActionsContext } from "./AppHeaderActionsContext";
import { ProjectTime } from "./ProjectTime";
import { ProjectCard } from "./ProjectCard";
import { Button } from "./ui/button";
import {
  LoadingButton,
  ResistorTraceLoader,
} from "./ui/CircuitLoader";
import { Input } from "./ui/input";
import type { DeviceDefinition, SavedProject } from "../types/circuit";
import type { DashboardProject } from "../types/dashboard-project";
import {
  buildDashboardSearchParams,
  parseDashboardQuery,
  type SortMode,
} from "../lib/dashboardQuery";
import { useProjectActions } from "./useProjectActions";
import { UserAvatar } from "./UserAvatar";

type ViewMode = "grid" | "list";
type TemplateFilter = "all" | "beginner" | "arduino" | "analog";

export interface InitialDashboardData {
  initials: string;
  image?: string | null;
  projects: DashboardProject[];
  unavailable: string[];
  hasMore: boolean;
  query: string;
  sortMode: SortMode;
  page: number;
}

const templateFilters: { id: TemplateFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "beginner", label: "Beginner" },
  { id: "arduino", label: "Arduino" },
  { id: "analog", label: "Analog" },
];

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

export const DashboardClient: React.FC<{
  mode: "home" | "projects";
  initialData: InitialDashboardData;
  initialDevices: DeviceDefinition[];
}> = ({ mode, initialData, initialDevices: devices }) => {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const headerActionsTarget = useContext(AppHeaderActionsContext);
  const { projects, unavailable, hasMore, query, sortMode, page, initials } = initialData;
  const [isLoading, startTransition] = useTransition();
  const [search, setSearchText] = useState(query);
  const [visibilityFilter, setVisibilityFilter] = useState<"all" | "PRIVATE" | "PUBLIC">("all");
  const searchTimer = useRef<number | undefined>(undefined);
  const viewMode: ViewMode = params.get("view") === "list" ? "list" : "grid";
  const templateFilter = templateFilters.find(filter => filter.id === params.get("filter"))?.id ?? "all";

  // Layout preferences don't affect server data.
  function setPreference(key: "view" | "filter", value: string) {
    const url = new URL(window.location.href);
    if (value === "grid" || value === "all") url.searchParams.delete(key);
    else url.searchParams.set(key, value);
    window.history.replaceState(null, "", url);
  }

  const navigate = useCallback((search: string, sort: SortMode, page: number) => {
    window.clearTimeout(searchTimer.current);
    const next = buildDashboardSearchParams(parseDashboardQuery({search, sort, page: String(page)}));
    const current = new URLSearchParams(window.location.search);
    for (const key of ["view", "filter"]) {
      const value = current.get(key);
      if (value) next.set(key, value);
    }
    const target = next.size ? pathname + "?" + next : pathname;
    startTransition(() => router.replace(target, { scroll: false }));
  }, [pathname, router]);

  function setSearch(value: string) {
    setSearchText(value);
    window.clearTimeout(searchTimer.current);
    if (!value.trim()) navigate("", sortMode, 0);
    else searchTimer.current = window.setTimeout(() => navigate(value, sortMode, 0), 200);
  }

  useEffect(() => {
    const onPopState = () => {
      window.clearTimeout(searchTimer.current);
      setSearchText(new URLSearchParams(window.location.search).get("search") ?? "");
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.clearTimeout(searchTimer.current);
      window.removeEventListener("popstate", onPopState);
    };
  }, []);

  const retryLoad = useCallback(() => {
    startTransition(() => router.refresh());
  }, [router]);

  const {
    pending, feedback, dismissFeedback, openProject, startBlankProject,
    exportProject, duplicateProject, createFromTemplate, deleteProject, changeProjectVisibility,
  } = useProjectActions(() => {
    if (page > 0) navigate(query, sortMode, 0);
    else retryLoad();
  }, retryLoad);
  const isWorking = pending !== null;
  const creatingBlank = pending?.kind === "blank";
  const privateCount = projects.filter((p) => p.visibility !== "PUBLIC").length;
  const publicCount = projects.filter((p) => p.visibility === "PUBLIC").length;
  const visibleProjects =
    visibilityFilter === "all"
      ? projects
      : projects.filter((p) =>
          visibilityFilter === "PUBLIC"
            ? p.visibility === "PUBLIC"
            : p.visibility !== "PUBLIC",
        );

  const featuredProject = projects[0];
  const pagination = (page > 0 || hasMore) && (
    <nav className="cb-dash-project-filter-controls" aria-label="Project pages">
      <button className="cb-dash-button subtle" disabled={isLoading || page === 0}
        onClick={() => navigate(search, sortMode, page - 1)}>Previous</button>
      <span aria-live="polite">Page {page + 1}</span>
      <button className="cb-dash-button subtle" disabled={isLoading || !hasMore}
        onClick={() => navigate(search, sortMode, page + 1)}>Next</button>
    </nav>
  );
  const recentProjects = projects.slice(1, 5);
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
      busy={pending?.kind === "project" && pending.id === project.id}
      onOpen={openProject}
      onExport={exportProject}
      onDuplicate={duplicateProject}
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
            {pending?.kind === "template" && pending.id === template.id ? (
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
                id="cb-dashboard-search"
                name="dashboardSearch"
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
              <UserAvatar image={initialData.image} initials={initials} size={36} />
            </Link>
          </div>,
          headerActionsTarget,
        )
      : null;

  return (
    <>
      {headerActions}
      <main aria-busy={isLoading} className={`cb-app-page${mode === "home" ? " cb-home-page" : ""}`}>
        <h1 className="sr-only">{mode === "home" ? "Home" : "My Projects"}</h1>
        {unavailable.length > 0 && (
          <div className="cb-app-inline-error" role="status">
            <span>Preview unavailable for {unavailable.join(", ")}. Saved data has been kept.</span>
            <button type="button" onClick={retryLoad} disabled={isLoading}>Retry</button>
          </div>
        )}

        {feedback?.kind === "error" && (
          <div className="cb-app-inline-error" role="alert">
            <AlertTriangle size={15} aria-hidden="true" />
            <span>{feedback.message}</span>
            <button type="button" onClick={dismissFeedback} aria-label="Dismiss error">
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}

        {feedback?.kind === "success" && (
          <p className="cb-app-action-notice" role="status" aria-live="polite">
            {feedback.message}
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
              {(projects.length > 0 || unavailable.length > 0) && (
                <section className="cb-home-section" aria-labelledby="cb-home-circuit-results">
                  <div className="cb-home-section-heading">
                    <h3 id="cb-home-circuit-results">Your circuits</h3>
                    {pagination}
                  </div>
                  <div className="cb-home-recent-grid">
                    {projects.map((project) =>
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
              {projects.length === 0 && !unavailable.length && visibleTemplates.length === 0 && (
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
                        disabled={isWorking}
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
                          <ProjectTime value={featuredProject.updatedAt} format="time" />
                        </span>
                        <h3>{featuredProject.name}</h3>
                        <p>
                          {summarizeProjectParts(featuredProject, devices)}
                        </p>
                        <LoadingButton
                          className="cb-dash-button primary"
                          disabled={isWorking}
                          loading={pending?.kind === "open" && pending.id === featuredProject.id}
                          loadingLabel={`Opening ${featuredProject.name}…`}
                          loaderVariant="inverse"
                          onClick={() => openProject(featuredProject)}
                        >
                          <span>Resume project</span>
                          <Play size={14} fill="currentColor" aria-hidden="true" />
                        </LoadingButton>
                      </div>
                    </article>
                  ) : unavailable.length ? null : (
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
                        onClick={() => setPreference("filter", filter.id)}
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
                    id="cb-projects-search"
                    name="projectSearch"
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
                    id="cb-projects-sort"
                    name="projectSort"
                    value={sortMode}
                    onChange={(event) => navigate(search, event.target.value as SortMode, 0)}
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
                    onClick={() => setPreference("view", "grid")}
                  >
                    <LayoutGrid size={17} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="List view"
                    aria-pressed={viewMode === "list"}
                    onClick={() => setPreference("view", "list")}
                  >
                    <List size={17} aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>

            {projects.length > 0 && (
              <div className="cb-toolbar-filter-row" aria-label="Filter projects by visibility">
                <div className="cb-filter-pills" role="group" aria-label="Visibility filter">
                  <button
                    type="button"
                    className={visibilityFilter === "all" ? "is-active" : undefined}
                    aria-pressed={visibilityFilter === "all"}
                    onClick={() => setVisibilityFilter("all")}
                  >
                    All <span className="cb-filter-pill-count">{projects.length}</span>
                  </button>
                  <button
                    type="button"
                    className={visibilityFilter === "PRIVATE" ? "is-active" : undefined}
                    aria-pressed={visibilityFilter === "PRIVATE"}
                    onClick={() => setVisibilityFilter("PRIVATE")}
                  >
                    Private <span className="cb-filter-pill-count">{privateCount}</span>
                  </button>
                  <button
                    type="button"
                    className={visibilityFilter === "PUBLIC" ? "is-active" : undefined}
                    aria-pressed={visibilityFilter === "PUBLIC"}
                    onClick={() => setVisibilityFilter("PUBLIC")}
                  >
                    Public <span className="cb-filter-pill-count">{publicCount}</span>
                  </button>
                </div>
              </div>
            )}

            {pagination}
            {visibleProjects.length > 0 ? (
              <div className={`cb-dash-project-grid ${viewMode}`}>
                {visibleProjects.map((project) =>
                  renderProjectCard(project, viewMode),
                )}
              </div>
            ) : projects.length > 0 && visibilityFilter !== "all" ? (
              <div className="cb-app-state cb-app-no-results">
                <Search size={21} aria-hidden="true" />
                <h2>No {visibilityFilter === "PUBLIC" ? "public" : "private"} projects</h2>
                <p>Switch back to All to see the rest of your circuits.</p>
                <button
                  type="button"
                  className="cb-dash-button subtle"
                  onClick={() => setVisibilityFilter("all")}
                >
                  Show all projects
                </button>
              </div>
            ) : unavailable.length ? null : query ? (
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
