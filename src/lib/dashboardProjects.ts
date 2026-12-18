import type { DashboardProject } from "../types/dashboard-project";
import { isProjectLicense, type ProjectLicense } from "./projectLicensing";
import {
  serializeProject,
  validateProjectJson,
} from "../utils/storage";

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
    typeof payload.project.id !== "string" || !payload.project.id ||
    (payload.project.visibility !== "PUBLIC" && payload.project.visibility !== "PRIVATE")
  ) {
    throw new Error("The saved project is incomplete or invalid.");
  }
  const publishedAt =
    typeof payload.project.publishedAt === "string"
      ? payload.project.publishedAt
      : null;
  return {
    ...validated,
    id: payload.project.id,
    visibility: payload.project.visibility,
    publishedAt,
    license: isProjectLicense(payload.project.license) ? payload.project.license : "ALL_RIGHTS_RESERVED",
    forkedFromId: typeof payload.project.forkedFromId === "string" ? payload.project.forkedFromId : null,
    forkedFromOwnerName: typeof payload.project.forkedFromOwnerName === "string" ? payload.project.forkedFromOwnerName : null,
  };
}

export async function getFullProject(id: string) {
  const project = readProjectResponse(await fetchJson("/api/projects/" + encodeURIComponent(id)));
  if (!project || project.id !== id) throw new Error("Could not load the selected project.");
  return project;
}

export async function createProject(source: Parameters<typeof serializeProject>[0]) {
  const response = await fetchJson("/api/projects", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(serializeProject(source)),
  });
  const project = readProjectResponse(response);
  if (!project) throw new Error("The project service did not return the new project.");
  return project;
}

export async function duplicateProject(id: string) {
  const copy = readProjectResponse(await fetchJson("/api/projects", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ duplicateId: id }) }));
  if (!copy || copy.id === id) throw new Error("Could not confirm project duplication.");
  return copy;
}

export async function deleteProject(id: string) {
  const result = await fetchJson("/api/projects/" + encodeURIComponent(id), { method: "DELETE" });
  if (!isRecord(result) || result.ok !== true) throw new Error("Could not confirm deletion.");
}

export async function changeVisibility(id: string, visibility: DashboardProject["visibility"], license?: ProjectLicense) {
  const body = await fetchJson("/api/projects/" + encodeURIComponent(id) + "/visibility", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ visibility, license, rightsConfirmed: visibility === "PUBLIC" && !!license }),
  });
  const saved = readProjectResponse(body);
  if (saved?.id !== id || saved.visibility !== visibility) {
    throw new Error("Could not confirm project visibility.");
  }
}
