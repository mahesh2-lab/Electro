import { CheckCircle2, OctagonAlert } from "lucide-react";
import type { BoardDefinition } from "../../simulation/microcontrollers/core/types";
import { useArduinoStore } from "../../store/useArduinoStore";

interface CompilerDiagnosticsProps {
  partId: string;
  activeBoard?: BoardDefinition;
  onJump: (file: string, line: number, column: number) => void;
}

export function CompilerDiagnostics({ partId, activeBoard, onJump }: CompilerDiagnosticsProps) {
  const compileState = useArduinoStore(s => s.compileByPart[partId]);
  const telemetry = useArduinoStore(s => s.telemetryByPart[partId]);
  const runtimeLogs = useArduinoStore(s => s.runtimeLogs);

  return (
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
          {compileState?.diagnostics.map((d, idx) => (
            <button
              key={idx}
              type="button"
              className={`cb-diag-item ${d.severity}`}
              onClick={() =>
                onJump(d.file, d.line, d.column)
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

      {activeBoard && (
        <div className="cb-diag-telemetry">
          <div>
            <strong>Board:</strong> {activeBoard.name} ({activeBoard.mcu})
          </div>
          <div>
            <strong>Supply:</strong> {activeBoard.vcc} V
          </div>
          <div>
            <strong>Unsupported:</strong>{" "}
            {Object.entries(activeBoard.availablePeripherals)
              .filter(([, level]) => level === "unsupported")
              .map(([name]) => name.toUpperCase())
              .join(", ") || "None"}
          </div>
          <div>
            <strong>Partial:</strong>{" "}
            {Object.entries(activeBoard.availablePeripherals)
              .filter(([, level]) => level === "partial")
              .map(([name]) => name.toUpperCase())
              .join(", ") || "None"}
          </div>
        </div>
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
          {activeBoard?.wifiSimulation && (
            <div>
              <strong>Internet relay:</strong>{" "}
              {!telemetry.wifiRelay?.configured
                ? "Off"
                : telemetry.wifiRelay.connected === true
                  ? `Connected · ${telemetry.wifiRelay.activeFlows} active flows`
                  : telemetry.wifiRelay.unreachable
                    ? "Unreachable"
                    : telemetry.wifiRelay.connected === false
                      ? "Disconnected"
                      : "Waiting for status"}
            </div>
          )}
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
  );
}
