export const BETA_DEVICES = new Set(["esp32-devkit-v1", "rpi-pico", "ldr-module"]);

export const betaOptions = [
  ["esp32-devkit-v1", "ESP32 DevKit V1", "Show the 38-pin board under Microcontrollers."],
  ["rpi-pico", "Raspberry Pi Pico", "Show the RP2040 board under Microcontrollers."],
  ["ldr-module", "LDR light sensor", "Add the legacy light sensor to the component library."],
  ["quickPlace", "Single-click placement", "Click a component once to place it on the canvas."],
  ["compact", "Compact grid", "Fit more components in the panel with smaller previews."],
  ["pins", "Pin counts", "Show the number of pins below each grid preview."],
] as const;

export type BetaPreferences = { enabled: boolean; options: string[] };
export const defaultBeta: BetaPreferences = {
  enabled: false,
  options: ["esp32-devkit-v1", "rpi-pico"],
};

export function isBetaOption(value: unknown): boolean {
  return betaOptions.some(([id]) => id === value);
}
