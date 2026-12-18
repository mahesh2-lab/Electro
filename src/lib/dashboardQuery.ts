import { MAX_PROJECT_NAME_LENGTH } from "../utils/storage";

export type SortMode = "recent" | "name";

export interface DashboardQuery {
  search: string;
  sort: SortMode;
  page: number;
}

function firstParam(value: string | string[] | null | undefined): string {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

export function parseDashboardQuery(input: {
  search?: string | string[] | null;
  sort?: string | string[] | null;
  page?: string | string[] | null;
}): DashboardQuery {
  const search = firstParam(input.search).trim().slice(0, MAX_PROJECT_NAME_LENGTH);
  const sort: SortMode = firstParam(input.sort) === "name" ? "name" : "recent";
  const rawPage = Number(firstParam(input.page));
  const page = Number.isFinite(rawPage)
    ? Math.max(0, Math.min(100_000, Math.trunc(rawPage)))
    : 0;
  return { search, sort, page };
}

export function buildDashboardSearchParams(query: DashboardQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.search) params.set("search", query.search);
  if (query.sort === "name") params.set("sort", "name");
  if (query.page > 0) params.set("page", String(query.page));
  return params;
}
