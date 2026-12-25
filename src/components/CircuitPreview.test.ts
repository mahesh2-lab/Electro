import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { WIRE_JUNCTION_DEVICE, WIRE_JUNCTION_PIN_ID } from "../utils/wireJunction";
import { CircuitPreview } from "./CircuitPreview";

describe("circuit preview bounds", () => {
  it("fits both part artwork and bends from multiple wires", () => {
    const deviceId = WIRE_JUNCTION_DEVICE.id;
    const html = renderToStaticMarkup(createElement(CircuitPreview, {
      devices: [WIRE_JUNCTION_DEVICE],
      project: {
        name: "Connected junctions",
        parts: [
          { id: "start", deviceId, x: 0, y: 0, rotation: 0, properties: {} },
          { id: "end", deviceId, x: 60, y: 30, rotation: 0, properties: {} },
        ],
        wires: [
          {
            id: "left", color: "#16a34a", style: "orthogonal",
            from: { partId: "start", pinId: WIRE_JUNCTION_PIN_ID },
            to: { partId: "end", pinId: WIRE_JUNCTION_PIN_ID },
            points: [{ x: -100, y: 90 }],
          },
          {
            id: "right", color: "#16a34a", style: "straight",
            from: { partId: "start", pinId: WIRE_JUNCTION_PIN_ID },
            to: { partId: "end", pinId: WIRE_JUNCTION_PIN_ID },
            points: [{ x: 150, y: 20 }],
          },
        ],
      },
    }));

    expect(html).toContain('viewBox="-118 -23 286 131"');
  });

  it("keeps the default bounds for an empty project", () => {
    const html = renderToStaticMarkup(createElement(CircuitPreview, {
      devices: [],
      project: { name: "Empty", parts: [], wires: [] },
    }));

    expect(html).toContain('viewBox="-320 -180 640 360"');
  });
});
