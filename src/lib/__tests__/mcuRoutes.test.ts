import { afterEach, expect, it, vi } from "vitest";
import { POST as compile } from "../../app/api/mcu/compile/route";
import { POST as session } from "../../app/api/mcu/session/route";
import { POST as legacyCompile } from "../../app/api/arduino/compile/route";
import { getDisabledMcuBoardIds } from "../mcuAvailability";
import { firmwareToolchainRegistry } from "../../simulation/microcontrollers/core/FirmwareToolchainRegistry";

const auth = vi.hoisted(() => vi.fn());
vi.mock("../../utils/auth", () => ({ getCurrentSession: auth }));
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); });

it("requires an explicit true flag for experimental microcontroller availability", () => {
  expect(getDisabledMcuBoardIds({})).toEqual(["esp32-devkit-v1", "rpi-pico"]);
  expect(getDisabledMcuBoardIds({ ENABLE_ESP32: "true", ENABLE_RP2040: "false" })).toEqual(["rpi-pico"]);
  expect(getDisabledMcuBoardIds({ ENABLE_ESP32: "false", ENABLE_RP2040: "true" })).toEqual(["esp32-devkit-v1"]);
  expect(getDisabledMcuBoardIds({ ENABLE_ESP32: "true", ENABLE_RP2040: "true" })).toEqual([]);
});

it("blocks unavailable boards from both compilation routes before resolving the compiler", async () => {
  auth.mockResolvedValue({ user: { id: "test" } });
  vi.stubEnv("ENABLE_ESP32", "false");
  vi.stubEnv("ENABLE_RP2040", "false");
  const resolve = vi.spyOn(firmwareToolchainRegistry, "resolveForBoard");
  for (const handler of [compile, legacyCompile]) {
    for (const selection of [{ boardId: "esp32-devkit-v1" }, { fqbn: "rp2040:rp2040:rpipico" }]) {
      const response = await handler(new Request("http://localhost/api/mcu/compile", {
        method: "POST",
        body: JSON.stringify({ ...selection, files: [{ name: "sketch.ino", content: "void setup() {} void loop() {}" }] }),
      }));
      expect(response.status).toBe(403);
      expect(await response.json()).toHaveProperty("error", expect.stringContaining("unavailable"));
    }
  }
  expect(resolve).not.toHaveBeenCalled();
});

it("rejects disabled boards at the sandbox gateway", async () => {
  auth.mockResolvedValue({ user: { id: "test" } });
  vi.stubEnv("ENABLE_ESP32", "false");
  vi.stubEnv("ENABLE_RP2040", "false");
  for (const boardId of ["esp32-devkit-v1", "rpi-pico"]) {
    const response = await session(new Request("http://localhost/api/mcu/session", {
      method: "POST", body: JSON.stringify({ action: "create", boardId }),
    }));
    expect(response.status).toBe(403);
  }
});

it.each(["development", "test", "production"] as const)("requires an isolated runner in %s", async (env) => {
  auth.mockResolvedValue({ user: { id: `missing-runner-${env}` } });
  vi.stubEnv("NODE_ENV", env);
  vi.stubEnv("MCU_COMPILER_RUNNER_URL", "");
  vi.stubEnv("MCU_COMPILER_AUTH_TOKEN", "");
  const resolve = vi.spyOn(firmwareToolchainRegistry, "resolveForBoard");
  for (const [handler, url] of [
    [compile, "http://localhost/api/mcu/compile"],
    [legacyCompile, "http://localhost/api/arduino/compile"],
  ] as const) {
    const response = await handler(new Request(url, {
      method: "POST",
      body: JSON.stringify({ boardId: "arduino-uno", files: [{ name: "sketch.ino", content: "void setup() {} void loop() {}" }] }),
    }));
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "An isolated compiler runner is required." });
  }
  expect(resolve).not.toHaveBeenCalled();
});

for (const handler of [compile, session]) {
  it(handler.name + " rejects invalid or oversized requests before starting a job", async () => {
    auth.mockResolvedValue({ user: { id: "test" } });
    const request = (size: number) => new Request("http://localhost/api/mcu", {
      method: "POST", body: "{", headers: { "Content-Length": String(size) },
    });
    expect((await handler(request(1))).status).toBe(400);
    expect((await handler(request(13 * 1024 * 1024))).status).toBe(413);
  });

  it(handler.name + " keeps unexpected failures out of response bodies", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    auth.mockRejectedValueOnce(new Error("internal message"));
    const res = await handler(new Request("http://localhost/api/mcu", { method: "POST" }));
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain("internal message");
  });
}
