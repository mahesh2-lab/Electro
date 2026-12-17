import { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, Send, Trash2 } from "lucide-react";
import type { BoardDefinition } from "../../simulation/microcontrollers/core/types";
import { useArduinoStore } from "../../store/useArduinoStore";
import { useCircuitStore } from "../../store/useCircuitStore";

const scrollKey = "arduino-serial-auto-scroll";

interface SerialMonitorProps {
  partId: string;
  activeBoard?: BoardDefinition;
}

export function SerialMonitor({ partId, activeBoard }: SerialMonitorProps) {
  const serialState = useArduinoStore(s => s.serialByPart[partId]);
  const baudRate = useArduinoStore(s => s.telemetryByPart[partId]?.baudRate);
  const monitorAvailable = useArduinoStore(s => s.telemetryByPart[partId]?.capabilities?.hasSerialMonitor);
  const isSimulating = useCircuitStore(s => s.isSimulating);
  const sendSerialInput = useArduinoStore((s) => s.sendSerialInput);
  const setSerialBaudRate = useArduinoStore((s) => s.setSerialBaudRate);
  const setSerialLineEnding = useArduinoStore((s) => s.setSerialLineEnding);
  const clearSerialOutput = useArduinoStore((s) => s.clearSerialOutput);
  const [serialInput, setSerialInput] = useState("");
  const [serialAutoScroll, setSerialAutoScroll] = useState(() => {
    try {
      return typeof window === "undefined" || localStorage.getItem(scrollKey) !== "off";
    } catch {
      return true;
    }
  });
  const serialLogRef = useRef<HTMLPreElement>(null);
  const defaultBaudRate = activeBoard?.defaultSerialBaud ?? 9600;
  const effectiveBaud = baudRate ?? serialState?.baudRate ?? defaultBaudRate;
  const serialSupported = monitorAvailable ?? (activeBoard?.availablePeripherals.uart !== "unsupported");

  useEffect(() => {
    if (serialAutoScroll && serialLogRef.current) {
      serialLogRef.current.scrollTop = serialLogRef.current.scrollHeight;
    }
  }, [serialState?.output, serialAutoScroll]);

  function toggleSerialAutoScroll() {
    const next = !serialAutoScroll;
    setSerialAutoScroll(next);
    try {
      localStorage.setItem(scrollKey, next ? "on" : "off");
    } catch {
      // Keep the control usable for this session.
    }
  }

  return (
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
            value={serialState?.baudRate ?? defaultBaudRate}
            onChange={(e) =>
              setSerialBaudRate(partId, Number(e.target.value))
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
                partId,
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
            className={`cb-tool-btn cb-slick-tip ${serialAutoScroll ? "active" : ""}`}
            onClick={toggleSerialAutoScroll}
            aria-label={`Turn auto-scroll ${serialAutoScroll ? "off" : "on"}`}
            aria-pressed={serialAutoScroll}
            data-tooltip={`Auto-scroll ${serialAutoScroll ? "on" : "off"}`}
          >
            <ArrowDownToLine size={13} />
          </button>
          <button
            type="button"
            className="cb-tool-btn"
            onClick={() => clearSerialOutput(partId)}
            title="Clear Serial Monitor"
            aria-label="Clear Serial Monitor"
          >
            <Trash2 size={13} />
          </button>
        </div>
      </div>

      <pre ref={serialLogRef} className="cb-serial-output">
        {serialState?.output ||
          (!serialSupported
            ? "Serial monitor is not supported by this backend."
            : isSimulating
              ? activeBoard?.id === "rpi-pico"
                ? "Listening on USB CDC & UART0 (GP0/GP1)…"
                : "Listening on UART0 (D0/D1)…"
              : "Start simulation to stream Serial output.")}
      </pre>

      <form
        className="cb-serial-input-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (!isSimulating || !serialInput || !serialSupported) return;
          sendSerialInput(partId, serialInput);
          setSerialInput("");
        }}
      >
        <input
          type="text"
          aria-label="Serial message"
          className="cb-prop-input"
          style={{ flex: 1, fontFamily: "var(--font-mono)" }}
          placeholder={
            !serialSupported
              ? "Serial input unsupported on this MCU backend"
              : isSimulating
                ? "Send message to Serial.read()…"
                : "Start simulation to send serial input"
          }
          disabled={!isSimulating || !serialSupported}
          value={serialInput}
          onChange={(e) => setSerialInput(e.target.value)}
        />
        <button
          type="submit"
          className="cb-file-btn"
          disabled={!isSimulating || !serialInput || !serialSupported}
        >
          <Send size={13} />
          <span>Send</span>
        </button>
      </form>
    </div>
  );
}
