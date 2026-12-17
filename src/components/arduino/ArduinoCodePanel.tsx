"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { useSketchEditor } from "./useSketchEditor";
import {
  AlertTriangle, BookPlus, CheckCircle2, Code2, Download, GripVertical,
  Hammer, OctagonAlert, Terminal, X,
} from "lucide-react";
import { parseSketchFilesFromPart, SKETCH_ACTIVE_FILE_PROP } from "../../simulation/microcontrollers/arduino/sketch";
import { triggerBlobDownload } from "../../utils/dom";
import { CompilerDiagnostics } from "./CompilerDiagnostics";
import { LibraryPicker } from "./LibraryPicker";
import { PanelOptions } from "./PanelOptions";
import { usePanelDrag } from "./usePanelDrag";
import { SerialMonitor } from "./SerialMonitor";
import { buildPartLabels } from "../../simulation/netlist";
import { microcontrollerRegistry } from "../../simulation/microcontrollers/core/MicrocontrollerRegistry";
import "../../simulation/microcontrollers/boards";
import { useArduinoStore } from "../../store/useArduinoStore";
import { useCircuitStore } from "../../store/useCircuitStore";
import { useWorkbenchLayoutStore } from "../../store/useWorkbenchLayoutStore";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => (
    <div className="cb-arduino-editor-loading">Loading code editor…</div>
  ),
});

