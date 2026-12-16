"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AlertTriangle, ArrowLeft, Copy, Globe2 } from "lucide-react";
import { CircuitPreview } from "./CircuitPreview";
import {
  LoadingButton,
  PanelSkeleton,
  ReadyCheckIcon,
} from "./ui/CircuitLoader";
import { validateDevicesRegistry } from "../registry/deviceLoader";
import type { DeviceDefinition, SavedProject } from "../types/circuit";

interface PublicProject extends SavedProject {
  id: string;
  visibility: "PUBLIC";
  publishedAt: string | null;
  userId: string | null;
  ownerName: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function CommunityDetailClient({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [project, setProject] = useState<PublicProject | null>(null);
  const [devices, setDevices] = useState<DeviceDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [forking, setForking] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [projectResponse, devicesResponse] = await Promise.all([
          fetch(`/api/gallery/${encodeURIComponent(projectId)}`, { cache: "no-store" }),
          fetch("/devices.json", { cache: "no-store" }),
        ]);
        const [projectPayload, devicesPayload] = await Promise.all([
          projectResponse.json().catch(() => null),
          devicesResponse.json().catch(() => null),
        ]);
        if (!projectResponse.ok) {
          throw new Error(
            isRecord(projectPayload) && typeof projectPayload.error === "string"
              ? projectPayload.error
              : "Public project could not be loaded.",
          );
        }
        if (
          !isRecord(projectPayload) ||
          !isRecord(projectPayload.project)
        ) {
          throw new Error("Gallery returned an unexpected response.");
        }
        const raw = projectPayload.project;
        if (
          typeof raw.id !== "string" ||
          typeof raw.name !== "string" ||
          !Array.isArray(raw.parts) ||
          !Array.isArray(raw.wires)
        ) {
          throw new Error("Public project data is incomplete.");
        }
        if (!active) return;
        setProject({
          id: raw.id,
          version: 1,
          name: raw.name,
          updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : "",
          publishedAt:
            typeof raw.publishedAt === "string" ? raw.publishedAt : null,
          visibility: "PUBLIC",
          userId: typeof raw.userId === "string" ? raw.userId : null,
          ownerName:
            typeof raw.ownerName === "string" && raw.ownerName.trim()
              ? raw.ownerName.trim()
              : "Cirkit user",
          parts: raw.parts as SavedProject["parts"],
          wires: raw.wires as SavedProject["wires"],
          notes: Array.isArray(raw.notes) ? raw.notes as SavedProject["notes"] : [],
          viewport:
            isRecord(raw.viewport)
              ? raw.viewport as unknown as SavedProject["viewport"]
              : undefined,
        });
        setDevices(validateDevicesRegistry(devicesPayload).devices);
        setError(null);
      } catch (loadError) {
        if (!active) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Public project could not be loaded.",
        );
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [projectId]);

  const forkCircuit = async () => {
    setForking(true);
    setError(null);
    try {
      const response = await fetch(
        `/api/gallery/${encodeURIComponent(projectId)}/fork`,
        { method: "POST" },
      );
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(
          isRecord(payload) && typeof payload.error === "string"
            ? payload.error
            : "Could not fork this circuit.",
        );
      }
      if (
        !isRecord(payload) ||
        !isRecord(payload.project) ||
        typeof payload.project.id !== "string"
      ) {
        throw new Error("The fork service returned an unexpected response.");
      }
      router.push(
        `/editor?projectId=${encodeURIComponent(payload.project.id)}`,
      );
    } catch (forkError) {
      setError(
        forkError instanceof Error
          ? forkError.message
          : "Could not fork this circuit.",
      );
      setForking(false);
    }
  };

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const copyLink = async () => {
    setShareError(null);
    try {
      await navigator.clipboard.writeText(window.location.href);
      setLinkCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setLinkCopied(false);
      }, 2000);
    } catch {
      setShareError("Could not copy the link. Copy it from your browser address bar.");
    }
  };

  return (
    <main className="cb-app-page">
        <Link className="cb-lesson-back" href="/gallery">
          <ArrowLeft size={15} aria-hidden="true" />
          Gallery
        </Link>
        {loading ? (
          <PanelSkeleton variant="detail" label="Loading public circuit" />
        ) : error ? (
          <section className="cb-app-state" role="alert">
            <AlertTriangle size={22} aria-hidden="true" />
            <h2>Project could not be loaded</h2>
            <p>{error}</p>
            <Link className="cb-dash-button subtle" href="/gallery">
              Back to Gallery
            </Link>
          </section>
        ) : project ? (
          <article className="cb-community-detail">
            <CircuitPreview project={project} devices={devices} />
            <div className="cb-community-detail-copy">
              <p><Globe2 size={14} aria-hidden="true" /> Public circuit</p>
              <h1>{project.name}</h1>
              <p className="cb-community-detail-owner">
                Circuit by {project.ownerName}
              </p>
              <div className="cb-community-detail-actions">
                <LoadingButton
                  className="cb-dash-button primary"
                  loading={forking}
                  loadingLabel="Forking circuit…"
                  loaderVariant="inverse"
                  onClick={() => void forkCircuit()}
                >
                  <Copy size={16} aria-hidden="true" />
                  <span>Fork this circuit</span>
                </LoadingButton>
                <button
                  type="button"
                  className={`cb-dash-button subtle${linkCopied ? " confirmed" : ""}`}
                  onClick={() => void copyLink()}
                >
                  {linkCopied ? (
                    <ReadyCheckIcon decorative width={16} height={16} />
                  ) : (
                    <Copy size={16} aria-hidden="true" />
                  )}
                  <span>{linkCopied ? "Link copied" : "Copy link"}</span>
                </button>
                {shareError && (
                  <p className="cb-community-share-error" role="alert">
                    {shareError}
                  </p>
                )}
              </div>
            </div>
          </article>
        ) : null}
    </main>
  );
}
