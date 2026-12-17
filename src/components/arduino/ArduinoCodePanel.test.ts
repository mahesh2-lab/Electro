import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useArduinoStore } from "../../store/useArduinoStore";
import { useCircuitStore } from "../../store/useCircuitStore";
import { useWorkbenchLayoutStore } from "../../store/useWorkbenchLayoutStore";
import { ArduinoCodePanel } from "./ArduinoCodePanel";

// Render the same snapshot as the mounted editor, including the preloaded project.
vi.mock("zustand", async importOriginal => {
  const actual = await importOriginal<typeof import("zustand")>();
  return {
    ...actual,
    create<T>(init: import("zustand").StateCreator<T>) {
      const store = actual.createStore(init);
      const snapshot = { ...store, getInitialState: store.getState };
      return Object.assign(
        <U>(selector: (state: T) => U) => actual.useStore(snapshot, selector),
        store,
      );
    },
  };
});

const parts = ["uno-a", "uno-b"].map(id => ({
  id, deviceId: "arduino-uno", x: 0, y: 0, rotation: 0 as const,
  properties: {
    sketchFiles: JSON.stringify([{ name: id + ".ino", content: "void setup() {}" }]),
    sketchLibraries: JSON.stringify([id + "-library"]),
  },
}));

describe("Arduino code panel", () => {
  beforeEach(() => {
    useCircuitStore.setState({ parts, selectedPartIds: ["uno-b"] });
    useWorkbenchLayoutStore.setState({ showEditorPane: true, showTerminalPane: true });
  });

  afterEach(() => {
    useArduinoStore.setState(useArduinoStore.getInitialState());
    useWorkbenchLayoutStore.setState(useWorkbenchLayoutStore.getInitialState());
    useCircuitStore.setState(useCircuitStore.getInitialState());
  });

  it.each([
    ["uno-a", "uno-a", "uno-b"],
    ["removed", "uno-b", "uno-a"],
  ])("resolves %s and shows only its sketch, libraries and output", (activePartId, shown, other) => {
    useArduinoStore.setState({
      panelOpen: true,
      activePartId,
      serialByPart: {
        "uno-a": { output: "uno-a-output", baudRate: 9600, lineEnding: "\n" },
        "uno-b": { output: "uno-b-output", baudRate: 115200, lineEnding: "" },
      },
    });
    const html = renderToStaticMarkup(createElement(ArduinoCodePanel, { disabledBoardIds: [] }));
    for (const suffix of [".ino", "-library", "-output"]) {
      expect(html).toContain(shown + suffix);
      expect(html).not.toContain(other + suffix);
    }
    expect(html).toContain("uno-a · Arduino");
    expect(html).toContain("uno-b · Arduino");
  });
});
