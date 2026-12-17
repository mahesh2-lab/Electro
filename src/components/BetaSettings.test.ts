import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { BetaSettings } from "./BetaSettings";

vi.mock("../app/(app)/(workspace)/profile/actions", () => ({ saveBetaSettings: vi.fn() }));

it("keeps the beta switch and both board options visible but disables unavailable options", () => {
  const html = renderToStaticMarkup(createElement(BetaSettings, {
    userId: "test",
    settings: { enabled: true, options: ["esp32-devkit-v1", "rpi-pico", "pins"] },
    disabledBoardIds: ["esp32-devkit-v1", "rpi-pico"],
  }));
  expect(html).toContain("Test as a beta user");
  expect(html).toContain("ESP32 DevKit V1");
  expect(html).toContain("Raspberry Pi Pico");
  expect(html.match(/Unavailable on this deployment\./g)).toHaveLength(2);
  expect(html.match(/<input[^>]+disabled=""[^>]*>/g)).toHaveLength(2);
  expect(html).toContain("1 of 6 active");
});

it("makes both experimental board preferences selectable when deployed", () => {
  const html = renderToStaticMarkup(createElement(BetaSettings, {
    userId: "test",
    settings: { enabled: true, options: ["esp32-devkit-v1", "rpi-pico"] },
    disabledBoardIds: [],
  }));
  expect(html).not.toContain("Unavailable on this deployment.");
  expect(html).not.toContain('disabled=""');
  expect(html).toContain("2 of 6 active");
});
