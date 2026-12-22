"use client";

import { WorkspaceViewMenu } from "./WorkspaceViewMenu";
import { MAX_PROJECT_NAME_LENGTH } from "../utils/storage";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import {
  Check,
  CircleHelp,
  User,
  Volume2,
  VolumeX,
} from "lucide-react";
import { authClient } from "../lib/auth-client";
import { BRAND_NAME } from "../lib/brand";
import { getInitials } from "../lib/utils";
import { useCircuitStore } from "../store/useCircuitStore";
import { navigationConfig } from "../config/navigation";
import { ReadyCheckIcon, ResistorTraceLoader } from "./ui/CircuitLoader";
import { UserAvatar } from "./UserAvatar";

export const TopBar: React.FC = () => {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const activeProjectId = searchParams.get("projectId");
  const isNewProject = searchParams.get("new") === "1" && !activeProjectId;
  const projectName = useCircuitStore((s) => s.projectName);
  const setProjectName = useCircuitStore((s) => s.setProjectName);
  const lastSavedAt = useCircuitStore((s) => s.lastSavedAt);
  const saveStatus = useCircuitStore((s) => s.saveStatus);
  const setViewTransition = useCircuitStore((s) => s.setViewTransition);
  const [isEditingProjectName, setIsEditingProjectName] = useState(false);
  const [projectNameDraft, setProjectNameDraft] = useState(projectName);

  const sfxEnabled = useCircuitStore((s) => s.sfxEnabled);
  const toggleSfx = useCircuitStore((s) => s.toggleSfx);

  const { data: sessionData } = authClient.useSession();
  const user = sessionData?.user;

  const finishProjectNameEdit = () => {
    const nextName = projectNameDraft.trim() || projectName;
    setProjectName(nextName);
    setProjectNameDraft(nextName);
    setIsEditingProjectName(false);
  };

  const cancelProjectNameEdit = () => {
    setProjectNameDraft(projectName);
    setIsEditingProjectName(false);
  };

  return (
    <div className="cb-topbar-controls">
      <div className="cb-topbar-left">
        {isEditingProjectName ? (
          <input
            autoFocus
            className="cb-project-name-input"
            type="text"
            aria-label="Project title"
            maxLength={MAX_PROJECT_NAME_LENGTH}
            value={projectNameDraft}
            onChange={(event) => setProjectNameDraft(event.target.value)}
            onBlur={finishProjectNameEdit}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                event.currentTarget.blur();
              } else if (event.key === "Escape") {
                event.preventDefault();
                cancelProjectNameEdit();
              }
            }}
          />
        ) : (
          <button
            type="button"
            className="cb-project-name"
            aria-label={`Edit project title: ${projectName}`}
            title="Click to edit project title"
            onClick={() => {
              setProjectNameDraft(projectName);
              setIsEditingProjectName(true);
            }}
          >
            <span className="cb-project-name-text">{projectName}</span>
          </button>
        )}

        {(saveStatus !== "idle" || lastSavedAt) && (
          <span
            className="cb-save-status"
            role="status"
            aria-live="polite"
            style={
              saveStatus === "error"
                ? { color: "var(--danger)" }
                : saveStatus === "saved"
                  ? { color: "var(--sim-green)" }
                  : undefined
            }
          >
            {saveStatus === "saving" ? (
              <>
                <ResistorTraceLoader
                  decorative
                  variant="interactive"
                  width={24}
                  height={11}
                />
                <span>Saving project…</span>
              </>
            ) : saveStatus === "saved" ? (
              <>
                <ReadyCheckIcon decorative width={14} height={14} />
                <span>Project saved.</span>
              </>
            ) : saveStatus === "error" ? (
              <span>Save failed.</span>
            ) : (
              <>
                <Check size={12} strokeWidth={2.2} aria-hidden="true" />
                <span>Auto-saved {lastSavedAt}</span>
              </>
            )}
          </span>
        )}
      </div>

      <div className="cb-topbar-right">
        <nav className="cb-view-tabs" aria-label="Workspace view">
          {navigationConfig.workspaceViews.map((tab) => {
            const Icon = tab.icon;
            return (
              <Link
                key={tab.href}
                href={
                  activeProjectId
                    ? `${tab.href}?projectId=${encodeURIComponent(activeProjectId)}`
                    : isNewProject
                      ? `${tab.href}?new=1`
                      : tab.href
                }
                className={`cb-view-tab ${pathname === tab.href ? "active" : ""}`}
                aria-current={pathname === tab.href ? "page" : undefined}
                onClick={() => {
                  if (pathname !== tab.href) {
                    setViewTransition(tab.viewMode);
                  }
                }}
              >
                <Icon size={14} strokeWidth={1.75} aria-hidden="true" />
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </nav>
        {pathname === "/editor" && <WorkspaceViewMenu />}
        <Link
          href="/disclaimer"
          target="_blank"
          rel="noopener noreferrer"
          className="cb-file-btn cb-simulation-help"
          title="Simulation limitations"
          aria-label="Simulation limitations (opens in a new tab)"
        >
          <CircleHelp size={16} strokeWidth={1.75} aria-hidden="true" />
        </Link>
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
        <Link
          href="/dashboard"
          className="cb-avatar"
          title={
            user
              ? `Signed in as ${user.email} — Account`
              : `Sign in to ${BRAND_NAME}`
          }
          aria-label={
            user
              ? `Signed in as ${user.name || user.email}, open dashboard`
              : `Open ${BRAND_NAME} dashboard`
          }
        >
          {user ? (
            <span className="cb-avatar-initials">
              <UserAvatar image={user.image} initials={getInitials(user.name, user.email)} />
            </span>
          ) : (
            <User size={15} strokeWidth={1.75} />
          )}
        </Link>
      </div>
    </div>
  );
};
