import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import registry from "../../devices.json";
import { getPreviewArtCost, renderDeviceArt } from "../art/artRegistry";
import { getDevicePins, validateDevicesRegistry } from "../registry/deviceLoader";
import type { PlacedPart, Wire } from "../types/circuit";
import { CircuitPreview, galleryPreviewIds, PUBLIC_PREVIEW_BUDGET } from "./CircuitPreview";

const { devices } = validateDevicesRegistry(registry);
const devicesById = new Map(devices.map((device) => [device.id, device]));

describe("public circuit preview", () => {
  it.each(["breadboard", "breadboard-power"])("keeps %s bounds and wire anchors without rendering tie-point holes", (deviceId) => {
    const device = devicesById.get(deviceId)!;
    const part: PlacedPart = { id: "board", deviceId, x: 30, y: 40, rotation: 90, properties: { size: "large" } };
    const [from, to] = getDevicePins(device, part);
    const wire: Wire = {
      id: "wire", from: { partId: part.id, pinId: from.id }, to: { partId: part.id, pinId: to.id },
      color: "#16a34a", style: "straight", points: [],
    };
    const project = { name: "Breadboard circuit", parts: [part], wires: [wire] };
    const detail = renderToStaticMarkup(createElement(CircuitPreview, { project, devices }));
    const preview = renderToStaticMarkup(createElement(CircuitPreview, {
      project, devices, complexityBudget: PUBLIC_PREVIEW_BUDGET,
    }));

    expect(preview).not.toContain("<circle");
    expect(detail).toContain("<circle");
    expect(preview.match(/viewBox="[^"]+"/)?.[0]).toBe(detail.match(/viewBox="[^"]+"/)?.[0]);
    const wirePath = /<path[^>]+stroke="#16a34a"[^>]+>/;
    expect(preview.match(wirePath)?.[0]).toBeDefined();
    expect(preview.match(wirePath)?.[0]).toBe(detail.match(wirePath)?.[0]);
  });

  it.each([0, 20])("uses a placeholder when a diagram exceeds an allowance of %i", (complexityBudget) => {
    const part: PlacedPart = { id: "board", deviceId: "breadboard", x: 0, y: 0, rotation: 0, properties: {} };
    const project = { name: "Circuit", parts: [part], wires: [] };
    const html = renderToStaticMarkup(createElement(CircuitPreview, { project, devices, complexityBudget }));
    expect(html).toContain("Preview unavailable");
    expect(html).not.toContain("<svg");
  });

  it("shares an allowance across Gallery cards, including cards loaded later", () => {
    const device = devicesById.get("breadboard")!;
    const parts: PlacedPart[] = Array.from({ length: 30 }, (_, i) => ({
      id: String(i), deviceId: device.id, x: i * 100, y: 0, rotation: 0, properties: {},
    }));
    const projects = Array.from({ length: 144 }, (_, i) => ({
      id: String(i), name: "Circuit", parts, wires: [],
    }));
    const firstPage = galleryPreviewIds(projects.slice(0, 24), devicesById);
    const allPages = galleryPreviewIds(projects, devicesById);
    expect(firstPage.size).toBe(24);
    expect(allPages.size).toBeGreaterThan(firstPage.size);
    expect(allPages.size).toBeLessThan(projects.length);
    expect(allPages.has(projects[projects.length - 1].id)).toBe(false);
  });

  it.each(devices)("allows for the default SVG artwork of $id", (device) => {
    const { element } = renderDeviceArt(device.art, { device, preview: true });
    const html = renderToStaticMarkup(createElement("g", null, element));
    expect(html.match(/<[a-z][^>]*>/gi)?.length).toBeLessThanOrEqual(getPreviewArtCost(device));
  });
});
