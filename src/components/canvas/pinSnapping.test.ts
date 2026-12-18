import { describe, expect, it } from "vitest";
import type { DeviceDefinition, PlacedPart } from "../../types/circuit";
import { getPositionedPins, getWirePinPosition } from "../../utils/geometry";
import { createPartSnapper, createWireSnapper } from "./pinSnapping";

const device: DeviceDefinition = {
  id: "point", model: "point", name: "Point", category: "Test", refPrefix: "P", art: "",
  properties: [], pins: [{ id: "a", name: "A", x: 0, y: 0 }],
};
function part(id: string, x: number, y = 0): PlacedPart {
  return { id, x, y, rotation: 0, deviceId: device.id, properties: {} };
}

function layout(...parts: PlacedPart[]) {
  return { parts, deviceMap: { point: device }, viewport: { zoom: 1 } };
}

describe("Canvas snap targets", () => {
  it("aligns a selected group with one stationary pin and never snaps to itself", () => {
    const a = part("a", 0);
    const b = part("b", 5);
    const snap = createPartSnapper([a, b]);
    const delta = { x: 10, y: 0 };
    expect(snap(layout(a, b), delta).map(p => p.x)).toEqual([10, 15]);
    expect(snap(layout(a, b, part("c", 17.5)), delta)).toEqual([
      { id: "a", x: 12.5, y: 0 }, { id: "b", x: 17.5, y: 0 },
    ]);
  });

  it("resolves ties by circuit order across cells, including negative coordinates", () => {
    const a = part("a", 0);
    const snap = createPartSnapper([a]);
    const b = part("b", 14);
    const c = part("c", -14);
    expect(snap(layout(a, b, c), a)[0].x).toBe(14);
    expect(snap(layout(a, c, b), a)[0].x).toBe(-14);
    expect(snap(layout(a, part("outside", 14.01)), a)[0].x).toBe(0);
  });

  it("refreshes stationary positions, rotation and zoom during a drag", () => {
    const a = part("a", 0);
    const snap = createPartSnapper([a]);
    const state = layout(a, part("b", 12));
    expect(snap(state, a)[0].x).toBe(12);
    expect(snap({ ...state, viewport: { zoom: 2 } }, a)[0].x).toBe(0);
    const moved = { ...part("b", -4), rotation: 90 };
    const spaced = { ...device, pins: [{ ...device.pins[0], x: 2 }] };
    expect(snap({ ...state, parts: [a, moved], deviceMap: { point: spaced } }, a))
      .toEqual([{ id: "a", x: -6, y: 2 }]);
  });

  it("excludes the wire origin and updates targets after moving, deleting or replacing devices", () => {
    const snap = createWireSnapper();
    const a = part("a", 0);
    const b = part("b", 3);
    const state = layout(a, b);
    const origin = { partId: "a", pinId: "a" };
    expect(snap(state, a, origin)?.partId).toBe("b");
    expect(snap({ ...state, deviceMap: { point: { ...device, pins: [] } } }, a, origin)).toBeNull();
    expect(snap(layout(a, part("b", 32)), a, origin)).toBeNull();
    expect(snap(layout(a), a, origin)).toBeNull();
  });

  it("shares endpoint coordinates until a breadboard changes size", () => {
    const board = { ...device, model: "breadboard" };
    const large = { ...part("board", 10), properties: { size: "full" } };
    const small = { ...large, properties: { size: "mini" } };
    const pins = getPositionedPins(large, board);
    const last = pins[pins.length - 1];
    const endpoint = { partId: large.id, pinId: last.id };
    expect(getWirePinPosition([large], { point: board }, endpoint)).toBe(last.pos);
    expect(getWirePinPosition([small], { point: board }, endpoint)).toBeNull();
  });
});
