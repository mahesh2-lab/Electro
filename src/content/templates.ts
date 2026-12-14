import type { PlacedPart, SavedProject, Wire } from "../types/circuit";

export interface CircuitTemplate {
  id: string;
  title: string;
  summary: string;
  category: string;
  level: "Getting started" | "Building confidence";
  project: Pick<SavedProject, "version" | "name" | "parts" | "wires" | "notes" | "viewport">;
}

function part(
  id: string,
  deviceId: string,
  x: number,
  y: number,
  properties: PlacedPart["properties"],
): PlacedPart {
  return { id, deviceId, x, y, rotation: 0, properties };
}

function wire(
  id: string,
  fromPartId: string,
  fromPinId: string,
  toPartId: string,
  toPinId: string,
): Wire {
  return {
    id,
    from: { partId: fromPartId, pinId: fromPinId },
    to: { partId: toPartId, pinId: toPinId },
    points: [],
    color: "#16a34a",
    style: "orthogonal",
  };
}

function project(
  name: string,
  parts: PlacedPart[],
  wires: Wire[],
): CircuitTemplate["project"] {
  return {
    version: 1,
    name,
    parts,
    wires,
    notes: [],
    viewport: { panX: 0, panY: 0, zoom: 1 },
  };
}

export const circuitTemplates: CircuitTemplate[] = [
  {
    id: "led-current-limiter",
    title: "Light an LED safely",
    summary:
      "Add a series resistor to keep LED current within its rated range.",
    category: "LEDs and current",
    level: "Getting started",
    project: project("LED with current-limiting resistor", [
      part("ps1", "power-supply", -150, 0, {
        voltage: 5,
        currentLimit: 1,
        on: true,
      }),
      part("r1", "resistor", 0, 0, {
        resistance: 150,
        powerRating: 0.25,
      }),
      part("d1", "led", 150, 0, {
        color: "green",
        forwardVoltage: 2,
        maxCurrent: 0.02,
      }),
    ], [
      wire("w1", "ps1", "pos", "r1", "1"),
      wire("w2", "r1", "2", "d1", "anode"),
      wire("w3", "d1", "cathode", "ps1", "neg"),
    ]),
  },
  {
    id: "measure-a-voltage-divider",
    title: "Measure a voltage divider",
    summary:
      "Use two equal resistors to create and measure half of the supply voltage.",
    category: "Voltage and resistance",
    level: "Building confidence",
    project: project("Measured 10 V voltage divider", [
      part("ps1", "power-supply", -180, 0, {
        voltage: 10,
        currentLimit: 1,
        on: true,
      }),
      part("r1", "resistor", -20, -50, {
        resistance: 10000,
        powerRating: 0.25,
      }),
      part("r2", "resistor", 120, -50, {
        resistance: 10000,
        powerRating: 0.25,
      }),
      part("mm1", "multimeter", 160, 100, { mode: "V" }),
    ], [
      wire("w1", "ps1", "pos", "r1", "1"),
      wire("w2", "r1", "2", "r2", "1"),
      wire("w3", "r2", "2", "ps1", "neg"),
      wire("w4", "mm1", "pos", "r1", "2"),
      wire("w5", "mm1", "com", "ps1", "neg"),
    ]),
  },
  {
    id: "potentiometer-output",
    title: "Explore a potentiometer",
    summary:
      "Change the wiper position and read how the output voltage changes.",
    category: "Voltage and resistance",
    level: "Building confidence",
    project: project("Potentiometer output voltage", [
      part("ps1", "power-supply", -150, 0, {
        voltage: 10,
        currentLimit: 1,
        on: true,
      }),
      part("rv1", "potentiometer", 20, 0, {
        resistance: 10000,
        wiper: 50,
      }),
      part("mm1", "multimeter", 170, 0, { mode: "V" }),
    ], [
      wire("w1", "ps1", "pos", "rv1", "t1"),
      wire("w2", "rv1", "t3", "ps1", "neg"),
      wire("w3", "rv1", "wiper", "mm1", "pos"),
      wire("w4", "mm1", "com", "ps1", "neg"),
    ]),
  },
];
