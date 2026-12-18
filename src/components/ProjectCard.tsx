"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import {
  ArrowRight,
  Copy,
  Download,
  Globe2,
  Lock,
  MoreVertical,
  Trash2,
} from "lucide-react";
import { ProjectTime } from "./ProjectTime";
import { CircuitPreview } from "./CircuitPreview";
import { LoadingButton } from "./ui/CircuitLoader";
import type { DeviceDefinition } from "../types/circuit";
import type { DashboardProject } from "../types/dashboard-project";

type ProjectCardView = "grid" | "list";

interface ProjectActionMenuProps {
  projectName: string;
  visibility: "PRIVATE" | "PUBLIC";
  disabled?: boolean;
  busy?: boolean;
  onExport: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onVisibilityChange: (visibility: "PRIVATE" | "PUBLIC") => void;
}

const ProjectActionMenu: React.FC<ProjectActionMenuProps> = ({
  projectName,
  visibility,
  disabled = false,
  busy = false,
  onExport,
  onDuplicate,
  onDelete,
  onVisibilityChange,
}) => {
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const menuRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const runAction = (action: () => void) => {
    setOpen(false);
    action();
  };

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  return (
    <div className="cb-dash-menu" ref={menuRef}>
      <LoadingButton
        ref={triggerRef}
        className="cb-dash-icon-button"
        aria-label={`Actions for ${projectName}`}
        aria-expanded={open}
        aria-controls={menuId}
        iconOnly
        loading={busy}
        loadingLabel={`Updating ${projectName}…`}
        loaderVariant="ink"
        disabled={disabled}
        onClick={() => setOpen((value) => !value)}
      >
        <MoreVertical size={18} aria-hidden="true" />
      </LoadingButton>
      {open && (
        <div
          id={menuId}
          className="cb-dash-menu-popover"
          aria-label={`Actions for ${projectName}`}
        >
          <button type="button" disabled={disabled} onClick={() => runAction(onDuplicate)}>
            <Copy size={14} />
            Duplicate
          </button>
          <button type="button" disabled={disabled} onClick={() => runAction(onExport)}>
            <Download size={14} />
            Export JSON
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() =>
              runAction(() =>
                onVisibilityChange(visibility === "PUBLIC" ? "PRIVATE" : "PUBLIC"),
              )
            }
          >
            {visibility === "PUBLIC" ? <Lock size={14} /> : <Globe2 size={14} />}
            {visibility === "PUBLIC" ? "Make private" : "Publish public"}
          </button>
          <button
            type="button"
            className="cb-dash-delete-action"
            disabled={disabled}
            onClick={() => runAction(onDelete)}
          >
            <Trash2 size={14} />
            Delete
          </button>
        </div>
      )}
    </div>
  );
};

interface ProjectCardProps {
  project: DashboardProject;
  devices: DeviceDefinition[];
  viewMode: ProjectCardView;
  disabled?: boolean;
  busy?: boolean;
  onOpen: (project: DashboardProject) => void;
  onExport: (project: DashboardProject) => void;
  onDuplicate: (project: DashboardProject) => void;
  onDelete: (project: DashboardProject) => void;
  onVisibilityChange: (
    project: DashboardProject,
    visibility: "PRIVATE" | "PUBLIC",
  ) => void;
}

export const ProjectCard: React.FC<ProjectCardProps> = React.memo(
  function ProjectCard({
    project,
    devices,
    viewMode,
    disabled,
    busy = false,
    onOpen,
    onExport,
    onDuplicate,
    onDelete,
    onVisibilityChange,
  }) {
    return (
      <article className={`cb-dash-project-card ${viewMode}`}>
        <button
          type="button"
          className="cb-dash-project-card-main"
          disabled={disabled}
          onClick={() => onOpen(project)}
          aria-label={`Open ${project.name}`}
        >
          <CircuitPreview project={project} devices={devices} compact />
          <div className="cb-dash-project-card-copy">
            <div className="cb-dash-project-title-row">
              <h3>{project.name}</h3>
            </div>
            <p className="cb-dash-project-summary cb-dash-project-visibility">
              {project.visibility === "PUBLIC" ? (
                <>
                  <Globe2 size={12} strokeWidth={1.8} aria-hidden="true" />
                  <span>Public</span>
                </>
              ) : (
                <>
                  <Lock size={12} strokeWidth={1.8} aria-hidden="true" />
                  <span>Private</span>
                </>
              )}
            </p>
            <div className="cb-dash-project-meta">
              <span className="cb-dash-project-edited">
                <ProjectTime value={project.updatedAt} format="relative" />
              </span>
              <span className="cb-dash-project-open" aria-hidden="true">
                <ArrowRight size={15} />
              </span>
            </div>
          </div>
        </button>
        <div className="cb-dash-project-actions">
          <ProjectActionMenu
            projectName={project.name}
            visibility={project.visibility}
            disabled={disabled}
            busy={busy}
            onExport={() => onExport(project)}
            onDuplicate={() => onDuplicate(project)}
            onDelete={() => onDelete(project)}
            onVisibilityChange={(visibility) =>
              onVisibilityChange(project, visibility)
            }
          />
        </div>
      </article>
    );
  },
);

ProjectCard.displayName = "ProjectCard";
