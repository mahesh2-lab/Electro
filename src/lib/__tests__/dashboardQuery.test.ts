import { describe, expect, it } from "vitest";
import {
  buildDashboardSearchParams,
  parseDashboardQuery,
} from "../dashboardQuery";
import { MAX_PROJECT_NAME_LENGTH } from "../../utils/storage";

describe("dashboardQuery", () => {
  it("parses defaults and normalizes invalid values", () => {
    expect(parseDashboardQuery({})).toEqual({
      search: "",
      sort: "recent",
      page: 0,
    });
    expect(
      parseDashboardQuery({
        search: ["  arduino  ", "ignored"],
        sort: "name",
        page: "2.9",
      }),
    ).toEqual({
      search: "arduino",
      sort: "name",
      page: 2,
    });
    expect(parseDashboardQuery({ page: "-4", sort: "oldest" })).toEqual({
      search: "",
      sort: "recent",
      page: 0,
    });
    expect(parseDashboardQuery({ page: "abc" }).page).toBe(0);
    expect(parseDashboardQuery({ page: "999999" }).page).toBe(100_000);
    expect(
      parseDashboardQuery({ search: "x".repeat(MAX_PROJECT_NAME_LENGTH + 20) })
        .search,
    ).toHaveLength(MAX_PROJECT_NAME_LENGTH);
  });

  it("omits default params when serializing URLs", () => {
    expect(
      buildDashboardSearchParams({ search: "", sort: "recent", page: 0 }).toString(),
    ).toBe("");
    expect(
      buildDashboardSearchParams({ search: "led", sort: "name", page: 2 }).toString(),
    ).toBe("search=led&sort=name&page=2");
  });
});
