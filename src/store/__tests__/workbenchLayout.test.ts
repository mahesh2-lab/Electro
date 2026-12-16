import { beforeEach, describe, expect, it } from "vitest";
import {
  DEFAULT_WORKBENCH_LAYOUT,
  useWorkbenchLayoutStore,
} from "../useWorkbenchLayoutStore";

describe("useWorkbenchLayoutStore (VS Code-style workbench layout)", () => {
  beforeEach(() => {
    useWorkbenchLayoutStore.getState().resetLayout();
  });

  it("supports docking Arduino panel to left, right, top, bottom and clamping sizes", () => {
    const store = useWorkbenchLayoutStore.getState();
    store.setArduinoDock("left");
    expect(useWorkbenchLayoutStore.getState().arduinoDock).toBe("left");

    store.setArduinoSideWidth(1200);
    expect(useWorkbenchLayoutStore.getState().arduinoSideWidth).toBe(860);

    store.setArduinoSideWidth(100);
    expect(useWorkbenchLayoutStore.getState().arduinoSideWidth).toBe(320);

    store.setArduinoDock("bottom");
    store.setArduinoBottomHeight(900);
    expect(useWorkbenchLayoutStore.getState().arduinoBottomHeight).toBe(680);
  });

  it("supports swapping panes, toggling split direction, and guarding against hiding both panes", () => {
    const store = useWorkbenchLayoutStore.getState();
    expect(useWorkbenchLayoutStore.getState().arduinoPaneOrder).toBe("editor-first");

    store.swapArduinoPanes();
    expect(useWorkbenchLayoutStore.getState().arduinoPaneOrder).toBe("terminal-first");

    store.cycleArduinoSplitDirection();
    expect(useWorkbenchLayoutStore.getState().arduinoSplitDirection).toBe("vertical");

    // Hiding editor leaves terminal visible; trying to hide the last visible pane restores both
    store.toggleEditorPane();
    expect(useWorkbenchLayoutStore.getState().showEditorPane).toBe(false);
    expect(useWorkbenchLayoutStore.getState().showTerminalPane).toBe(true);

    store.toggleTerminalPane();
    expect(useWorkbenchLayoutStore.getState().showEditorPane).toBe(true);
    expect(useWorkbenchLayoutStore.getState().showTerminalPane).toBe(true);

    // Explicit edge-push collapse hides terminal cleanly, while blocking both from staying hidden
    store.setTerminalPaneVisible(false);
    expect(useWorkbenchLayoutStore.getState().showTerminalPane).toBe(false);
    expect(useWorkbenchLayoutStore.getState().showEditorPane).toBe(true);

    store.setEditorPaneVisible(false);
    expect(useWorkbenchLayoutStore.getState().showEditorPane).toBe(false);
    expect(useWorkbenchLayoutStore.getState().showTerminalPane).toBe(true);
  });

  it("supports drag-and-drop docking for both Arduino panel and Components sidebar, plus resetLayout", () => {
    const store = useWorkbenchLayoutStore.getState();

    store.startPanelDrag("arduino");
    store.setHoverDockZone("right");
    store.commitPanelDrop("right");
    expect(useWorkbenchLayoutStore.getState().arduinoDock).toBe("right");
    expect(useWorkbenchLayoutStore.getState().activeDragPanel).toBeNull();

    store.startPanelDrag("components");
    store.setHoverDockZone("left");
    store.commitPanelDrop("left");
    expect(useWorkbenchLayoutStore.getState().componentsDock).toBe("left");

    store.setComponentsWidth(360);
    expect(useWorkbenchLayoutStore.getState().componentsWidth).toBe(360);

    store.resetLayout();
    const reset = useWorkbenchLayoutStore.getState();
    expect(reset.arduinoDock).toBe(DEFAULT_WORKBENCH_LAYOUT.arduinoDock);
    expect(reset.componentsDock).toBe(DEFAULT_WORKBENCH_LAYOUT.componentsDock);
    expect(reset.componentsWidth).toBe(DEFAULT_WORKBENCH_LAYOUT.componentsWidth);
  });
});
