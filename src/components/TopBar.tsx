"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Check,
  CircuitBoard,
  Cpu,
  FilePlus2,
  FolderOpen,
  Layers,
  Pencil,
  Save,
  SlidersHorizontal,
  User,
  Volume2,
  VolumeX,
  Workflow,
} from "lucide-react";
import { useCircuitStore } from "../store/useCircuitStore";
import { ViewMode } from "../types/circuit";
import {
  downloadProjectJson,
  formatSavedTime,
  serializeProject,
  validateProjectJson,
} from "../utils/storage";

export const TopBar: React.FC = () => {
  const pathname = usePathname();
  const projectName = useCircuitStore((s) => s.projectName);
  const setProjectName = useCircuitStore((s) => s.setProjectName);
  const lastSavedAt = useCircuitStore((s) => s.lastSavedAt);

  const parts = useCircuitStore((s) => s.parts);
  const wires = useCircuitStore((s) => s.wires);
  const notes = useCircuitStore((s) => s.notes);
  const viewport = useCircuitStore((s) => s.viewport);
  const loadProjectData = useCircuitStore((s) => s.loadProjectData);
  const resetProject = useCircuitStore((s) => s.resetProject);
  const setLastSavedAt = useCircuitStore((s) => s.setLastSavedAt);
  const lastManualSaveAt = useCircuitStore((s) => s.lastManualSaveAt);
  const markManualSave = useCircuitStore((s) => s.markManualSave);
  const sfxEnabled = useCircuitStore((s) => s.sfxEnabled);
  const toggleSfx = useCircuitStore((s) => s.toggleSfx);

  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(projectName);
  const [justSaved, setJustSaved] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (!lastManualSaveAt) return;
    const showTimer = window.setTimeout(() => setJustSaved(true), 0);
    const hideTimer = window.setTimeout(() => setJustSaved(false), 1400);
    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(hideTimer);
    };
  }, [lastManualSaveAt]);

  const startEdit = () => {
    setDraftName(projectName);
    setEditing(true);
  };

  const commitEdit = () => {
    setProjectName(draftName);
    setEditing(false);
  };

  const handleSaveJson = () => {
    const payload = serializeProject({
      name: projectName,
      parts,
      wires,
      notes,
      viewport,
    });
    downloadProjectJson(payload);
    setLastSavedAt(formatSavedTime());
    markManualSave();
  };

  const handleLoadJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const valid = validateProjectJson(parsed);
        if (valid) {
          loadProjectData(valid);
        } else {
          alert("Invalid CircuitBench JSON file.");
        }
      } catch {
        alert("Could not parse JSON file.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleNewProject = () => {
    if (parts.length > 0 || wires.length > 0 || notes.length > 0) {
      if (
        !window.confirm(
          "Start a new project? Unsaved changes in the workspace will be cleared.",
        )
      ) {
        return;
      }
    }
    resetProject();
  };

  const tabs: {
    id: ViewMode;
    href: string;
    label: string;
    icon: React.ReactNode;
  }[] = [
    {
      id: "circuit",
      href: "/",
      label: "Circuit",
      icon: <CircuitBoard size={14} strokeWidth={1.75} />,
    },
    {
      id: "schematic",
      href: "/schematic",
      label: "Schematic",
      icon: <Workflow size={14} strokeWidth={1.75} />,
    },
    {
      id: "components",
      href: "/components",
      label: "Component List",
      icon: <Layers size={14} strokeWidth={1.75} />,
    },
    {
      id: "admin",
      href: "/admin",
      label: "Admin",
      icon: <SlidersHorizontal size={14} strokeWidth={1.75} />,
    },
  ];

  return (
    <header className="cb-topbar">
      <div className="cb-topbar-left">
        <div className="cb-logo" title="CircuitBench">
          <div className="cb-logo-badge">
            <Cpu size={16} strokeWidth={1.85} />
          </div>
          <span>CircuitBench</span>
        </div>

        <div className="cb-divider-v" />

        {editing ? (
          <input
            className="cb-project-name-input"
            value={draftName}
            autoFocus
            onChange={(e) => setDraftName(e.target.value)}
            onBlur={commitEdit}
            onKeyDown={(e) => {
              if (e.key === "Enter") commitEdit();
              if (e.key === "Escape") setEditing(false);
            }}
            aria-label="Project name"
          />
        ) : (
          <button
            type="button"
            className="cb-project-name-btn"
            onClick={startEdit}
            title="Click to rename project"
          >
            <span className="cb-project-name-text">{projectName}</span>
            <Pencil
              size={12}
              strokeWidth={1.75}
              className="cb-project-edit-icon"
            />
          </button>
        )}

        {lastSavedAt && (
          <span className="cb-save-status">
            <Check size={12} strokeWidth={2.2} />
            <span>Saved {lastSavedAt}</span>
          </span>
        )}
      </div>

      <nav className="cb-view-tabs" aria-label="Workspace view">
        {tabs.map((tab) => (
          <Link
            key={tab.id}
            href={tab.href}
            className={`cb-view-tab ${pathname === tab.href ? "active" : ""}`}
            aria-current={pathname === tab.href ? "page" : undefined}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </Link>
        ))}
      </nav>

      <div className="cb-topbar-right">
        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          style={{ display: "none" }}
          onChange={handleLoadJson}
        />
        <div className="cb-file-cluster">
          <button
            type="button"
            className="cb-file-btn"
            title="New Project"
            id="cb-new-btn"
            onClick={handleNewProject}
          >
            <FilePlus2 size={14} strokeWidth={1.75} />
            <span className="cb-file-label">New</span>
          </button>
          <button
            type="button"
            className="cb-file-btn"
            title="Load Project JSON"
            id="cb-load-btn"
            onClick={() => fileInputRef.current?.click()}
          >
            <FolderOpen size={14} strokeWidth={1.75} />
            <span className="cb-file-label">Load</span>
          </button>
          <button
            type="button"
            className={`cb-file-btn ${justSaved ? "confirmed" : ""}`}
            style={{ minWidth: 74, justifyContent: "center" }}
            title="Save Project JSON (Ctrl+S)"
            id="cb-save-btn"
            onClick={handleSaveJson}
          >
            {justSaved ? (
              <Check size={14} strokeWidth={2.2} />
            ) : (
              <Save size={14} strokeWidth={1.75} />
            )}
            <span className="cb-file-label">{justSaved ? "Saved" : "Save"}</span>
          </button>
        </div>
        <button
          type="button"
          className="cb-file-btn"
          style={{ padding: "0 8px" }}
          onClick={toggleSfx}
          title={sfxEnabled ? "Mute Sound Effects" : "Enable Sound Effects"}
          aria-label={sfxEnabled ? "Mute sound effects" : "Enable sound effects"}
          aria-pressed={sfxEnabled}
        >
          {sfxEnabled ? (
            <Volume2 size={14} strokeWidth={1.75} />
          ) : (
            <VolumeX size={14} strokeWidth={1.75} />
          )}
        </button>
        <div
          className="cb-avatar"
          title="Engineer Workspace (Local)"
          aria-label="User workspace"
        >
          <User size={15} strokeWidth={1.75} />
        </div>
      </div>
    </header>
  );
};
