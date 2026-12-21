"use client";

import Link from "next/link";
import { Check, Copy, Pencil } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { UserAvatar } from "./UserAvatar";
import {
  updateProfileName,
  updateUsername,
} from "../app/(app)/(workspace)/profile/actions";

function getInitials(name: string, email: string): string {
  const source = name.trim() || email.trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function AccountSettings({
  userId,
  name: initialName,
  username: initialUsername,
  email,
  image,
  emailVerified,
  memberSince,
  projectCount,
}: {
  userId: string;
  name: string;
  username: string | null;
  email: string;
  image?: string | null;
  emailVerified: boolean;
  memberSince: string;
  projectCount: number;
}) {
  const [name, setName] = useState(initialName);
  const [draft, setDraft] = useState(initialName);
  const [editing, setEditing] = useState(false);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [savedNote, setSavedNote] = useState(false);

  const [username, setUsername] = useState(initialUsername ?? "");
  const [usernameDraft, setUsernameDraft] = useState(initialUsername ?? "");
  const [editingUsername, setEditingUsername] = useState(false);
  const [usernamePending, startUsernameTransition] = useTransition();
  const [usernameError, setUsernameError] = useState<string | null>(null);
  const [usernameSavedNote, setUsernameSavedNote] = useState(false);

  const [copied, setCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const usernameInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) inputRef.current?.focus();
  }, [editing]);

  useEffect(() => {
    if (editingUsername) usernameInputRef.current?.focus();
  }, [editingUsername]);

  useEffect(() => {
    if (!savedNote) return;
    const timer = window.setTimeout(() => setSavedNote(false), 2200);
    return () => window.clearTimeout(timer);
  }, [savedNote]);

  useEffect(() => {
    if (!usernameSavedNote) return;
    const timer = window.setTimeout(() => setUsernameSavedNote(false), 2200);
    return () => window.clearTimeout(timer);
  }, [usernameSavedNote]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  function startEditing() {
    setDraft(name);
    setError(null);
    setSavedNote(false);
    setEditing(true);
  }

  function cancelEditing() {
    setDraft(name);
    setError(null);
    setEditing(false);
  }

  function submitName(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) {
      setError("Display name cannot be empty.");
      return;
    }
    if (trimmed === name) {
      setEditing(false);
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        const result = await updateProfileName(userId, trimmed);
        if (result.error || !result.name) {
          setError(result.error ?? "Couldn’t update your name. Please try again.");
          return;
        }
        setName(result.name);
        setDraft(result.name);
        setEditing(false);
        setSavedNote(true);
      } catch {
        setError("Couldn’t reach the server. Check your connection and try again.");
      }
    });
  }

  function startEditingUsername() {
    setUsernameDraft(username);
    setUsernameError(null);
    setUsernameSavedNote(false);
    setEditingUsername(true);
  }

  function cancelEditingUsername() {
    setUsernameDraft(username);
    setUsernameError(null);
    setEditingUsername(false);
  }

  function submitUsername(event: React.FormEvent) {
    event.preventDefault();
    const normalized = usernameDraft.trim().replace(/^@+/, "").toLowerCase();
    if (normalized === username) {
      setEditingUsername(false);
      return;
    }
    setUsernameError(null);
    startUsernameTransition(async () => {
      try {
        const result = await updateUsername(userId, normalized);
        if (result.error) {
          setUsernameError(result.error);
          return;
        }
        const next = result.username ?? "";
        setUsername(next);
        setUsernameDraft(next);
        setEditingUsername(false);
        setUsernameSavedNote(true);
      } catch {
        setUsernameError("Couldn’t reach the server. Check your connection and try again.");
      }
    });
  }

  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(email);
      setCopied(true);
    } catch {
      // Clipboard API unavailable
    }
  }

  return (
    <section className="cb-settings-section" aria-labelledby="cb-account-heading">
      <div className="cb-settings-section-head">
        <h2 id="cb-account-heading">Account</h2>
      </div>

      <div className="cb-settings-card">
        <div className="cb-settings-profile-row">
          <div className="cb-settings-avatar" aria-hidden="true">
            <UserAvatar image={image} initials={getInitials(name, email)} size={40} />
          </div>
          <div className="cb-settings-profile-meta">
            <p className="cb-settings-profile-name">
              {name || "Unnamed account"}
              {username && <span className="cb-settings-profile-handle">@{username}</span>}
            </p>
            <p className="cb-settings-profile-sub">
              <span>{email}</span>
              {emailVerified && <span className="cb-settings-tag">Verified</span>}
            </p>
          </div>
        </div>

        <div className="cb-settings-row">
          <div className="cb-settings-row-info">
            <label htmlFor="cb-display-name" className="cb-settings-row-label">
              Display name
            </label>
            <p className="cb-settings-row-desc">Shown on your profile and shared projects.</p>
          </div>

          {editing ? (
            <form className="cb-settings-inline-form" onSubmit={submitName}>
              <input
                ref={inputRef}
                id="cb-display-name"
                type="text"
                className="cb-settings-input"
                value={draft}
                maxLength={80}
                disabled={pending}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") cancelEditing();
                }}
              />
              <button
                type="submit"
                className="cb-settings-btn cb-settings-btn-primary"
                disabled={pending}
              >
                {pending ? "Saving…" : "Save"}
              </button>
              <button
                type="button"
                className="cb-settings-btn"
                disabled={pending}
                onClick={cancelEditing}
              >
                Cancel
              </button>
            </form>
          ) : (
            <div className="cb-settings-row-control">
              {savedNote && (
                <span className="cb-settings-status" role="status">
                  Saved
                </span>
              )}
              <span className="cb-settings-value">{name || "Not provided"}</span>
              <button
                type="button"
                className="cb-settings-btn"
                onClick={startEditing}
                aria-label="Edit display name"
              >
                <Pencil size={13} strokeWidth={1.8} aria-hidden="true" />
                <span>Edit</span>
              </button>
            </div>
          )}
        </div>

        {error && (
          <p className="cb-settings-inline-error" role="alert">
            {error}
          </p>
        )}

        <div className="cb-settings-row">
          <div className="cb-settings-row-info">
            <label htmlFor="cb-username" className="cb-settings-row-label">
              Username
            </label>
            <p className="cb-settings-row-desc">
              Your unique handle for shared circuits (lowercase, numbers, - or _).
            </p>
          </div>

          {editingUsername ? (
            <form className="cb-settings-inline-form" onSubmit={submitUsername}>
              <span className="cb-settings-input-wrap">
                <span className="cb-settings-input-prefix" aria-hidden="true">
                  @
                </span>
                <input
                  ref={usernameInputRef}
                  id="cb-username"
                  type="text"
                  className="cb-settings-input cb-settings-input--prefixed"
                  placeholder="your-handle"
                  value={usernameDraft}
                  maxLength={24}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  disabled={usernamePending}
                  onChange={(event) => setUsernameDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Escape") cancelEditingUsername();
                  }}
                />
              </span>
              <button
                type="submit"
                className="cb-settings-btn cb-settings-btn-primary"
                disabled={usernamePending}
              >
                {usernamePending ? "Saving…" : "Save"}
              </button>
              <button
                type="button"
                className="cb-settings-btn"
                disabled={usernamePending}
                onClick={cancelEditingUsername}
              >
                Cancel
              </button>
            </form>
          ) : (
            <div className="cb-settings-row-control">
              {usernameSavedNote && (
                <span className="cb-settings-status" role="status">
                  Saved
                </span>
              )}
              <span className="cb-settings-value">
                {username ? `@${username}` : "Not set"}
              </span>
              <button
                type="button"
                className="cb-settings-btn"
                onClick={startEditingUsername}
                aria-label={username ? "Edit username" : "Set username"}
              >
                <Pencil size={13} strokeWidth={1.8} aria-hidden="true" />
                <span>{username ? "Edit" : "Set"}</span>
              </button>
            </div>
          )}
        </div>

        {usernameError && (
          <p className="cb-settings-inline-error" role="alert">
            {usernameError}
          </p>
        )}

        <div className="cb-settings-row">
          <div className="cb-settings-row-info">
            <span className="cb-settings-row-label">Email address</span>
            <p className="cb-settings-row-desc">Used to sign in to your account.</p>
          </div>
          <div className="cb-settings-row-control">
            <span className="cb-settings-value">{email}</span>
            <button
              type="button"
              className="cb-settings-btn"
              onClick={() => void copyEmail()}
              aria-label="Copy email address"
            >
              {copied ? (
                <>
                  <Check size={13} strokeWidth={2} aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy size={13} strokeWidth={1.8} aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="cb-settings-meta-row">
          <div>
            <span className="cb-settings-meta-label">Member since</span>
            <span className="cb-settings-meta-value">{memberSince}</span>
          </div>
          <div>
            <span className="cb-settings-meta-label">Saved projects</span>
            <Link href="/projects" className="cb-settings-meta-link">
              {projectCount} {projectCount === 1 ? "project" : "projects"}
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
