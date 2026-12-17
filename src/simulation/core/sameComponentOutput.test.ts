import { expect, it } from "vitest";
import { sameComponentOutput } from "./sameComponentOutput";
import type { ComponentSimOutput } from "../../types/circuit";

const original: ComponentSimOutput = {
  pinVoltages: { a: 1.4, b: 0 }, currents: { a: 0.005 }, servoAngle: 89,
  lcdLines: ["Hello", "World"], matrixLeds: [0, 1], segmentBrightness: { a: 1, b: 0 },
};

it("reuses equivalent values across independently solved frames", () => {
  expect(sameComponentOutput(original, structuredClone(original))).toBe(true);
});

it.each([
  { servoAngle: 90 }, { pinVoltages: { a: 1.400001, b: 0 } },
  { currents: { b: 0.005 } }, { matrixLeds: [1, 0] }, { overcurrent: true },
  { segmentBrightness: { a: 1, b: 1 } }, { lcdLines: ["Hello", "New"] as [string, string] },
])("detects a change to %o", change => {
  expect(sameComponentOutput(original, { ...original, ...change })).toBe(false);
});
