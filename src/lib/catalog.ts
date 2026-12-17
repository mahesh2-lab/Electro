import registryData from "../../devices.json";
import type { DeviceDefinition, DevicesRegistryFile } from "../types/circuit";

const registry = registryData as unknown as DevicesRegistryFile;

export function catalogDevices(devices: DeviceDefinition[]) {
  // Keep these bundled definitions authoritative so new installations and
  // older database snapshots use the same pin coordinates as their SVGs.
  const shippedIds = new Set([
    "joystick-module",
    "sound-sensor-module",
    "piezo-buzzer",
    "flex-sensor",
    "ultrasonic-distance-sensor",
    "tilt-sensor",
    "soil-moisture-sensor",
    "seven-segment-display",
    "gas-sensor-module",
    "light-bulb",
    "positional-micro-servo",
  ]);
  const shippedDefinitions = registry.devices.filter((device) => shippedIds.has(device.id));
  // This raw sensor was consolidated into the digital breakout module; hide
  // stale database copies so it does not reappear in the component catalog.
  const retiredIds = new Set(["mq2-gas-sensor"]);
  const mergedDevices = devices.filter(
    (device) => !shippedIds.has(device.id) && !retiredIds.has(device.id)
  );
  for (const device of shippedDefinitions) {
    const customSvg = devices.find(d => d.id === device.id)?.customSvg;
    mergedDevices.push(customSvg ? { ...device, customSvg } : device);
  }
  return mergedDevices;
}
