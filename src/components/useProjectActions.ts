import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { CircuitTemplate } from "../content/templates";
import type { DashboardProject } from "../types/dashboard-project";
import * as projects from "../lib/dashboardProjects";
import { friendlyError, RequestError } from "../lib/requestError";
import { downloadProjectJson } from "../utils/storage";
import { PROJECT_LICENSES, licenseLabels, type ProjectLicense } from "../lib/projectLicensing";

type Pending =
  | { kind: "blank" }
  | { kind: "open" | "template" | "project"; id: string };

type Feedback = { kind: "success" | "error"; message: string };

export function useProjectActions(onDuplicate: () => void, refresh: () => void) {
  const router = useRouter();
  const [navigating, startNavigation] = useTransition();
  const [action, setAction] = useState<Pending | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  function openProject(project: DashboardProject) {
    setAction({ kind: "open", id: project.id });
    startNavigation(() => router.push("/editor?projectId=" + encodeURIComponent(project.id)));
  }

  function startBlankProject() {
    setAction({ kind: "blank" });
    startNavigation(() => router.push("/editor?new=1"));
  }

  async function run(target: Pending, operation: () => Promise<string | void>) {
    setAction(target);
    setFeedback(null);
    try {
      const message = await operation();
      if (message) setFeedback({ kind: "success", message });
    } catch (error) {
      setFeedback({
        kind: "error",
        message: friendlyError(error, "Could not complete the project action. Check your projects before retrying."),
      });
    } finally {
      setAction(current => current === target ? null : current);
    }
  }

  function createFromTemplate(template: CircuitTemplate) {
    return run({ kind: "template", id: template.id }, async () => {
      openProject(await projects.createProject(template.project));
    });
  }

  function duplicateProject({ id }: DashboardProject) {
    return run({ kind: "project", id }, async () => {
      await projects.duplicateProject(id);
      onDuplicate();
      return "Project duplicated.";
    });
  }

  function exportProject({ id }: DashboardProject) {
    return run({ kind: "project", id }, async () => {
      const { name, updatedAt, parts, wires, notes, viewport, license, forkedFromId, forkedFromOwnerName } = await projects.getFullProject(id);
      const exported = { version: 1 as const, name, updatedAt, parts, wires, notes, viewport, license, forkedFromId, forkedFromOwnerName };
      downloadProjectJson(exported);
      return "Project exported as JSON.";
    });
  }

  function deleteProject({ id, name }: DashboardProject) {
    if (!window.confirm(`Delete “${name}”? This cannot be undone.`)) return;
    return run({ kind: "project", id }, async () => {
      await projects.deleteProject(id);
      refresh();
      return `“${name}” deleted.`;
    });
  }

  function changeProjectVisibility({ id }: DashboardProject, visibility: DashboardProject["visibility"]) {
    return run({ kind: "project", id }, async () => {
      let license: ProjectLicense | undefined;
      if (visibility === "PUBLIC") {
        const current = await projects.getFullProject(id);
        const choices = current.license && current.license !== "ALL_RIGHTS_RESERVED" ? [current.license] : PROJECT_LICENSES;
        const choice = window.prompt(`Choose a license by number:\n${choices.map((item, index) => `${index + 1}. ${licenseLabels[item]}`).join("\n")}\nOpen licenses allow copying and cannot be revoked for existing recipients.`, "1");
        if (choice === null) return;
        license = choices[Number(choice) - 1];
        if (!license) throw new RequestError("Invalid license selection.");
        if (!window.confirm(`Publish under ${licenseLabels[license]}? Confirm you own or have permission to share this circuit. Its name, author name, wiring and supported electrical settings will be public; firmware, notes and network settings are excluded.`)) return;
      }
      await projects.changeVisibility(id, visibility, license);
      refresh();
      return visibility === "PUBLIC" ? "Project published to Community." : "Project made private.";
    });
  }

  const opening = action?.kind === "open" || action?.kind === "blank";
  return {
    pending: opening && !navigating ? null : action,
    feedback,
    dismissFeedback: () => setFeedback(null),
    openProject, startBlankProject, createFromTemplate, duplicateProject,
    exportProject, deleteProject, changeProjectVisibility,
  };
}
