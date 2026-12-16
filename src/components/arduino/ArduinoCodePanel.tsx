"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { OnMount } from "@monaco-editor/react";
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Code2,
  Columns2,
  Cpu,
  FilePlus2,
  GripHorizontal,
  Hammer,
  Maximize2,
  Minimize2,
  MoreHorizontal,
  OctagonAlert,
  PanelBottom,
  PanelLeft,
  PanelRight,
  PanelTop,
  RotateCcw,
  Rows2,
  Send,
  Terminal,
  Trash2,
  X,
} from "lucide-react";
import { buildPartLabels } from "../../simulation/netlist";
import { ARDUINO_SKETCH_EXAMPLES } from "../../simulation/microcontrollers/arduino/sketch";
import { microcontrollerRegistry } from "../../simulation/microcontrollers/core/MicrocontrollerRegistry";
import "../../simulation/microcontrollers/arduino/boards/ArduinoUno";
import { useArduinoStore } from "../../store/useArduinoStore";
import { useCircuitStore } from "../../store/useCircuitStore";
import { useWorkbenchLayoutStore } from "../../store/useWorkbenchLayoutStore";

const MonacoEditor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => (
    <div className="cb-arduino-editor-loading">Loading code editor…</div>
  ),
});

export const ArduinoCodePanel: React.FC = () => {
  const panelOpen = useArduinoStore((s) => s.panelOpen);
  const activePartId = useArduinoStore((s) => s.activePartId);
  const activeRightTab = useArduinoStore((s) => s.activeRightTab);
  const compileByPart = useArduinoStore((s) => s.compileByPart);
  const serialByPart = useArduinoStore((s) => s.serialByPart);
  const telemetryByPart = useArduinoStore((s) => s.telemetryByPart);
  const runtimeLogs = useArduinoStore((s) => s.runtimeLogs);

  const closePanel = useArduinoStore((s) => s.closePanel);
  const setActivePartId = useArduinoStore((s) => s.setActivePartId);
  const setActiveRightTab = useArduinoStore((s) => s.setActiveRightTab);
  const getSketchFiles = useArduinoStore((s) => s.getSketchFiles);
  const getActiveFileName = useArduinoStore((s) => s.getActiveFileName);
  const setActiveFileName = useArduinoStore((s) => s.setActiveFileName);
  const updateFileContent = useArduinoStore((s) => s.updateFileContent);
  const addSketchFile = useArduinoStore((s) => s.addSketchFile);
  const removeSketchFile = useArduinoStore((s) => s.removeSketchFile);
  const applySketchExample = useArduinoStore((s) => s.applySketchExample);
  const compileSketch = useArduinoStore((s) => s.compileSketch);
  const sendSerialInput = useArduinoStore((s) => s.sendSerialInput);
  const setSerialBaudRate = useArduinoStore((s) => s.setSerialBaudRate);
  const setSerialLineEnding = useArduinoStore((s) => s.setSerialLineEnding);
  const clearSerialOutput = useArduinoStore((s) => s.clearSerialOutput);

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

  const setArduinoDock = useWorkbenchLayoutStore((s) => s.setArduinoDock);
  const setArduinoBottomHeight = useWorkbenchLayoutStore(
    (s) => s.setArduinoBottomHeight
  );
  const setArduinoSideWidth = useWorkbenchLayoutStore(
    (s) => s.setArduinoSideWidth
  );
  const toggleArduinoMaximized = useWorkbenchLayoutStore(
    (s) => s.toggleArduinoMaximized
  );
  const setArduinoSplitRatio = useWorkbenchLayoutStore(
    (s) => s.setArduinoSplitRatio
  );
  const cycleArduinoSplitDirection = useWorkbenchLayoutStore(
    (s) => s.cycleArduinoSplitDirection
  );
  const swapArduinoPanes = useWorkbenchLayoutStore((s) => s.swapArduinoPanes);
  const toggleTerminalPane = useWorkbenchLayoutStore(
    (s) => s.toggleTerminalPane
  );
  const setEditorPaneVisible = useWorkbenchLayoutStore(
    (s) => s.setEditorPaneVisible
  );
  const setTerminalPaneVisible = useWorkbenchLayoutStore(
    (s) => s.setTerminalPaneVisible
  );
  const resetLayout = useWorkbenchLayoutStore((s) => s.resetLayout);
  const startPanelDrag = useWorkbenchLayoutStore((s) => s.startPanelDrag);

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

  const resolvedPartId = useMemo(() => {
    if (activePartId && mcuParts.some((p) => p.id === activePartId)) {
      return activePartId;
    }
    const selectedMcu = mcuParts.find((p) => selectedPartIds.includes(p.id));
    if (selectedMcu) return selectedMcu.id;
    return mcuParts[0]?.id ?? null;
  }, [activePartId, mcuParts, selectedPartIds]);

  useEffect(() => {
    if (resolvedPartId && resolvedPartId !== activePartId) {
      setActivePartId(resolvedPartId);
    }
  }, [resolvedPartId, activePartId, setActivePartId]);

  const [addingFile, setAddingFile] = useState(false);
  const [newFileName, setNewFileName] = useState("");
  const [newFileError, setNewFileError] = useState<string | null>(null);
  const [serialInput, setSerialInput] = useState("");
  const [layoutMenuOpen, setLayoutMenuOpen] = useState(false);
  const serialLogRef = useRef<HTMLPreElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const layoutMenuRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);
  const monacoRef = useRef<Parameters<OnMount>[1] | null>(null);

  const files = resolvedPartId ? getSketchFiles(resolvedPartId) : [];
  const activeFileName = resolvedPartId
    ? getActiveFileName(resolvedPartId)
    : "sketch.ino";
  const activeFile =
    files.find((f) => f.name === activeFileName) ?? files[0] ?? null;

  const compileState = resolvedPartId
    ? compileByPart[resolvedPartId]
    : undefined;
  const serialState = resolvedPartId ? serialByPart[resolvedPartId] : undefined;
  const telemetry = resolvedPartId ? telemetryByPart[resolvedPartId] : undefined;

  useEffect(() => {
    if (serialLogRef.current) {
      serialLogRef.current.scrollTop = serialLogRef.current.scrollHeight;
    }
  }, [serialState?.output]);

  useEffect(() => {
    if (!layoutMenuOpen) return;
    const onDocDown = (e: MouseEvent) => {
      if (
        layoutMenuRef.current &&
        !layoutMenuRef.current.contains(e.target as Node)
      ) {
        setLayoutMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocDown);
    return () => document.removeEventListener("mousedown", onDocDown);
  }, [layoutMenuOpen]);

  useEffect(() => {
    const monaco = monacoRef.current;
    const editor = editorRef.current;
    if (!monaco || !editor || !activeFile) return;
    const model = editor.getModel();
    if (!model) return;

    const diags = (compileState?.diagnostics ?? []).filter(
      (d) => d.file === activeFile.name || d.file === "sketch.ino"
    );

    const markers = diags.map((d) => ({
      severity:
        d.severity === "warning"
          ? monaco.MarkerSeverity.Warning
          : d.severity === "note"
            ? monaco.MarkerSeverity.Info
            : monaco.MarkerSeverity.Error,
      message: d.message,
      startLineNumber: Math.max(1, d.line),
      startColumn: Math.max(1, d.column),
      endLineNumber: Math.max(1, d.line),
      endColumn: Math.max(2, d.column + 12),
    }));

    monaco.editor.setModelMarkers(model, "arduino-cli", markers);
  }, [compileState?.diagnostics, activeFile]);

  const handleEditorMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    monacoRef.current = monaco;
  };

  const handleJumpToDiagnostic = (
    file: string,
    line: number,
    column: number
  ) => {
    if (!resolvedPartId) return;
    const targetFile = files.find((f) => f.name === file) ?? files[0];
    if (targetFile) {
      setActiveFileName(resolvedPartId, targetFile.name);
    }
    window.setTimeout(() => {
      const ed = editorRef.current;
      if (!ed) return;
      ed.revealLineInCenter(line);
      ed.setPosition({ lineNumber: line, column });
      ed.focus();
    }, 20);
  };

  const startOuterResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startY = e.clientY;
    const startH = arduinoBottomHeight;
    const startW = arduinoSideWidth;

    const cleanup = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", cleanup);
    };

    const onMove = (mv: MouseEvent) => {
      if (arduinoDock === "bottom") {
        const nextH = startH + (startY - mv.clientY);
        if (nextH < 110) {
          setArduinoBottomHeight(startH);
          closePanel();
          cleanup();
          return;
        }
        setArduinoBottomHeight(nextH);
      } else if (arduinoDock === "top") {
        const nextH = startH + (mv.clientY - startY);
        if (nextH < 110) {
          setArduinoBottomHeight(startH);
          closePanel();
          cleanup();
          return;
        }
        setArduinoBottomHeight(nextH);
      } else if (arduinoDock === "right") {
        const nextW = startW + (startX - mv.clientX);
        if (nextW < 180) {
          setArduinoSideWidth(startW);
          closePanel();
          cleanup();
          return;
        }
        setArduinoSideWidth(nextW);
      } else if (arduinoDock === "left") {
        const nextW = startW + (mv.clientX - startX);
        if (nextW < 180) {
          setArduinoSideWidth(startW);
          closePanel();
          cleanup();
          return;
        }
        setArduinoSideWidth(nextW);
      }
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", cleanup);
  };

  const startInnerSplitResize = (
    e: React.MouseEvent,
    isVerticalSplit: boolean
  ) => {
    e.preventDefault();
    const bodyEl = bodyRef.current;
    if (!bodyEl) return;
    const startRatio = arduinoSplitRatio;
    const editorFirst = arduinoPaneOrder === "editor-first";
    const collapseThresholdPx = 76;

    const cleanup = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", cleanup);
    };

    const onMove = (mv: MouseEvent) => {
      const rect = bodyEl.getBoundingClientRect();
      const totalPx = Math.max(1, isVerticalSplit ? rect.height : rect.width);
      const firstPx = isVerticalSplit
        ? mv.clientY - rect.top
        : mv.clientX - rect.left;
      const secondPx = totalPx - firstPx;

      if (totalPx >= collapseThresholdPx * 2.5) {
        if (firstPx < collapseThresholdPx) {
          setArduinoSplitRatio(startRatio);
          if (editorFirst) {
            setEditorPaneVisible(false);
          } else {
            setTerminalPaneVisible(false);
          }
          cleanup();
          return;
        }
        if (secondPx < collapseThresholdPx) {
          setArduinoSplitRatio(startRatio);
          if (editorFirst) {
            setTerminalPaneVisible(false);
          } else {
            setEditorPaneVisible(false);
          }
          cleanup();
          return;
        }
      }

      setArduinoSplitRatio(firstPx / totalPx);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", cleanup);
  };

  const handleHeaderDragMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest("button, select, input, a")) return;
    const startX = e.clientX;
    const startY = e.clientY;

    const onMove = (mv: MouseEvent) => {
      if (Math.hypot(mv.clientX - startX, mv.clientY - startY) >= 6) {
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
        startPanelDrag("arduino");
      }
    };
    const onUp = () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
  };

  if (!panelOpen) return null;

  const errorCount = (compileState?.diagnostics ?? []).filter(
    (d) => d.severity === "error"
  ).length;
  const warningCount = (compileState?.diagnostics ?? []).filter(
    (d) => d.severity === "warning"
  ).length;
  const effectiveBaud = telemetry?.baudRate ?? serialState?.baudRate ?? 9600;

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
        {files.map((file) => {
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
                  aria-label={`Remove ${file.name}`}
                  onClick={() => removeSketchFile(resolvedPartId, file.name)}
                >
                  <X size={11} />
                </button>
              )}
            </div>
          );
        })}

        {addingFile && resolvedPartId ? (
          <form
            className="cb-arduino-add-file-form"
            onSubmit={(e) => {
              e.preventDefault();
              const ok = addSketchFile(
                resolvedPartId,
                newFileName,
                newFileName.endsWith(".h") || newFileName.endsWith(".hpp")
                  ? "#pragma once\n"
                  : ""
              );
              if (!ok) {
                setNewFileError("Use valid .h/.cpp/.c filename");
                return;
              }
              setNewFileName("");
              setNewFileError(null);
              setAddingFile(false);
            }}
          >
            <input
              autoFocus
              type="text"
              className="cb-arduino-add-file-input"
              placeholder="helper.h"
              value={newFileName}
              onChange={(e) => {
                setNewFileName(e.target.value);
                setNewFileError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setAddingFile(false);
                  setNewFileError(null);
                }
              }}
            />
            {newFileError && (
              <span className="cb-arduino-add-file-err">{newFileError}</span>
            )}
          </form>
        ) : (
          <button
            type="button"
            className="cb-arduino-add-file-btn"
            title="Add .h or .cpp file to sketch"
            onClick={() => setAddingFile(true)}
          >
            <FilePlus2 size={13} />
          </button>
        )}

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
          path={activeFile?.name ?? "sketch.ino"}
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
            onClick={() => setActiveRightTab("serial")}
          >
            <Terminal size={13} />
            <span>Serial Monitor</span>
          </button>
          <button
            type="button"
            className={`cb-arduino-side-tab ${activeRightTab === "diagnostics" ? "active" : ""}`}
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

        {activeRightTab === "serial" ? (
          <div className="cb-serial-pane">
            <div className="cb-serial-toolbar">
              <span
                className={`cb-serial-status ${isSimulating ? "connected" : ""}`}
              >
                <span className="cb-serial-dot" />
                {isSimulating
                  ? `Connected · ${effectiveBaud} baud`
                  : "Disconnected"}
              </span>

              <div className="cb-serial-controls">
                <select
                  aria-label="Serial baud rate"
                  className="cb-arduino-select compact"
                  value={serialState?.baudRate ?? 9600}
                  onChange={(e) =>
                    setSerialBaudRate(resolvedPartId, Number(e.target.value))
                  }
                >
                  {[9600, 19200, 38400, 57600, 115200].map((b) => (
                    <option key={b} value={b}>
                      {b} baud
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Serial line ending"
                  className="cb-arduino-select compact"
                  value={serialState?.lineEnding ?? "\n"}
                  onChange={(e) =>
                    setSerialLineEnding(
                      resolvedPartId,
                      e.target.value as "\n" | "\r\n" | ""
                    )
                  }
                >
                  <option value={"\n"}>NL (\n)</option>
                  <option value={"\r\n"}>CRLF</option>
                  <option value="">No line ending</option>
                </select>
                <button
                  type="button"
                  className="cb-tool-btn"
                  onClick={() => clearSerialOutput(resolvedPartId)}
                  title="Clear Serial Monitor"
                  aria-label="Clear Serial Monitor"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>

            <pre ref={serialLogRef} className="cb-serial-output">
              {serialState?.output ||
                (isSimulating
                  ? "Listening on UART0 (D0/D1)…"
                  : "Start simulation to stream Serial output.")}
            </pre>

            <form
              className="cb-serial-input-row"
              onSubmit={(e) => {
                e.preventDefault();
                if (!isSimulating || !serialInput) return;
                sendSerialInput(resolvedPartId, serialInput);
                setSerialInput("");
              }}
            >
              <input
                type="text"
                className="cb-prop-input"
                style={{ flex: 1, fontFamily: "var(--font-mono)" }}
                placeholder={
                  isSimulating
                    ? "Send message to Serial.read()…"
                    : "Start simulation to send serial input"
                }
                disabled={!isSimulating}
                value={serialInput}
                onChange={(e) => setSerialInput(e.target.value)}
              />
              <button
                type="submit"
                className="cb-file-btn"
                disabled={!isSimulating || !serialInput}
              >
                <Send size={13} />
                <span>Send</span>
              </button>
            </form>
          </div>
        ) : (
          <div className="cb-diag-pane">
            {compileState?.errorMessage && (
              <div className="cb-diag-banner err">
                <OctagonAlert size={14} />
                <span>{compileState.errorMessage}</span>
              </div>
            )}

            {compileState?.lastResult?.ok && (
              <div className="cb-diag-banner ok">
                <CheckCircle2 size={14} />
                <span>
                  Build succeeded in {compileState.lastResult.durationMs} ms
                  {compileState.lastResult.cached ? " (cached)" : ""}.
                  {compileState.lastResult.flashBytesUsed !== undefined &&
                    compileState.lastResult.flashBytesMax !== undefined &&
                    ` Flash: ${compileState.lastResult.flashBytesUsed}/${compileState.lastResult.flashBytesMax} B.`}
                </span>
              </div>
            )}

            {(compileState?.diagnostics.length ?? 0) > 0 && (
              <div className="cb-diag-list">
                {compileState!.diagnostics.map((d, idx) => (
                  <button
                    key={idx}
                    type="button"
                    className={`cb-diag-item ${d.severity}`}
                    onClick={() =>
                      handleJumpToDiagnostic(d.file, d.line, d.column)
                    }
                  >
                    <span className="cb-diag-loc">
                      {d.file}:{d.line}:{d.column}
                    </span>
                    <span className="cb-diag-msg">{d.message}</span>
                  </button>
                ))}
              </div>
            )}

            {compileState?.lastResult?.stderr &&
              (compileState?.diagnostics.length ?? 0) === 0 &&
              !compileState.lastResult.ok && (
                <pre className="cb-diag-raw">
                  {compileState.lastResult.stderr}
                </pre>
              )}

            {telemetry && (
              <div className="cb-diag-telemetry">
                <div>
                  <strong>PC:</strong> 0x
                  {telemetry.pc.toString(16).padStart(4, "0")}
                </div>
                <div>
                  <strong>Cycles:</strong>{" "}
                  {telemetry.totalCycles.toLocaleString()}
                </div>
                <div>
                  <strong>Time:</strong> {telemetry.simTimeMs.toFixed(1)} ms
                </div>
                <div>
                  <strong>Firmware:</strong>{" "}
                  {telemetry.firmwareLoaded ? "Loaded" : "None"}
                </div>
              </div>
            )}

            {runtimeLogs.length > 0 && (
              <div className="cb-diag-logs">
                {runtimeLogs.slice(-20).map((log) => (
                  <div key={log.id} className={`cb-diag-log ${log.level}`}>
                    [{log.timestamp}] {log.source}: {log.message}
                  </div>
                ))}
              </div>
            )}
          </div>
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
        title="Drag header to move dock"
      >
        <div className="cb-arduino-header-left">
          <div className="cb-arduino-title cb-drag-handle">
            <GripHorizontal
              size={13}
              strokeWidth={1.75}
              className="cb-grip-icon"
            />
            <Cpu size={14} strokeWidth={1.8} />
            <span>Code</span>
          </div>

          {mcuParts.length > 1 && resolvedPartId ? (
            <select
              className="cb-arduino-select"
              aria-label="Select Arduino board"
              value={resolvedPartId}
              onChange={(e) => setActivePartId(e.target.value)}
            >
              {mcuParts.map((p) => (
                <option key={p.id} value={p.id}>
                  {partLabels[p.id] ?? p.id} — Uno R3
                </option>
              ))}
            </select>
          ) : resolvedPartId ? (
            <span className="cb-arduino-board-chip">
              {partLabels[resolvedPartId] ?? resolvedPartId}
            </span>
          ) : null}

          {resolvedPartId && !isSimulating && (
            <select
              className="cb-arduino-select"
              aria-label="Load starter sketch example"
              value=""
              onChange={(e) => {
                if (e.target.value) {
                  applySketchExample(resolvedPartId, e.target.value);
                }
              }}
            >
              <option value="" disabled>
                Examples…
              </option>
              {ARDUINO_SKETCH_EXAMPLES.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.label}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="cb-arduino-header-right">
          {resolvedPartId && (
            <button
              type="button"
              className="cb-file-btn"
              disabled={Boolean(compileState?.compiling)}
              onClick={() => void compileSketch(resolvedPartId)}
              title="Compile sketch with Arduino CLI (arduino:avr:uno)"
            >
              <Hammer size={13} />
              <span>{compileState?.compiling ? "Compiling…" : "Compile"}</span>
            </button>
          )}

          <div className="cb-layout-cluster" ref={layoutMenuRef}>
            <button
              type="button"
              className={`cb-tool-btn ${showTerminalPane ? "active" : ""}`}
              onClick={toggleTerminalPane}
              title={showTerminalPane ? "Hide Serial Monitor" : "Show Serial Monitor"}
              aria-label={showTerminalPane ? "Hide Serial Monitor" : "Show Serial Monitor"}
            >
              <Terminal size={14} />
            </button>

            <button
              type="button"
              className={`cb-tool-btn ${layoutMenuOpen ? "active" : ""}`}
              onClick={() => setLayoutMenuOpen((v) => !v)}
              title="Dock & panel options"
              aria-label="Dock and panel options"
              aria-expanded={layoutMenuOpen}
            >
              <MoreHorizontal size={15} />
            </button>

            {layoutMenuOpen && (
              <div className="cb-layout-popover" role="menu">
                <div className="cb-view-section-label">Dock Position</div>
                <div className="cb-view-seg cb-layout-seg-full" role="group" aria-label="Dock position">
                  <button
                    type="button"
                    className={`cb-view-seg-btn icon-only ${arduinoDock === "left" ? "active" : ""}`}
                    onClick={() => {
                      setArduinoDock("left");
                      setLayoutMenuOpen(false);
                    }}
                    title="Dock Left"
                  >
                    <PanelLeft size={13} />
                  </button>
                  <button
                    type="button"
                    className={`cb-view-seg-btn icon-only ${arduinoDock === "bottom" ? "active" : ""}`}
                    onClick={() => {
                      setArduinoDock("bottom");
                      setLayoutMenuOpen(false);
                    }}
                    title="Dock Bottom"
                  >
                    <PanelBottom size={13} />
                  </button>
                  <button
                    type="button"
                    className={`cb-view-seg-btn icon-only ${arduinoDock === "right" ? "active" : ""}`}
                    onClick={() => {
                      setArduinoDock("right");
                      setLayoutMenuOpen(false);
                    }}
                    title="Dock Right"
                  >
                    <PanelRight size={13} />
                  </button>
                  <button
                    type="button"
                    className={`cb-view-seg-btn icon-only ${arduinoDock === "top" ? "active" : ""}`}
                    onClick={() => {
                      setArduinoDock("top");
                      setLayoutMenuOpen(false);
                    }}
                    title="Dock Top"
                  >
                    <PanelTop size={13} />
                  </button>
                </div>

                {bothPanesVisible && (
                  <>
                    <div className="cb-context-divider" />
                    <button
                      type="button"
                      className="cb-view-row"
                      onClick={() => {
                        cycleArduinoSplitDirection();
                        setLayoutMenuOpen(false);
                      }}
                    >
                      <span className="cb-view-row-left">
                        {isVerticalSplit ? (
                          <Columns2 size={14} className="cb-view-icon" />
                        ) : (
                          <Rows2 size={14} className="cb-view-icon" />
                        )}
                        <span>
                          {isVerticalSplit ? "Side-by-Side Split" : "Stacked Split"}
                        </span>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="cb-view-row"
                      onClick={() => {
                        swapArduinoPanes();
                        setLayoutMenuOpen(false);
                      }}
                    >
                      <span className="cb-view-row-left">
                        <ArrowLeftRight size={14} className="cb-view-icon" />
                        <span>Swap Code &amp; Serial</span>
                      </span>
                    </button>
                  </>
                )}

                <div className="cb-context-divider" />
                <button
                  type="button"
                  className="cb-view-row"
                  onClick={() => {
                    toggleArduinoMaximized();
                    setLayoutMenuOpen(false);
                  }}
                >
                  <span className="cb-view-row-left">
                    {arduinoMaximized ? (
                      <Minimize2 size={14} className="cb-view-icon" />
                    ) : (
                      <Maximize2 size={14} className="cb-view-icon" />
                    )}
                    <span>{arduinoMaximized ? "Restore Size" : "Maximize Panel"}</span>
                  </span>
                </button>
                <button
                  type="button"
                  className="cb-view-row"
                  onClick={() => {
                    resetLayout();
                    setLayoutMenuOpen(false);
                  }}
                >
                  <span className="cb-view-row-left">
                    <RotateCcw size={14} className="cb-view-icon" />
                    <span>Reset Layout</span>
                  </span>
                </button>
              </div>
            )}
          </div>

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
