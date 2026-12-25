"use client";

import { friendlyError, responseError, RequestError } from "../lib/requestError";

import { ErrorState, ErrorNotice } from "./ui/ErrorState";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Copy, Globe2 } from "lucide-react";
import { CircuitPreview, PUBLIC_PREVIEW_BUDGET } from "./CircuitPreview";
import { ProjectTime } from "./ProjectTime";
import {
  LoadingButton,
  PanelSkeleton,
  ReadyCheckIcon,
} from "./ui/CircuitLoader";
import { validateDevicesRegistry } from "../registry/deviceLoader";
import { BRAND_NAME } from "../lib/brand";
import { canRemix, isProjectLicense, licenseLabels, licenseUrls, reportReasons, type ProjectLicense } from "../lib/projectLicensing";
import type { DeviceDefinition, SavedProject } from "../types/circuit";

interface PublicProject extends SavedProject {
  id: string;
  visibility: "PUBLIC";
  publishedAt: string | null;
  ownerName: string;
  license: ProjectLicense;
  forkedFromOwnerName: string | null;
  forkedFromId: string | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function CommunityDetailClient({ projectId }: { projectId: string }) {
  const router = useRouter();
  const [project, setProject] = useState<PublicProject | null>(null);
  const [devices, setDevices] = useState<DeviceDefinition[]>([]);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [forkError, setForkError] = useState<string | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);
  const [forking, setForking] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportStatus, setReportStatus] = useState("");
  const [reporting, setReporting] = useState(false);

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
          throw responseError(projectResponse.status, projectPayload, "Public project could not be loaded.");
        }
        if (
          !isRecord(projectPayload) ||
          !isRecord(projectPayload.project)
        ) {
          throw new RequestError("Gallery returned an unexpected response.");
        }
        const raw = projectPayload.project;
        if (
          typeof raw.id !== "string" ||
          typeof raw.name !== "string" ||
          !Array.isArray(raw.parts) ||
          !Array.isArray(raw.wires)
        ) {
          throw new RequestError("Public project data is incomplete.");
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
          license: isProjectLicense(raw.license) ? raw.license : "ALL_RIGHTS_RESERVED",
          forkedFromOwnerName: typeof raw.forkedFromOwnerName === "string" ? raw.forkedFromOwnerName : null,
          forkedFromId: typeof raw.forkedFromId === "string" ? raw.forkedFromId : null,
          ownerName:
            typeof raw.ownerName === "string" && raw.ownerName.trim()
              ? raw.ownerName.trim()
              : `${BRAND_NAME} user`,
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
          friendlyError(loadError, "Public project could not be loaded. Try again."),
        );
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [projectId, reload]);

  const forkCircuit = async () => {
    setForking(true);
    setForkError(null);
    try {
      const response = await fetch(
        `/api/gallery/${encodeURIComponent(projectId)}/fork`,
        { method: "POST" },
      );
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw responseError(response.status, payload, "Could not fork this circuit.");
      }
      if (
        !isRecord(payload) ||
        !isRecord(payload.project) ||
        typeof payload.project.id !== "string"
      ) {
        throw new RequestError("The fork service returned an unexpected response.");
      }
      router.push(
        `/editor?projectId=${encodeURIComponent(payload.project.id)}`,
      );
    } catch (forkError) {
      setForkError(friendlyError(forkError, "Could not fork this circuit. Check My Projects before retrying."));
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
          <ErrorState title="Project could not be loaded" message={error} onRetry={() => { setLoading(true); setError(null); setReload(n => n + 1); }} backHref="/gallery" backLabel="Back to Gallery" />
        ) : project ? (
          <>
          <article className="cb-community-detail">
            <CircuitPreview project={project} devices={devices} complexityBudget={PUBLIC_PREVIEW_BUDGET} />
            <div className="cb-community-detail-copy">
              <p><Globe2 size={14} aria-hidden="true" /> Public circuit</p>
              <h1>{project.name}</h1>
              <p className="cb-community-detail-owner">
                Circuit by {project.ownerName}
                {project.updatedAt && (
                  <>
                    {" · Updated "}
                    <ProjectTime value={project.updatedAt} format="relative" />
                  </>
                )}
              </p>
              <p>License: {licenseUrls[project.license] ? <a href={licenseUrls[project.license]}>{licenseLabels[project.license]}</a> : licenseLabels[project.license]}</p>
              {project.forkedFromOwnerName && <p>Adapted from {project.forkedFromOwnerName}{project.forkedFromId && <>, <Link href={`/gallery/${encodeURIComponent(project.forkedFromId)}`}>original circuit</Link></>}</p>}
              <div className="cb-community-detail-actions">
                <LoadingButton
                  className="cb-dash-button primary"
                  loading={forking}
                  loadingLabel="Forking circuit…"
                  loaderVariant="inverse"
                  disabled={!canRemix(project.license)}
                  onClick={() => void forkCircuit()}
                >
                  <Copy size={16} aria-hidden="true" />
                  <span>{canRemix(project.license) ? "Build on this" : "Remixing disabled"}</span>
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
                <button type="button" className="cb-dash-button subtle" aria-expanded={reportOpen} onClick={() => setReportOpen(value => !value)}>Report circuit</button>
                {shareError && <ErrorNotice message={shareError} compact onDismiss={() => setShareError(null)} />}
              </div>
              {forkError && <ErrorNotice message={forkError} onDismiss={() => setForkError(null)} />}
              {reportOpen && <form className="cb-community-report" onSubmit={async event => {
                event.preventDefault();
                const data = new FormData(event.currentTarget);
                setReporting(true); setReportStatus(""); setReportError(null);
                try {
                  const response = await fetch(`/api/community/${encodeURIComponent(projectId)}/report`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ reason: data.get("reason"), details: data.get("details") }) });
                  const result: unknown = await response.json().catch(() => null);
                  if (!response.ok) throw responseError(response.status, result, "Could not submit your report.");
                  setReportStatus("Report submitted for review.");
                } catch (error) { setReportError(friendlyError(error, "Could not submit report. Try again.")); } finally { setReporting(false); }
              }}>
                <label>Reason <select name="reason" required>{reportReasons.map(reason => <option key={reason} value={reason}>{reason.toLowerCase().replace(/_/g, " ")}</option>)}</select></label>
                <label>Details (optional; do not include secrets)<textarea name="details" maxLength={1000} rows={3} /></label>
                <button className="cb-dash-button primary" disabled={reporting} type="submit">Submit report</button>
                {reportError && <ErrorNotice message={reportError} compact />}
                {reportStatus && <p role="status">{reportStatus}</p>}
              </form>}
            </div>
          </article>
          {project.parts.length > 0 && (() => {
            const counts = new Map<string, { label: string; count: number }>();
            for (const part of project.parts) {
              const dev = devices.find((item) => item.id === part.deviceId);
              const label = dev?.name || part.deviceId;
              const existing = counts.get(part.deviceId);
              if (existing) {
                existing.count += 1;
              } else {
                counts.set(part.deviceId, { label, count: 1 });
              }
            }
            const rows = Array.from(counts.values()).sort((a, b) => b.count - a.count);
            return (
              <section className="cb-community-bom" aria-labelledby="cb-bom-heading">
                <div className="cb-community-bom-head">
                  <h2 id="cb-bom-heading">Components used</h2>
                  <span>
                    {project.parts.length} {project.parts.length === 1 ? "part" : "parts"} ·{" "}
                    {project.wires.length} {project.wires.length === 1 ? "wire" : "wires"}
                  </span>
                </div>
                <div className="cb-community-bom-table">
                  {rows.map((row) => (
                    <div className="cb-community-bom-row" key={row.label}>
                      <span>{row.label}</span>
                      <span className="cb-community-bom-qty">×{row.count}</span>
                    </div>
                  ))}
                </div>
              </section>
            );
          })()}
          </>
        ) : null}
    </main>
  );
}
