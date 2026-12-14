import { describe, expect, it } from "vitest";
import rawRegistry from "../../../devices.json";
import { validateDevicesRegistry } from "../../registry/deviceLoader";
import { solveCircuit } from "../../simulation/mnaSolver";
import { SIMULATION_MODELS } from "../../simulation/models";
import type { DeviceDefinition } from "../../types/circuit";
import { circuitTemplates } from "../templates";

const devices = validateDevicesRegistry(rawRegistry).devices;
const deviceMap = Object.fromEntries(
  devices.map((device) => [device.id, device]),
) as Record<string, DeviceDefinition>;

describe("curated circuit templates", () => {
  it("only references registered devices and valid pins", () => {
    for (const template of circuitTemplates) {
      const parts = new Map(template.project.parts.map((part) => [part.id, part]));
      for (const part of template.project.parts) {
        expect(deviceMap[part.deviceId], `${template.id}: ${part.deviceId}`).toBeDefined();
      }
      for (const wire of template.project.wires) {
        const fromPart = parts.get(wire.from.partId);
        const toPart = parts.get(wire.to.partId);
        expect(fromPart, `${template.id}: missing wire source`).toBeDefined();
        expect(toPart, `${template.id}: missing wire target`).toBeDefined();
        expect(
          deviceMap[fromPart!.deviceId].pins.some((pin) => pin.id === wire.from.pinId),
          `${template.id}: invalid source pin`,
        ).toBe(true);
        expect(
          deviceMap[toPart!.deviceId].pins.some((pin) => pin.id === wire.to.pinId),
          `${template.id}: invalid target pin`,
        ).toBe(true);
      }
    }
  });

  it("converges without component warnings and gives the taught reading", () => {
    for (const template of circuitTemplates) {
      for (const part of template.project.parts) {
        expect(SIMULATION_MODELS[deviceMap[part.deviceId].model]).toBeDefined();
      }
      const result = solveCircuit(
        template.project.name,
        template.project.parts,
        template.project.wires,
        deviceMap,
      );
      expect(result.converged, template.id).toBe(true);
      expect(result.warnings, template.id).toEqual([]);
    }

    const divider = circuitTemplates.find(
      (template) => template.id === "measure-a-voltage-divider",
    );
    expect(divider).toBeDefined();
    const dividerResult = solveCircuit(
      divider!.project.name,
      divider!.project.parts,
      divider!.project.wires,
      deviceMap,
    );
    expect(dividerResult.componentOutputs.mm1.meterValue).toBeCloseTo(5, 1);

    const potentiometer = circuitTemplates.find(
      (template) => template.id === "potentiometer-output",
    );
    expect(potentiometer).toBeDefined();
    const potentiometerResult = solveCircuit(
      potentiometer!.project.name,
      potentiometer!.project.parts,
      potentiometer!.project.wires,
      deviceMap,
    );
    expect(potentiometerResult.componentOutputs.mm1.meterValue).toBeCloseTo(5, 1);
  });
});
