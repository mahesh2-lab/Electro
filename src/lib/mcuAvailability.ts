import "server-only";

/** Runtime deployment policy. Experimental toolchains are opt-in. */
export function getDisabledMcuBoardIds(env: Record<string, string | undefined> = process.env): string[] {
  return [
    ...(env.ENABLE_ESP32 === "true" ? [] : ["esp32-devkit-v1"]),
    ...(env.ENABLE_RP2040 === "true" ? [] : ["rpi-pico"]),
  ];
}
