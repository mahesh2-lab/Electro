import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ErrorNotice, ErrorState } from "../ErrorState";
import { RouteFailure } from "../RouteError";

describe("error recovery UI", () => {
  it("exposes an alert with retry and recovery navigation", () => {
    const html = renderToStaticMarkup(createElement(ErrorState, { title: "Could not open", message: "Try again.", onRetry: () => {}, backHref: "/projects", backLabel: "Projects" }));
    expect(html).toContain('role="alert"');
    expect(html).toContain("Try again");
    expect(html).toContain("cb-app-state");
    expect(html).toContain("cb-dash-button primary");
    expect(html).toContain('data-slot="button"');
    expect(html).toContain('href="/projects"');
  });
  it("uses non-alert semantics for missing pages", () => {
    const html = renderToStaticMarkup(createElement(ErrorState, { title: "Page not found", message: "Return home.", notFound: true, fullPage: true, heading: "h1", backHref: "/" }));
    expect(html).toContain("<h1");
    expect(html).not.toContain('role="alert"');
    expect(html).toContain("cb-dash-button primary");
  });
  it("keeps error references but excludes raw exception text", () => {
    const error = Object.assign(new Error("private server details"), { digest: "123456" });
    const html = renderToStaticMarkup(createElement(RouteFailure, { error, retry: () => {}, publicPage: true }));
    expect(html).toContain("123456");
    expect(html).not.toContain("private server details");
    expect(html).toContain('href="/"');
  });
  it("supports accessible dismiss and retry controls", () => {
    const html = renderToStaticMarkup(createElement(ErrorNotice, { message: "Request failed.", retrying: true, onRetry: () => {}, onDismiss: () => {} }));
    expect(html).toContain('role="alert"');
    expect(html).toContain('aria-label="Dismiss error"');
    expect(html).toContain("disabled");
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain("cb-loading-btn-overlay");
  });
});
