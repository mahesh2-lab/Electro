import "server-only";
import { redirect } from "next/navigation";
import { listDevicesFromDb, projectPreviewPage } from "./db";
import { buildDashboardSearchParams, parseDashboardQuery } from "./dashboardQuery";
import { catalogDevices } from "./catalog";
import { getInitials } from "./utils";
import { circuitTemplates } from "../content/templates";
import { getCurrentSession } from "../utils/auth";

export async function loadDashboardInitialData(
  mode: "home" | "projects",
  rawSearchParams: {
    search?: string | string[];
    sort?: string | string[];
    page?: string | string[];
    view?: string | string[];
  },
) {
  const session = await getCurrentSession();
  if (!session) redirect("/login");

  const parsed = parseDashboardQuery(rawSearchParams);
  const apiParams = new URLSearchParams({
    home: mode === "home" && !parsed.search ? "1" : "0",
    page: String(parsed.page),
    search: parsed.search,
    sort: parsed.sort,
  });

  const [preview, devices] = await Promise.all([
    projectPreviewPage(session.user.id, apiParams),
    listDevicesFromDb(),
  ]);

  if (parsed.page > 0 && !preview.projects.length && !preview.unavailable.length) {
    const params = buildDashboardSearchParams({ ...parsed, page: 0 });
    if (rawSearchParams.view === "list") params.set("view", "list");
    const path = mode === "home" ? "/dashboard" : "/projects";
    redirect(params.size ? path + "?" + params : path);
  }

  const deviceIds = new Set(preview.projects.flatMap(p => p.parts.map(part => part.deviceId)));
  if (mode === "home") {
    for (const template of circuitTemplates) {
      for (const part of template.project.parts) deviceIds.add(part.deviceId);
    }
  }

  return {
    initialData: {
      initials: getInitials(session.user.name, session.user.email),
      image: session.user.image ?? null,
      projects: preview.projects,
      unavailable: preview.unavailable.map((item) => item.name),
      hasMore: preview.hasMore,
      query: parsed.search,
      sortMode: parsed.sort,
      page: parsed.page,
    },
    initialDevices: catalogDevices(devices).filter(device => deviceIds.has(device.id)),
  };
}
