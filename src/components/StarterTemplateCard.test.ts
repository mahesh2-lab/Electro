import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import registry from "../../devices.json";
import { circuitTemplates } from "../content/templates";
import { validateDevicesRegistry } from "../registry/deviceLoader";
import { StarterTemplateCard } from "./StarterTemplateCard";

const devices = validateDevicesRegistry(registry).devices;

describe("starter template cards", () => {
  it.each(circuitTemplates)("renders the real circuit and a named action for $title", (template) => {
    const html = renderToStaticMarkup(createElement(StarterTemplateCard, {
      template, devices, disabled: false, busy: false, onUse: () => {},
    }));
    expect(html).toContain("cb-dash-preview-wires");
    expect(html).toContain("cb-dash-preview-parts");
    expect(html.match(/<path[^>]+stroke="#16a34a"/g)?.length).toBe(template.project.wires.length);
    expect(html).toContain(template.title);
    expect(html).toContain(template.summary);
    expect(html).toContain(`aria-label="Use template: ${template.title}"`);
    expect(html).toContain(`${template.project.parts.length} parts`);
  });
  it("preserves the preview and disables the action while opening", () => {
    const template = circuitTemplates[0];
    const html = renderToStaticMarkup(createElement(StarterTemplateCard, {
      template, devices, disabled: true, busy: true, onUse: () => {},
    }));
    expect(html).toContain('aria-busy="true"');
    expect(html).toContain('disabled=""');
    expect(html).toContain("Opening");
    expect(html).toContain("cb-home-template-preview");
    expect(html).toContain("5 V DC");
  });
});