export const ArduinoCodePanel: React.FC<{ disabledBoardIds: string[] }> = ({ disabledBoardIds }) => {
  const activePartId = useArduinoStore((s) => s.activePartId);
  const activeRightTab = useArduinoStore((s) => s.activeRightTab);

  const closePanel = useArduinoStore((s) => s.closePanel);
  const setActivePartId = useArduinoStore((s) => s.setActivePartId);
  const setActiveRightTab = useArduinoStore((s) => s.setActiveRightTab);
  const getSketchLibraries = useArduinoStore((s) => s.getSketchLibraries);
  const setActiveFileName = useArduinoStore((s) => s.setActiveFileName);
  const updateFileContent = useArduinoStore((s) => s.updateFileContent);
  const removeSketchLibrary = useArduinoStore((s) => s.removeSketchLibrary);
  const removeSketchFile = useArduinoStore((s) => s.removeSketchFile);
  const compileSketch = useArduinoStore((s) => s.compileSketch);
  const getSelectedToolchainId = useArduinoStore(
    (s) => s.getSelectedToolchainId
  );
  const setSelectedToolchainId = useArduinoStore(
    (s) => s.setSelectedToolchainId
  );

  const arduinoDock = useWorkbenchLayoutStore((s) => s.arduinoDock);
  const arduinoBottomHeight = useWorkbenchLayoutStore(
    (s) => s.arduinoBottomHeight
  );
  const arduinoSideWidth = useWorkbenchLayoutStore((s) => s.arduinoSideWidth);
  const arduinoMaximized = useWorkbenchLayoutStore((s) => s.arduinoMaximized);
  const arduinoSplitRatio = useWorkbenchLayoutStore(
    (s) => s.arduinoSplitRatio
  );
  const arduinoSplitDirection = useWorkbenchLayoutStore(
    (s) => s.arduinoSplitDirection
  );
  const arduinoPaneOrder = useWorkbenchLayoutStore((s) => s.arduinoPaneOrder);
  const showEditorPane = useWorkbenchLayoutStore((s) => s.showEditorPane);
  const showTerminalPane = useWorkbenchLayoutStore((s) => s.showTerminalPane);

  const setArduinoSplitRatio = useWorkbenchLayoutStore(
    (s) => s.setArduinoSplitRatio
  );
  const setEditorPaneVisible = useWorkbenchLayoutStore(
    (s) => s.setEditorPaneVisible
  );
  const setTerminalPaneVisible = useWorkbenchLayoutStore(
    (s) => s.setTerminalPaneVisible
  );

  const parts = useCircuitStore((s) => s.parts);
  const deviceMap = useCircuitStore((s) => s.deviceMap);
  const selectedPartIds = useCircuitStore((s) => s.selectedPartIds);
  const isSimulating = useCircuitStore((s) => s.isSimulating);

  const mcuParts = useMemo(
    () =>
      parts.filter((p) =>
        microcontrollerRegistry.isMicrocontrollerDevice(p.deviceId)
      ),
    [parts]
  );

  const partLabels = useMemo(
    () => buildPartLabels(parts, deviceMap),
    [parts, deviceMap]
  );

  const resolvedPart = mcuParts.find(part => part.id === activePartId)
    ?? mcuParts.find(part => selectedPartIds.includes(part.id))
    ?? mcuParts[0];
  const resolvedPartId = resolvedPart?.id ?? null;
  const activeBoard = resolvedPart
    ? microcontrollerRegistry.getBoardByDeviceId(resolvedPart.deviceId)
    : undefined;
  const boardDisabled = activeBoard ? disabledBoardIds.includes(activeBoard.id) : false;
  const compileState = useArduinoStore(s => resolvedPartId ? s.compileByPart[resolvedPartId] : undefined);
  const files = useMemo(
    () => resolvedPart ? parseSketchFilesFromPart(resolvedPart, activeBoard?.id) : [],
    [resolvedPart, activeBoard?.id]
  );
  const activeFileName = resolvedPart?.properties[SKETCH_ACTIVE_FILE_PROP];
  const activeFile =
    files.find((f) => f.name === activeFileName) ?? files[0] ?? null;
  const libraries = resolvedPartId ? getSketchLibraries(resolvedPartId) : [];
  const selectedToolchainId = resolvedPartId
    ? getSelectedToolchainId(resolvedPartId)
    : undefined;

  // The simulation controls in the toolbar share the panel's active board.
  useEffect(() => {
    if (resolvedPartId && resolvedPartId !== activePartId) {
      setActivePartId(resolvedPartId);
    }
  }, [resolvedPartId, activePartId, setActivePartId]);

  const [addingLibrary, setAddingLibrary] = useState(false);
  const { bodyRef, startOuterResize, startInnerSplitResize, handleHeaderDragMouseDown } = usePanelDrag();
  const { handleEditorMount, jumpTo } = useSketchEditor(
    activeFile?.name, compileState?.diagnostics, isSimulating
  );

  function handleJumpToDiagnostic(file: string, line: number, column: number) {
    if (!resolvedPartId) return;
    const target = files.find(entry => entry.name === file) ?? files[0];
    if (!target) return;
    if (!showEditorPane) setEditorPaneVisible(true);
    if (target !== activeFile) setActiveFileName(resolvedPartId, target.name);
    jumpTo({ path: "/" + resolvedPartId + "/" + target.name, line, column });
  }

  function downloadCurrentSketchFile() {
    if (!activeFile) return;
    triggerBlobDownload(new Blob([activeFile.content], { type: "text/plain;charset=utf-8" }), activeFile.name);
  }

  const errorCount = (compileState?.diagnostics ?? []).filter(
    (d) => d.severity === "error"
  ).length;
  const warningCount = (compileState?.diagnostics ?? []).filter(
    (d) => d.severity === "warning"
  ).length;
  const isSideDock = arduinoDock === "left" || arduinoDock === "right";
  const isVerticalSplit =
    arduinoSplitDirection === "vertical" ||
    (arduinoSplitDirection === "auto" && isSideDock && !arduinoMaximized);

  const panelStyle: React.CSSProperties = arduinoMaximized
    ? { flex: 1, height: "100%", width: "100%" }
    : isSideDock
      ? { width: arduinoSideWidth }
      : { height: arduinoBottomHeight };

  const bothPanesVisible = showEditorPane && showTerminalPane;
  const firstPct = `${(arduinoSplitRatio * 100).toFixed(2)}%`;
  const secondPct = `${((1 - arduinoSplitRatio) * 100).toFixed(2)}%`;
  const editorIsFirst = arduinoPaneOrder === "editor-first";

  const editorPaneEl = showEditorPane ? (
    <div
      key="editor-pane"
      className="cb-arduino-editor-pane"
      style={
        bothPanesVisible
          ? { flexBasis: editorIsFirst ? firstPct : secondPct }
          : { flex: 1 }
      }
    >
      <div className="cb-arduino-file-tabs">
        {files.filter((file) => !(files.length === 1 && file.name.endsWith(".ino"))).map((file) => {
          const isActive = file.name === activeFile?.name;
          const isPrimary = file.name.endsWith(".ino");
          return (
            <div
              key={file.name}
              className={`cb-arduino-file-tab ${isActive ? "active" : ""}`}
            >
              <button
                type="button"
                className="cb-arduino-file-tab-btn"
                onClick={() =>
                  resolvedPartId && setActiveFileName(resolvedPartId, file.name)
                }
              >
                {file.name}
              </button>
              {!isPrimary && resolvedPartId && (
                <button
                  type="button"
                  className="cb-arduino-file-close"
                  disabled={isSimulating}
                  aria-label={`Remove ${file.name}`}
                  onClick={() => removeSketchFile(resolvedPartId, file.name)}
                >
                  <X size={11} />
                </button>
              )}
            </div>
          );
        })}

        {libraries.map((library) => (
          <span key={library} className="cb-arduino-library-chip">
            {library}
            <button type="button" disabled={isSimulating} aria-label={`Remove ${library} library`}
              onClick={() => resolvedPartId && removeSketchLibrary(resolvedPartId, library)}>
              <X size={10} />
            </button>
          </span>
        ))}

        <div className="cb-arduino-compile-badge-wrap">
          {compileState?.lastResult?.ok && (
            <span className="cb-arduino-badge ok">
              <CheckCircle2 size={12} />
              <span>
                Compiled
                {compileState.lastResult.flashBytesUsed !== undefined
                  ? ` · ${compileState.lastResult.flashBytesUsed} B flash`
                  : ""}
              </span>
            </span>
          )}
          {errorCount > 0 && (
            <span className="cb-arduino-badge err">
              <OctagonAlert size={12} />
              <span>
                {errorCount} error{errorCount === 1 ? "" : "s"}
              </span>
            </span>
          )}
          {warningCount > 0 && (
            <span className="cb-arduino-badge warn">
              <AlertTriangle size={12} />
              <span>{warningCount} warn</span>
            </span>
          )}
        </div>
      </div>

      <div className="cb-arduino-monaco-wrap">
        <MonacoEditor
          height="100%"
          language="cpp"
          theme="vs-light"
          key={resolvedPartId}
          path={"/" + resolvedPartId + "/" + (activeFile?.name ?? "sketch.ino")}
          value={activeFile?.content ?? ""}
          onMount={handleEditorMount}
          onChange={(val) => {
            if (resolvedPartId && activeFile && val !== undefined) {
              updateFileContent(resolvedPartId, activeFile.name, val);
            }
          }}
          options={{
            minimap: { enabled: false },
            fontSize: 12.5,
            lineNumbers: "on",
            scrollBeyondLastLine: false,
            automaticLayout: true,
            tabSize: 2,
            wordWrap: "on",
            readOnly: isSimulating,
            padding: { top: 8, bottom: 8 },
          }}
        />
      </div>
    </div>
  ) : null;

  const terminalPaneEl =
    showTerminalPane && resolvedPartId ? (
      <div
        key="terminal-pane"
        className="cb-arduino-side-pane"
        style={
          bothPanesVisible
            ? { flexBasis: editorIsFirst ? secondPct : firstPct }
            : { flex: 1 }
        }
      >
        <div className="cb-arduino-side-tabs">
          <button
            type="button"
            className={`cb-arduino-side-tab ${activeRightTab === "serial" ? "active" : ""}`}
            aria-pressed={activeRightTab === "serial"}
            onClick={() => setActiveRightTab("serial")}
          >
            <Terminal size={13} />
            <span>Serial Monitor</span>
          </button>
          <button
            type="button"
            className={`cb-arduino-side-tab ${activeRightTab === "diagnostics" ? "active" : ""}`}
            aria-pressed={activeRightTab === "diagnostics"}
            onClick={() => setActiveRightTab("diagnostics")}
          >
            <AlertTriangle size={13} />
            <span>
              Compiler & Diagnostics
              {errorCount > 0 ? ` (${errorCount})` : ""}
            </span>
          </button>
          <button
            type="button"
            className="cb-arduino-side-hide-btn"
            onClick={() => setTerminalPaneVisible(false)}
            title="Hide Serial & Diagnostics pane (or push divider to edge)"
            aria-label="Hide Serial and Diagnostics pane"
          >
            <X size={13} />
          </button>
        </div>

        <React.Activity mode={activeRightTab === "serial" ? "visible" : "hidden"}>
          <SerialMonitor key={resolvedPartId} partId={resolvedPartId} activeBoard={activeBoard} />
        </React.Activity>
        {activeRightTab === "diagnostics" && (
          <CompilerDiagnostics
            partId={resolvedPartId}
            activeBoard={activeBoard}
            onJump={handleJumpToDiagnostic}
          />
        )}
      </div>
    ) : null;

  return (
    <section
      className={`cb-arduino-panel dock-${arduinoDock} ${arduinoMaximized ? "maximized" : ""}`}
      style={panelStyle}
      aria-label="Arduino Firmware Editor and Serial Monitor"
    >
      {!arduinoMaximized && (
        <div
          className={`cb-arduino-resizer dock-${arduinoDock}`}
          onMouseDown={startOuterResize}
          title="Drag to resize Arduino panel"
        />
      )}

      <div
        className="cb-arduino-header"
        onMouseDown={handleHeaderDragMouseDown}
      >
        <div className="cb-arduino-header-left">
          <span className="cb-arduino-panel-grip" aria-hidden="true" title="Drag to move code panel">
            <GripVertical size={14} />
          </span>
          {mcuParts.length > 1 && resolvedPartId ? (
            <select
              className="cb-arduino-select"
              aria-label="Select microcontroller board"
              value={resolvedPartId}
              onChange={(e) => setActivePartId(e.target.value)}
            >
              {mcuParts.map((p) => {
                const board = microcontrollerRegistry.getBoardByDeviceId(p.deviceId);
                return (
                  <option key={p.id} value={p.id}>
                    {partLabels[p.id] ?? p.id} · {board?.name ?? p.deviceId}
                  </option>
                );
              })}
            </select>
          ) : resolvedPartId ? (
            <span className="cb-arduino-board-chip">
              {partLabels[resolvedPartId] ?? resolvedPartId}
              {activeBoard ? ` · ${activeBoard.name}` : ""}
            </span>
          ) : null}

          {activeBoard?.wifiSimulation && (
            <span
              className="cb-arduino-board-chip"
              title={resolvedPart?.properties.wifiInternetAccess === true
                ? "Wi-Fi access point and DHCP are emulated; internet requires the configured relay to be running."
                : "Wi-Fi access point and DHCP are emulated. Select the board to edit its network settings."}
            >
              Wi-Fi · {typeof resolvedPart?.properties.wifiSsid === "string"
                ? resolvedPart.properties.wifiSsid
                : activeBoard.wifiSimulation.ssid}
            </span>
          )}

          {resolvedPartId &&
            activeBoard &&
            activeBoard.toolchains.length > 1 &&
            !isSimulating && (
              <select
                className="cb-arduino-select"
                aria-label="Select firmware toolchain"
                value={selectedToolchainId ?? activeBoard.toolchains[0]?.id ?? ""}
                onChange={(e) =>
                  setSelectedToolchainId(
                    resolvedPartId,
                    e.target.value as typeof selectedToolchainId & string
                  )
                }
              >
                {activeBoard.toolchains.map((tc) => (
                  <option key={tc.id} value={tc.id}>
                    {tc.label}
                  </option>
                ))}
              </select>
            )}

        </div>

        <div className="cb-arduino-header-right">
          <button
            type="button"
            className="cb-tool-btn cb-slick-tip"
            onClick={downloadCurrentSketchFile}
            disabled={!activeFile}
            aria-label={`Download ${activeFile?.name ?? "sketch file"}`}
            data-tooltip="Download sketch"
          >
            <Download size={14} />
          </button>
          <button type="button" className="cb-tool-btn cb-slick-tip"
            aria-label="Add Arduino library" data-tooltip="Add library"
            disabled={!activeFile || isSimulating}
            onClick={() => setAddingLibrary(true)}>
            <BookPlus size={14} />
          </button>
          {resolvedPartId && (
            <button
              type="button"
              className="cb-tool-btn cb-slick-tip"
              disabled={boardDisabled || Boolean(compileState?.compiling)}
              onClick={() => void compileSketch(resolvedPartId)}
              aria-label="Compile microcontroller firmware"
              data-tooltip={boardDisabled ? "Unavailable on this deployment" : compileState?.compiling ? "Compiling…" : "Compile sketch"}
            >
              <Hammer size={13} />
            </button>
          )}

          <PanelOptions
            partId={resolvedPartId}
            boardId={activeBoard?.id}
            bothPanesVisible={bothPanesVisible}
            isVerticalSplit={isVerticalSplit}
          />

          <button
            type="button"
            className="cb-tool-btn"
            onClick={closePanel}
            aria-label="Close Arduino panel"
            title="Hide panel"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {addingLibrary && resolvedPartId && activeFile && (
        <LibraryPicker
          key={resolvedPartId}
          partId={resolvedPartId}
          libraries={libraries}
          activeFile={activeFile}
          onClose={() => setAddingLibrary(false)}
        />
      )}

      {!resolvedPartId ? (
        <div className="cb-arduino-empty">
          <Code2 size={22} />
          <p>
            Place an <strong>Arduino Uno R3</strong> from the{" "}
            <strong>Microcontrollers</strong> category onto the circuit canvas
            to write, compile, and simulate firmware.
          </p>
        </div>
      ) : (
        <div
          ref={bodyRef}
          className={`cb-arduino-body ${isVerticalSplit ? "is-vertical" : "is-horizontal"}`}
        >
          {editorIsFirst ? editorPaneEl : terminalPaneEl}

          {bothPanesVisible && (
            <div
              className={`cb-arduino-split-sash ${isVerticalSplit ? "is-vertical" : "is-horizontal"}`}
              onMouseDown={(e) => startInnerSplitResize(e, isVerticalSplit)}
              onDoubleClick={() => setArduinoSplitRatio(0.58)}
              title="Drag to resize (push to edge to hide, double-click to reset)"
            />
          )}

          {editorIsFirst ? terminalPaneEl : editorPaneEl}
        </div>
      )}
    </section>
  );
};
