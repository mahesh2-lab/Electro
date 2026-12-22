"use client";

import { useState } from "react";
import Link from "next/link";
import { AlertTriangle, Check, Minus, RotateCcw } from "lucide-react";
import Image from "next/image";
import { CartoonSmokeCloud } from "./landing/SketchDoodles";
import styles from "../app/landing.module.css";

export type CircuitLabFocus =
  | "idle"
  | "live"
  | "wiring"
  | "alert"
  | "export"
  | "basic"
  | "output"
  | "power"
  | "input"
  | "instruments"
  | "logic"
  | "microcontrollers"
  | "prototyping"
  | "digital-sensors"
  | "analog-sensors";

interface InteractiveCircuitLabProps {
  focusMode: CircuitLabFocus;
  focusLabel: string;
  isLoggedIn: boolean;
  reducedMotion?: boolean;
}

const RESISTOR_OPTIONS = [
  { ohms: 100, label: "100 Ω", bands: ["#78350f", "#1e293b", "#78350f", "#d97706"] },
  { ohms: 150, label: "150 Ω", bands: ["#78350f", "#15803d", "#78350f", "#d97706"] },
  { ohms: 330, label: "330 Ω", bands: ["#ea580c", "#ea580c", "#78350f", "#d97706"] },
  { ohms: 1000, label: "1 kΩ", bands: ["#78350f", "#1e293b", "#dc2626", "#d97706"] },
] as const;

const VOLTAGE_STOPS = [0, 3, 5, 9, 12] as const;
const LED_VF = 2.0; // Green LED forward voltage (V)
const LED_MAX_MA = 20; // Safe rated LED current (mA)
const RESISTOR_MAX_MW = 250; // 0.25 W resistor rating

// Map capability/category hover rows to parts highlighted on the drafting canvas
const FOCUS_ZONES: Record<CircuitLabFocus, string[]> = {
  idle: [],
  live: ["meter", "led", "trace"],
  wiring: ["trace"],
  alert: ["led", "resistor"],
  export: [],
  basic: ["resistor"],
  output: ["led"],
  power: ["supply"],
  input: ["switch"],
  instruments: ["meter"],
  logic: ["switch", "led"],
  microcontrollers: ["supply", "trace"],
  prototyping: ["trace"],
  "digital-sensors": ["switch", "meter"],
  "analog-sensors": ["resistor", "meter"],
};

// Clean orthogonal green jumper path matching real Cirkit hardware coordinates:
// PS1+ (118, 224) -> down -> left-up around -> SW1 -> R1 -> D1 anode -> D1 cathode -> MM1 (+) -> MM1 (-) -> PS1- (142, 224)
const WIRE_POS_TO_SW = "M 118 205 L 118 256 L 34 256 L 34 86 L 236 86";
const WIRE_SW_TO_R1 = "M 284 86 L 376 86";
const WIRE_R1_TO_LED = "M 424 86 L 548 86 L 548 164";
const WIRE_LED_TO_MM = "M 572 164 L 572 288 L 368 288 L 368 238";
const WIRE_MM_TO_NEG = "M 344 238 L 344 288 L 142 288 L 142 205";

const SCHEM_LOOP_PATH =
  "M 116 146 L 116 86 L 230 86 M 290 86 L 360 86 M 440 86 L 560 86 L 560 154 M 560 198 L 560 270 L 382 270 M 330 270 L 116 270 L 116 206";

const FULL_TRACE_SEGMENTS = [
  WIRE_POS_TO_SW,
  WIRE_SW_TO_R1,
  WIRE_R1_TO_LED,
  WIRE_LED_TO_MM,
  WIRE_MM_TO_NEG,
];

export function InteractiveCircuitLab({
  focusMode,
  focusLabel,
  isLoggedIn,
  reducedMotion = false,
}: InteractiveCircuitLabProps) {
  const prefersReducedMotion = reducedMotion;
  const [switchClosed, setSwitchClosed] = useState(true);
  const [voltage, setVoltage] = useState(5);
  const [resistance, setResistance] = useState<number>(150);
  const [manualView, setManualView] = useState<"board" | "schematic">("board");
  const [showNodes, setShowNodes] = useState(false);

  // Derive preview values when hovering "Safety alerts" without overwriting user settings
  const isAlertDemo = focusMode === "alert";
  const effectiveSwitchClosed = isAlertDemo ? true : switchClosed;
  const effectiveVoltage = isAlertDemo ? 9 : voltage;
  const effectiveResistance = isAlertDemo ? 150 : resistance;

  const effectiveView = focusMode === "export" ? "schematic" : manualView;
  const isSchematic = effectiveView === "schematic";
  const showNodeTags =
    showNodes || focusMode === "wiring" || focusMode === "prototyping";
  const activeZones = FOCUS_ZONES[focusMode];
  const hasFocus = activeZones.length > 0 && !isAlertDemo && focusMode !== "live";
  const isZoneFocused = (zone: string) => activeZones.includes(zone);
  const partOpacity = (zone: string) =>
    hasFocus ? (isZoneFocused(zone) ? 1 : 0.36) : 1;

  // Real Ohm's law calculations
  const isConducting = effectiveSwitchClosed && effectiveVoltage > LED_VF;
  const currentAmps = isConducting
    ? (effectiveVoltage - LED_VF) / effectiveResistance
    : 0;
  const currentMa = currentAmps * 1000;
  const resistorDrop = isConducting ? effectiveVoltage - LED_VF : 0;
  const ledDrop = isConducting
    ? LED_VF
    : effectiveSwitchClosed
      ? effectiveVoltage
      : 0;
  const resistorPowerMw = isConducting ? resistorDrop * currentMa : 0;
  const isOvercurrent = currentMa > LED_MAX_MA + 0.05;
  const isResistorHot = resistorPowerMw > RESISTOR_MAX_MW;
  const brightness = isConducting ? Math.min(1, currentMa / LED_MAX_MA) : 0;

  // Dial rotation on the benchtop power supply maps 0-12 V cleanly across -135 to +135 deg
  const vKnobAngle = -135 + (effectiveVoltage / 12) * 270;
  const voltagePct = (effectiveVoltage / 12) * 100;

  const pulseDurationSec = isConducting
    ? Math.max(0.7, Math.min(3.2, 2.2 / Math.max(0.35, currentMa / 18)))
    : 0;

  const activeResistor =
    RESISTOR_OPTIONS.find((opt) => opt.ohms === effectiveResistance) ??
    RESISTOR_OPTIONS[1];

  const statusTone = !effectiveSwitchClosed
    ? "off"
    : isOvercurrent || isResistorHot
      ? "warn"
      : isConducting
        ? "ok"
        : "off";

  const statusText = !effectiveSwitchClosed
    ? "Loop open — flip SW1 to close the circuit."
    : isOvercurrent
      ? `Exceeds ${LED_MAX_MA} mA LED limit (${currentMa.toFixed(1)} mA).`
      : isResistorHot
        ? `Resistor load (${resistorPowerMw.toFixed(0)} mW) exceeds 250 mW rating.`
        : !isConducting
          ? `Increase supply above ${LED_VF.toFixed(1)} V to turn on D1.`
          : `Within 20 mA LED rating (${Math.round((currentMa / LED_MAX_MA) * 100)}% load).`;

  const wireStroke = isOvercurrent && effectiveSwitchClosed ? "#dc2626" : "#15803d";
  const wirePulseStroke = isOvercurrent && effectiveSwitchClosed ? "#fca5a5" : "#86efac";

  const nodeV1 = effectiveVoltage;
  const nodeV2 = effectiveSwitchClosed ? effectiveVoltage : 0;
  // When the switch is closed but voltage <= Vf, zero current flows through R1 so V(node3) equals Vs
  const nodeV3 = isConducting
    ? LED_VF
    : effectiveSwitchClosed
      ? effectiveVoltage
      : 0;
  const loadPct = effectiveSwitchClosed
    ? Math.min(100, (currentMa / LED_MAX_MA) * 100)
    : 0;

  const toggleSwitch = () => setSwitchClosed((prev) => !prev);
  const resetLab = () => {
    setVoltage(5);
    setResistance(150);
    setSwitchClosed(true);
    setManualView("board");
  };
  const isSmoking = effectiveSwitchClosed && (isOvercurrent || isResistorHot);

  return (
    <div className={styles.benchShell}>
      {/* Clean top bar matching the real Cirkit editor chrome */}
      <div className={styles.benchBar}>
        <div className={styles.benchBarLeft}>
          <span className={styles.benchTitle}>LED current limiter</span>
          {focusMode !== "idle" && (
            <span className={styles.benchFocusText} aria-live="polite">
              {focusLabel}
            </span>
          )}
        </div>

        <div className={styles.benchBarRight}>
          <button
            type="button"
            onClick={() => setShowNodes((prev) => !prev)}
            className={`${styles.benchToggleBtn} ${
              showNodeTags ? styles.benchToggleBtnActive : ""
            }`}
            aria-pressed={showNodeTags}
          >
            Nodes
          </button>

          <div
            className={styles.benchSegmented}
            role="tablist"
            aria-label="Circuit display mode"
          >
            {(["board", "schematic"] as const).map((mode) => {
              const selected = effectiveView === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setManualView(mode)}
                  className={`${styles.benchSegBtn} ${
                    selected ? styles.benchSegBtnActive : ""
                  }`}
                >
                  {selected && (
                    <span
                      className={styles.benchSegPill}
                      aria-hidden="true"
                    />
                  )}
                  <span className={styles.benchSegLabel}>
                    {mode === "board" ? "Board" : "Schematic"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main split workspace: drafting canvas + precision inspector */}
      <div className={styles.benchGrid}>
        <div
          className={`${styles.benchCanvas} ${
            isSchematic ? styles.benchCanvasSchematic : styles.benchCanvasBoard
          } ${isSmoking ? styles.benchCanvasSmoking : ""}`}
        >
          {isSmoking && (
            <div className={styles.benchSmokeOverlay} aria-live="polite">
              <CartoonSmokeCloud active />
              <div className={styles.benchSmokeMascotWrap}>
                <Image
                  src="/landing/sketch/mascot-smoke.webp"
                  alt="Startled LED mascot reacting to too much power"
                  width={112}
                  height={112}
                  className={styles.benchSmokeMascot}
                />
                  <span className={styles.benchSmokeTag}>
                  Too much power — magic smoke escaping
                </span>
                <button
                  type="button"
                  onClick={resetLab}
                  className={styles.benchResetBtn}
                >
                  <RotateCcw size={14} strokeWidth={2.2} aria-hidden="true" />
                  <span>Reset circuit</span>
                </button>
              </div>
            </div>
          )}
          {isSchematic ? (
            /* =====================================================
               SCHEMATIC VIEW — crisp white blueprint & IEC symbols
               ===================================================== */
            <svg
              viewBox="0 0 660 330"
              className={styles.benchSvg}
              role="img"
              aria-label={`LED circuit schematic: ${effectiveVoltage} volts, ${
                effectiveSwitchClosed ? "switch closed" : "switch open"
              }, ${activeResistor.label} resistor, ${currentMa.toFixed(1)} milliamps`}
            >
              {/* Orthogonal schematic wires */}
              <path
                d={SCHEM_LOOP_PATH}
                fill="none"
                stroke={
                  hasFocus && isZoneFocused("trace")
                    ? "#15803d"
                    : isOvercurrent && effectiveSwitchClosed
                      ? "#b42318"
                      : "#0d1b14"
                }
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={hasFocus && !isZoneFocused("trace") ? 0.35 : 1}
              />

              {/* Subtle animated current flow on schematic */}
              {isConducting && (
                <path
                  d="M 116 146 L 116 86 L 560 86 L 560 270 L 116 270 L 116 206"
                  fill="none"
                  stroke={isOvercurrent ? "#dc2626" : "#16a34a"}
                  strokeWidth="2"
                  strokeDasharray="6 24"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity="0.7"
                  className={
                    prefersReducedMotion ? undefined : styles.benchWireFlow
                  }
                  style={
                    prefersReducedMotion
                      ? undefined
                      : { animationDuration: `${pulseDurationSec}s` }
                  }
                />
              )}

              {/* DC Source PS1 */}
              <g
                transform="translate(116, 176)"
                style={{ opacity: partOpacity("supply") }}
                className={styles.benchPartGroup}
              >
                <circle
                  r="30"
                  fill="#ffffff"
                  stroke="#0d1b14"
                  strokeWidth="1.8"
                />
                <line x1="-8" y1="-9" x2="8" y2="-9" stroke="#0d1b14" strokeWidth="1.8" />
                <line x1="0" y1="-17" x2="0" y2="-1" stroke="#15803d" strokeWidth="1.8" />
                <line x1="-8" y1="10" x2="8" y2="10" stroke="#0d1b14" strokeWidth="1.8" />
                <text x="-40" y="-4" textAnchor="end" className={styles.benchRefText}>
                  PS1
                </text>
                <text x="-40" y="11" textAnchor="end" className={styles.benchValText}>
                  {effectiveVoltage.toFixed(1)} V
                </text>
              </g>

              {/* SPST Switch SW1 */}
              <g
                transform="translate(260, 86)"
                role="button"
                tabIndex={0}
                aria-label={`Toggle switch SW1, currently ${
                  effectiveSwitchClosed ? "closed" : "open"
                }`}
                aria-pressed={effectiveSwitchClosed}
                onClick={toggleSwitch}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggleSwitch();
                  }
                }}
                style={{ opacity: partOpacity("switch") }}
                className={`${styles.benchPartGroup} ${styles.benchClickable}`}
              >
                <rect x="-32" y="-22" width="64" height="44" fill="transparent" />
                <circle cx="-26" cy="0" r="4" fill="#ffffff" stroke="#0d1b14" strokeWidth="1.8" />
                <circle cx="26" cy="0" r="4" fill="#ffffff" stroke="#0d1b14" strokeWidth="1.8" />
                <line
                  x1="-22"
                  y1="0"
                  x2="22"
                  y2={effectiveSwitchClosed ? 0 : -18}
                  stroke={effectiveSwitchClosed ? "#15803d" : "#0d1b14"}
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  className={styles.benchBlade}
                />
                <text x="0" y="-30" textAnchor="middle" className={styles.benchRefText}>
                  SW1
                </text>
                <text x="0" y="24" textAnchor="middle" className={styles.benchValText}>
                  {effectiveSwitchClosed ? "closed" : "open"}
                </text>
              </g>

              {/* Resistor R1 */}
              <g
                transform="translate(400, 86)"
                style={{ opacity: partOpacity("resistor") }}
                className={styles.benchPartGroup}
              >
                <path
                  d="M -40 0 L -28 0 L -23 -10 L -14 10 L -5 -10 L 4 10 L 13 -10 L 22 10 L 27 0 L 40 0"
                  fill="none"
                  stroke={isResistorHot ? "#b42318" : "#0d1b14"}
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <text x="0" y="-22" textAnchor="middle" className={styles.benchRefText}>
                  R1
                </text>
                <text x="0" y="26" textAnchor="middle" className={styles.benchValText}>
                  {activeResistor.label}
                </text>
              </g>

              {/* LED D1 */}
              <g
                transform="translate(560, 176)"
                style={{ opacity: partOpacity("led") }}
                className={styles.benchPartGroup}
              >
                <polygon
                  points="-15,-16 15,-16 0,10"
                  fill={
                    isConducting
                      ? isOvercurrent
                        ? "#fecaca"
                        : "#bbf7d0"
                      : "#ffffff"
                  }
                  stroke="#0d1b14"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
                <line x1="-16" y1="11" x2="16" y2="11" stroke="#0d1b14" strokeWidth="2" />
                <line x1="0" y1="-22" x2="0" y2="-16" stroke="#0d1b14" strokeWidth="1.8" />
                <line x1="0" y1="11" x2="0" y2="22" stroke="#0d1b14" strokeWidth="1.8" />
                {/* Photon arrows */}
                <path
                  d="M 17 -6 L 28 -16 M 28 -16 L 22 -16 M 28 -16 L 28 -10 M 20 4 L 31 -6 M 31 -6 L 25 -6 M 31 -6 L 31 0"
                  fill="none"
                  stroke={
                    isConducting
                      ? isOvercurrent
                        ? "#b42318"
                        : "#15803d"
                      : "#73847b"
                  }
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
                <text x="40" y="-2" textAnchor="start" className={styles.benchRefText}>
                  D1
                </text>
                <text x="40" y="13" textAnchor="start" className={styles.benchValText}>
                  {isConducting ? `${LED_VF.toFixed(1)} V` : "off"}
                </text>
              </g>

              {/* Ammeter MM1 */}
              <g
                transform="translate(356, 270)"
                style={{ opacity: partOpacity("meter") }}
                className={styles.benchPartGroup}
              >
                <circle
                  r="26"
                  fill="#ffffff"
                  stroke={isOvercurrent && effectiveSwitchClosed ? "#b42318" : "#0d1b14"}
                  strokeWidth="1.8"
                />
                <text
                  x="0"
                  y="6"
                  textAnchor="middle"
                  fontSize="16"
                  fontWeight="600"
                  fill={
                    isOvercurrent && effectiveSwitchClosed
                      ? "#b42318"
                      : isConducting
                        ? "#15803d"
                        : "#4b5d53"
                  }
                >
                  A
                </text>
                <text x="0" y="44" textAnchor="middle" className={styles.benchValText}>
                  {`MM1  ${currentMa.toFixed(1)} mA`}
                </text>
              </g>

              {/* Ground symbol */}
              <g transform="translate(116, 270)">
                <line x1="0" y1="0" x2="0" y2="12" stroke="#0d1b14" strokeWidth="1.6" />
                <line x1="-11" y1="12" x2="11" y2="12" stroke="#0d1b14" strokeWidth="1.6" />
                <line x1="-7" y1="17" x2="7" y2="17" stroke="#0d1b14" strokeWidth="1.6" />
                <line x1="-3" y1="22" x2="3" y2="22" stroke="#0d1b14" strokeWidth="1.6" />
              </g>

              {showNodeTags && (
                <g className={styles.benchNodeTags}>
                  {[
                    { x: 116, y: 50, tx: 116, ty: 86, text: `N1 ${nodeV1.toFixed(1)}V` },
                    { x: 326, y: 50, tx: 326, ty: 86, text: `N2 ${nodeV2.toFixed(1)}V` },
                    { x: 560, y: 50, tx: 560, ty: 86, text: `N3 ${nodeV3.toFixed(1)}V` },
                    { x: 222, y: 306, tx: 222, ty: 270, text: "GND 0.0V" },
                  ].map((node) => (
                    <g key={node.text}>
                      <line
                        x1={node.x}
                        y1={node.y < node.ty ? node.y + 10 : node.y - 10}
                        x2={node.tx}
                        y2={node.ty}
                        stroke="#0b2e22"
                        strokeWidth="1"
                        strokeDasharray="2 2"
                        opacity="0.55"
                      />
                      <circle cx={node.tx} cy={node.ty} r="2.6" fill="#0b2e22" />
                      <g transform={`translate(${node.x}, ${node.y})`}>
                        <rect
                          x="-36"
                          y="-10"
                          width="72"
                          height="20"
                          rx="3"
                          fill="#0b2e22"
                        />
                        <text
                          x="0"
                          y="3.5"
                          textAnchor="middle"
                          className={styles.benchNodeText}
                        >
                          {node.text}
                        </text>
                      </g>
                    </g>
                  ))}
                </g>
              )}
            </svg>
          ) : (
            /* =====================================================
               BOARD VIEW — real Cirkit hardware SVGs on drafting grid
               ===================================================== */
            <svg
              viewBox="0 0 660 330"
              className={styles.benchSvg}
              role="img"
              aria-label={`Interactive hardware circuit: ${effectiveVoltage} volt bench power supply, ${
                effectiveSwitchClosed ? "closed" : "open"
              } slide switch, ${activeResistor.label} resistor, LED, and multimeter reading ${currentMa.toFixed(
                1,
              )} milliamps`}
            >
              <defs>
                {/* Realistic soft resin lens glow (restrained, never neon) */}
                <radialGradient id="hw-led-bloom" cx="50%" cy="50%" r="50%">
                  <stop
                    offset="0%"
                    stopColor={isOvercurrent ? "#ef4444" : "#22c55e"}
                    stopOpacity={0.55 * brightness}
                  />
                  <stop
                    offset="55%"
                    stopColor={isOvercurrent ? "#ef4444" : "#22c55e"}
                    stopOpacity={0.18 * brightness}
                  />
                  <stop offset="100%" stopColor="#22c55e" stopOpacity="0" />
                </radialGradient>

                <linearGradient id="hw-res-body" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#f0dcb8" />
                  <stop offset="35%" stopColor="#e2c598" />
                  <stop offset="78%" stopColor="#caa874" />
                  <stop offset="100%" stopColor="#b08c57" />
                </linearGradient>

                <clipPath id="hw-res-clip">
                  <path d="M -18 -8.2 C -14 -9.5, -10.5 -9.5, -8.5 -6.8 L 8.5 -6.8 C 10.5 -9.5, 14 -9.5, 18 -8.2 L 18 8.2 C 14 9.5, 10.5 9.5, 8.5 6.8 L -8.5 6.8 C -10.5 9.5, -14 9.5, -18 8.2 Z" />
                </clipPath>

                <linearGradient id="hw-sw-plate" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#e6eaef" />
                  <stop offset="55%" stopColor="#d2d7de" />
                  <stop offset="100%" stopColor="#b4bcc6" />
                </linearGradient>

                <linearGradient id="hw-led-off" x1="0%" y1="0%" x2="100%" y2="25%">
                  <stop offset="0%" stopColor="#a7d7b8" stopOpacity="0.65" />
                  <stop offset="55%" stopColor="#5a9e74" stopOpacity="0.72" />
                  <stop offset="100%" stopColor="#3b7a53" stopOpacity="0.88" />
                </linearGradient>

                <linearGradient id="hw-led-on" x1="0%" y1="0%" x2="100%" y2="25%">
                  <stop offset="0%" stopColor="#bbf7d0" stopOpacity="0.96" />
                  <stop offset="48%" stopColor="#22c55e" stopOpacity="0.92" />
                  <stop offset="100%" stopColor="#15803d" stopOpacity="0.96" />
                </linearGradient>

                <linearGradient id="hw-led-over" x1="0%" y1="0%" x2="100%" y2="25%">
                  <stop offset="0%" stopColor="#fee2e2" stopOpacity="0.96" />
                  <stop offset="48%" stopColor="#ef4444" stopOpacity="0.92" />
                  <stop offset="100%" stopColor="#b91c1c" stopOpacity="0.96" />
                </linearGradient>

                <filter id="hw-drop" x="-15%" y="-15%" width="130%" height="130%">
                  <feDropShadow
                    dx="0"
                    dy="3"
                    stdDeviation="4"
                    floodColor="#0d1b14"
                    floodOpacity="0.1"
                  />
                </filter>
              </defs>

              {/* Orthogonal green insulated jumper wires (authentic Cirkit style) */}
              <g
                style={{
                  opacity: hasFocus && !isZoneFocused("trace") ? 0.35 : 1,
                }}
              >
                {FULL_TRACE_SEGMENTS.map((d, idx) => (
                  <g key={idx}>
                    <path
                      d={d}
                      fill="none"
                      stroke="rgba(13, 27, 20, 0.22)"
                      strokeWidth="5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d={d}
                      fill="none"
                      stroke={wireStroke}
                      strokeWidth="3.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={styles.benchWire}
                    />
                    {isConducting && (
                      <path
                        d={d}
                        fill="none"
                        stroke={wirePulseStroke}
                        strokeWidth="1.6"
                        strokeDasharray="6 24"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className={
                          prefersReducedMotion ? undefined : styles.benchWireFlow
                        }
                        style={
                          prefersReducedMotion
                            ? undefined
                            : { animationDuration: `${pulseDurationSec}s` }
                        }
                      />
                    )}
                  </g>
                ))}
              </g>

              {/* Subtle dashed CAD focus frames when hovering a category/capability */}
              {hasFocus && isZoneFocused("supply") && (
                <rect x="46" y="100" width="168" height="126" rx="8" className={styles.benchFocusFrame} />
              )}
              {hasFocus && isZoneFocused("switch") && (
                <rect x="220" y="54" width="80" height="64" rx="8" className={styles.benchFocusFrame} />
              )}
              {hasFocus && isZoneFocused("resistor") && (
                <rect x="358" y="56" width="84" height="60" rx="8" className={styles.benchFocusFrame} />
              )}
              {hasFocus && isZoneFocused("led") && (
                <rect x="524" y="98" width="72" height="82" rx="8" className={styles.benchFocusFrame} />
              )}
              {hasFocus && isZoneFocused("meter") && (
                <rect x="306" y="150" width="100" height="114" rx="8" className={styles.benchFocusFrame} />
              )}

              {/* 1. Benchtop Power Supply (PS1) — adapted from public/art/power-supply.svg */}
              <g
                transform="translate(130, 178) scale(1.12)"
                filter="url(#hw-drop)"
                style={{ opacity: partOpacity("supply") }}
                className={styles.benchPartGroup}
              >
                <rect
                  x="-68"
                  y="-66"
                  width="136"
                  height="102"
                  rx="4"
                  fill="#e4e7ea"
                  stroke="#c1c7cf"
                  strokeWidth="1.2"
                />
                <line x1="-68" y1="12" x2="68" y2="12" stroke="#c1c7cf" strokeWidth="1" />

                {/* Voltage LCD */}
                <rect x="-60" y="-58" width="72" height="28" rx="2.5" fill="#464b4a" />
                <rect x="-57.5" y="-55.5" width="67" height="23" rx="1" fill="#d9e4e0" />
                <text
                  x="5"
                  y="-39.5"
                  textAnchor="end"
                  fill="#26302c"
                  className={styles.benchLcdText}
                  fontSize="12"
                  fontWeight="700"
                >
                  {effectiveVoltage.toFixed(2)} V
                </text>

                {/* Current LCD */}
                <rect x="-60" y="-23" width="72" height="28" rx="2.5" fill="#464b4a" />
                <rect x="-57.5" y="-20.5" width="67" height="23" rx="1" fill="#d9e4e0" />
                <text
                  x="5"
                  y="-4.5"
                  textAnchor="end"
                  fill={isOvercurrent && effectiveSwitchClosed ? "#991b1b" : "#26302c"}
                  className={styles.benchLcdText}
                  fontSize="11.5"
                  fontWeight="700"
                >
                  {currentAmps.toFixed(3)} A
                </text>

                {/* Live Rotating Voltage Knob */}
                <g transform={`translate(36, -44) rotate(${vKnobAngle})`}>
                  <circle r="12.5" fill="#464b4a" />
                  <circle
                    r="11.2"
                    fill="none"
                    stroke="#c4c4c4"
                    strokeWidth="1.6"
                    strokeDasharray="1.2 1.15"
                  />
                  <circle r="9.6" fill="#c7cbd1" />
                  <circle cx="0" cy="-6.8" r="1.4" fill="#323836" />
                </g>
                <text x="19" y="-29" fill="#4b5552" fontSize="5" fontWeight="600">0</text>
                <text x="45" y="-29" fill="#4b5552" fontSize="5" fontWeight="600">12 V</text>
                <circle
                  cx="53.5"
                  cy="-54.5"
                  r="2.2"
                  fill={effectiveSwitchClosed ? "#16a34a" : "#b8bec4"}
                />
                <text x="57.5" y="-52.8" fill="#4b5552" fontSize="5.2" fontWeight="700">CV</text>

                {/* Current Limit Knob */}
                <g transform="translate(36, -9)">
                  <circle r="12.5" fill="#464b4a" />
                  <circle
                    r="11.2"
                    fill="none"
                    stroke="#c4c4c4"
                    strokeWidth="1.6"
                    strokeDasharray="1.2 1.15"
                  />
                  <circle r="9.6" fill="#c7cbd1" />
                  <circle cx="-4.5" cy="-5" r="1.4" fill="#323836" />
                </g>
                <text x="19" y="6" fill="#4b5552" fontSize="5" fontWeight="600">0</text>
                <text x="47" y="6" fill="#4b5552" fontSize="5" fontWeight="600">1 A</text>
                <circle
                  cx="53.5"
                  cy="-19.5"
                  r="2.2"
                  fill={isOvercurrent && effectiveSwitchClosed ? "#dc2626" : "#b8bec4"}
                />
                <text x="57.5" y="-17.8" fill="#4b5552" fontSize="5.2" fontWeight="700">OC</text>

                {/* Interactive ON/OFF rocker right on the chassis */}
                <g
                  role="button"
                  tabIndex={0}
                  aria-label={`Toggle power output, currently ${
                    effectiveSwitchClosed ? "on" : "off"
                  }`}
                  onClick={toggleSwitch}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      toggleSwitch();
                    }
                  }}
                  className={styles.benchClickable}
                >
                  <rect x="-60" y="17.5" width="30" height="13" rx="6.5" fill="#c1c7cf" />
                  <rect
                    x={effectiveSwitchClosed ? -45 : -60}
                    y="17.5"
                    width="15"
                    height="13"
                    rx="6.5"
                    fill={effectiveSwitchClosed ? "#15803d" : "#4e5251"}
                    className={styles.benchChassisKnob}
                  />
                  <text
                    x={effectiveSwitchClosed ? -52.5 : -37.5}
                    y="26"
                    textAnchor="middle"
                    fill="#323836"
                    fontSize="5"
                    fontWeight="700"
                  >
                    {effectiveSwitchClosed ? "ON" : "OFF"}
                  </text>
                </g>

                {/* Terminal lead stubs connecting down to orthogonal wires */}
                <line x1="-10.7" y1="24" x2="-10.7" y2="42" stroke="#af1c1c" strokeWidth="2.8" strokeLinecap="round" />
                <line x1="10.7" y1="24" x2="10.7" y2="42" stroke="#464b4a" strokeWidth="2.8" strokeLinecap="round" />

                {/* Binding Posts */}
                <circle cx="-10.7" cy="24" r="6" fill="#af1c1c" />
                <circle cx="-10.7" cy="24" r="1.9" fill="#2b2b2b" />
                <text x="-20" y="27" textAnchor="middle" fill="#af1c1c" fontSize="8" fontWeight="700">+</text>

                <circle cx="10.7" cy="24" r="6" fill="#464b4a" />
                <circle cx="10.7" cy="24" r="1.9" fill="#2b2b2b" />
                <text x="20" y="27" textAnchor="middle" fill="#464b4a" fontSize="9" fontWeight="700">−</text>

                <text x="27" y="22.5" fill="#8b949e" fontSize="4.2" fontWeight="700">VOLTAGE</text>
                <text x="27" y="28" fill="#8b949e" fontSize="4.2" fontWeight="700">SUPPLY</text>
              </g>
              <text x="54" y="99" className={styles.benchRefText}>PS1</text>

              {/* 2. Slide Switch (SW1) — adapted from public/art/switch.svg */}
              <g
                transform="translate(260, 86) scale(1.45)"
                filter="url(#hw-drop)"
                role="button"
                tabIndex={0}
                aria-label={`Slide switch SW1, currently ${
                  effectiveSwitchClosed ? "closed" : "open"
                }`}
                aria-pressed={effectiveSwitchClosed}
                onClick={toggleSwitch}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    toggleSwitch();
                  }
                }}
                style={{ opacity: partOpacity("switch") }}
                className={`${styles.benchPartGroup} ${styles.benchClickable}`}
              >
                <line x1="-19" y1="0" x2="-11" y2="0" stroke="#8f97a0" strokeWidth="2.1" strokeLinecap="round" />
                <line x1="11" y1="0" x2="19" y2="0" stroke="#8f97a0" strokeWidth="2.1" strokeLinecap="round" />
                <rect x="-13" y="-2" width="2" height="4" rx="0.4" fill="#9ca4ae" />
                <rect x="11" y="-2" width="2" height="4" rx="0.4" fill="#9ca4ae" />
                <rect x="-11.5" y="-8" width="23" height="16" rx="2.2" fill="url(#hw-sw-plate)" stroke="#9fa7b2" strokeWidth="0.65" />
                <circle cx="-9.2" cy="-5.8" r="0.85" fill="#88909a" />
                <circle cx="9.2" cy="-5.8" r="0.85" fill="#88909a" />
                <circle cx="-9.2" cy="5.8" r="0.85" fill="#88909a" />
                <circle cx="9.2" cy="5.8" r="0.85" fill="#88909a" />
                <rect x="-8.2" y="-4.1" width="16.4" height="8.2" rx="1.1" fill="#232926" />
                <g
                  transform={`translate(${effectiveSwitchClosed ? 0.1 : -7.6}, -3.4)`}
                  className={styles.benchSliderThumb}
                >
                  <rect
                    x="0"
                    y="0"
                    width="7.6"
                    height="6.8"
                    rx="1"
                    fill={effectiveSwitchClosed ? "#15803d" : "#4a5159"}
                    stroke="#1c221f"
                    strokeWidth="0.6"
                  />
                  <line x1="2.2" y1="1.2" x2="2.2" y2="5.6" stroke="rgba(255,255,255,0.42)" strokeWidth="0.7" />
                  <line x1="3.8" y1="1.2" x2="3.8" y2="5.6" stroke="rgba(255,255,255,0.42)" strokeWidth="0.7" />
                  <line x1="5.4" y1="1.2" x2="5.4" y2="5.6" stroke="rgba(255,255,255,0.42)" strokeWidth="0.7" />
                </g>
              </g>
              <text x="260" y="64" textAnchor="middle" className={styles.benchRefText}>SW1</text>
              <text x="260" y="114" textAnchor="middle" className={styles.benchValText}>
                {effectiveSwitchClosed ? "on" : "off"}
              </text>

              {/* 3. Axial Resistor (R1) — adapted from public/art/resistor.svg with live bands */}
              <g
                transform="translate(400, 86) scale(1.45)"
                filter="url(#hw-drop)"
                style={{ opacity: partOpacity("resistor") }}
                className={styles.benchPartGroup}
              >
                <line x1="-26" y1="0" x2="-17" y2="0" stroke="#8f97a0" strokeWidth="2.1" strokeLinecap="round" />
                <line x1="17" y1="0" x2="26" y2="0" stroke="#8f97a0" strokeWidth="2.1" strokeLinecap="round" />
                <rect x="-19" y="-2.5" width="2.2" height="5" rx="0.5" fill="#a3abb4" />
                <rect x="16.8" y="-2.5" width="2.2" height="5" rx="0.5" fill="#a3abb4" />
                <path
                  d="M -18 -8.2 C -14 -9.5, -10.5 -9.5, -8.5 -6.8 L 8.5 -6.8 C 10.5 -9.5, 14 -9.5, 18 -8.2 L 18 8.2 C 14 9.5, 10.5 9.5, 8.5 6.8 L -8.5 6.8 C -10.5 9.5, -14 9.5, -18 8.2 Z"
                  fill="url(#hw-res-body)"
                  stroke={isResistorHot ? "#b42318" : "#9c7c4a"}
                  strokeWidth="0.65"
                />
                <g clipPath="url(#hw-res-clip)">
                  <rect x="-14" y="-10" width="3.2" height="20" fill={activeResistor.bands[0]} />
                  <rect x="-7" y="-10" width="3.2" height="20" fill={activeResistor.bands[1]} />
                  <rect x="0" y="-10" width="3.2" height="20" fill={activeResistor.bands[2]} />
                  <rect x="10.2" y="-10" width="3.2" height="20" fill={activeResistor.bands[3]} />
                  <rect x="-18" y="-7.5" width="36" height="3.2" fill="#ffffff" fillOpacity="0.2" />
                  <rect x="-18" y="3.5" width="36" height="6" fill="#000000" fillOpacity="0.14" />
                </g>
              </g>
              <text x="400" y="64" textAnchor="middle" className={styles.benchRefText}>R1</text>
              <text x="400" y="114" textAnchor="middle" className={styles.benchValText}>
                {activeResistor.label}
              </text>

              {/* 4. Translucent 5mm LED (D1) — adapted from public/art/led.svg */}
              <g
                transform="translate(560, 164) scale(1.65)"
                style={{ opacity: partOpacity("led") }}
                className={styles.benchPartGroup}
              >
                {isConducting && (
                  <circle
                    cx="0"
                    cy="-18"
                    r={22 + brightness * 10}
                    fill="url(#hw-led-bloom)"
                  />
                )}
                <path
                  d="M -5 -9.5 L -5 -5 L -7.2 -2 L -7.2 0"
                  fill="none"
                  stroke="#9098a1"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M 5 -9.5 L 5 -4.5 L 7.2 -1.5 L 7.2 0"
                  fill="none"
                  stroke="#828b94"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M -4.2 -13 L -4.2 -19.5 L -1.2 -19.5 L -1.2 -13"
                  fill="#2d3b32"
                  opacity="0.45"
                />
                <path
                  d="M 1.4 -13 L 1.4 -21 L 4.4 -22.5 L 4.4 -13"
                  fill="#2d3b32"
                  opacity="0.45"
                />
                <path
                  d="M -9.5 -13 L -9.5 -22.5 A 9.5 9.5 0 0 1 9.5 -22.5 L 9.5 -13 Z"
                  fill={
                    isConducting
                      ? isOvercurrent
                        ? "url(#hw-led-over)"
                        : "url(#hw-led-on)"
                      : "url(#hw-led-off)"
                  }
                  stroke={
                    isConducting
                      ? isOvercurrent
                        ? "#b91c1c"
                        : "#15803d"
                      : "#3f7d57"
                  }
                  strokeWidth="0.65"
                />
                {isConducting && (
                  <circle
                    cx="0"
                    cy="-19"
                    r="2.4"
                    fill="#ffffff"
                    opacity={0.45 + brightness * 0.45}
                  />
                )}
                <ellipse
                  cx="-3.6"
                  cy="-24.5"
                  rx="1.8"
                  ry="4"
                  transform="rotate(-22, -3.6, -24.5)"
                  fill="#ffffff"
                  fillOpacity="0.34"
                />
                <path
                  d="M -11.5 -13 L 9.5 -13 L 9.5 -9.5 L -11.5 -9.5 Q -12.5 -11.2 -11.5 -13 Z"
                  fill={
                    isConducting
                      ? isOvercurrent
                        ? "#dc2626"
                        : "#16a34a"
                      : "#4c9166"
                  }
                  stroke={
                    isConducting
                      ? isOvercurrent
                        ? "#991b1b"
                        : "#15803d"
                      : "#3a7050"
                  }
                  strokeWidth="0.65"
                />
              </g>
              <text x="588" y="128" className={styles.benchRefText}>D1</text>
              <text
                x="588"
                y="143"
                className={styles.benchValText}
                style={
                  isOvercurrent && effectiveSwitchClosed
                    ? { fill: "#b42318", fontWeight: 600 }
                    : undefined
                }
              >
                {isConducting ? (isOvercurrent ? "over max" : "lit") : "off"}
              </text>

              {/* 5. Multimeter (MM1) — adapted from public/art/multimeter.svg */}
              <g
                transform="translate(356, 212) scale(1.24)"
                filter="url(#hw-drop)"
                style={{ opacity: partOpacity("meter") }}
                className={styles.benchPartGroup}
              >
                <rect
                  x="-34"
                  y="-42"
                  width="68"
                  height="74"
                  rx="6"
                  fill="#e4a91a"
                  stroke="#c58d0f"
                  strokeWidth="0.9"
                />
                <rect x="-29.5" y="-37.5" width="59" height="65" rx="4" fill="#2a302d" />
                <rect x="-25" y="-33" width="50" height="20" rx="2" fill="#464b4a" />
                <rect x="-23.5" y="-31.5" width="47" height="17" rx="1.2" fill="#d9e4e0" />
                <text x="-21" y="-25.5" fontSize="3.6" fontWeight="700" fill="#464b4a">
                  DC A
                </text>
                <text
                  x="21"
                  y="-17.2"
                  textAnchor="end"
                  fontSize="7.8"
                  fontWeight="700"
                  fill={isOvercurrent && effectiveSwitchClosed ? "#991b1b" : "#26302c"}
                  className={styles.benchLcdText}
                >
                  {currentMa.toFixed(1)} mA
                </text>
                <text x="-16" y="-4" textAnchor="middle" fontSize="4.8" fontWeight="700" fill="#9ca7a2">V</text>
                <text x="0" y="-8" textAnchor="middle" fontSize="4.8" fontWeight="700" fill="#9ca7a2">Ω</text>
                <text x="16" y="-4" textAnchor="middle" fontSize="4.8" fontWeight="700" fill="#e4a91a">A</text>
                <circle cx="0" cy="4" r="10.2" fill="#3f4643" stroke="#57605c" strokeWidth="0.8" />
                <g transform="translate(0, 4) rotate(50)">
                  <rect x="-2" y="-9" width="4" height="18" rx="1.5" fill="#59635f" />
                  <polygon points="-1.4,-8.4 1.4,-8.4 0,-10" fill="#e4a91a" />
                  <line x1="0" y1="-7.8" x2="0" y2="-2" stroke="#e4a91a" strokeWidth="1.5" strokeLinecap="round" />
                </g>
                {/* Test probe leads connecting out the bottom into the orthogonal wires */}
                <line x1="-10" y1="22" x2="-10" y2="42" stroke="#2f3338" strokeWidth="2.4" strokeLinecap="round" />
                <line x1="10" y1="22" x2="10" y2="42" stroke="#af1c1c" strokeWidth="2.4" strokeLinecap="round" />

                <circle cx="-10" cy="20.5" r="4.8" fill="#464b4a" />
                <circle cx="-10" cy="20.5" r="2" fill="#1e2421" />
                <circle cx="10" cy="20.5" r="4.8" fill="#af1c1c" />
                <circle cx="10" cy="20.5" r="2" fill="#1e2421" />
              </g>
              <text x="306" y="168" textAnchor="end" className={styles.benchRefText}>
                MM1
              </text>

              {/* Wire node tags with leader ticks tied directly to electrical nodes */}
              {showNodeTags && (
                <g className={styles.benchNodeTags}>
                  {[
                    { x: 112, y: 50, tx: 112, ty: 86, text: `N1 ${nodeV1.toFixed(1)}V` },
                    { x: 326, y: 50, tx: 326, ty: 86, text: `N2 ${nodeV2.toFixed(1)}V` },
                    { x: 548, y: 50, tx: 548, ty: 86, text: `N3 ${nodeV3.toFixed(1)}V` },
                    { x: 242, y: 312, tx: 242, ty: 288, text: "GND 0.0V" },
                  ].map((node) => (
                    <g key={node.text}>
                      <line
                        x1={node.x}
                        y1={node.y < node.ty ? node.y + 10 : node.y - 10}
                        x2={node.tx}
                        y2={node.ty}
                        stroke="#0b2e22"
                        strokeWidth="1"
                        strokeDasharray="2 2"
                        opacity="0.55"
                      />
                      <circle cx={node.tx} cy={node.ty} r="2.6" fill="#0b2e22" />
                      <g transform={`translate(${node.x}, ${node.y})`}>
                        <rect
                          x="-36"
                          y="-10"
                          width="72"
                          height="20"
                          rx="3"
                          fill="#0b2e22"
                        />
                        <text
                          x="0"
                          y="3.5"
                          textAnchor="middle"
                          className={styles.benchNodeText}
                        >
                          {node.text}
                        </text>
                      </g>
                    </g>
                  ))}
                </g>
              )}
            </svg>
          )}
        </div>

        {/* Restrained, instrument-grade right inspector column */}
        <aside className={styles.benchInspector} aria-label="Circuit inspector">
          {/* Primary live reading — typographic with rated load bar */}
          <div className={styles.benchHeroReadout}>
            <span className={styles.benchFieldLabel}>Series current</span>
            <div className={styles.benchHeroNumRow}>
              <span
                className={`${styles.benchHeroNumber} ${
                  isOvercurrent && effectiveSwitchClosed
                    ? styles.benchTextDanger
                    : isConducting
                      ? styles.benchTextOk
                      : ""
                }`}
              >
                {currentMa.toFixed(1)}
              </span>
              <span className={styles.benchHeroUnit}>mA</span>
            </div>
            <div className={styles.benchLoadMeter} aria-hidden="true">
              <div
                className={`${styles.benchLoadFill} ${
                  isOvercurrent && effectiveSwitchClosed ? styles.benchLoadFillWarn : ""
                }`}
                style={{ transform: `scaleX(${loadPct / 100})` }}
              />
            </div>
            <div className={styles.benchMetaPair}>
              <span>R1 {resistorPowerMw.toFixed(0)} mW</span>
              <span>D1 {ledDrop.toFixed(2)} V</span>
            </div>
          </div>

          <div className={styles.benchRule} />

          {/* Supply voltage slider with clean clickable axis stops */}
          <div className={styles.benchField}>
            <div className={styles.benchFieldHeader}>
              <label htmlFor="bench-voltage-slider" className={styles.benchFieldLabel}>
                Supply voltage
              </label>
              <span className={styles.benchFieldValue}>
                {effectiveVoltage.toFixed(1)} V
              </span>
            </div>
            <input
              id="bench-voltage-slider"
              type="range"
              min={0}
              max={12}
              step={0.5}
              value={effectiveVoltage}
              onChange={(e) => setVoltage(Number(e.target.value))}
              className={styles.benchRange}
              style={{
                background: `linear-gradient(to right, #15803d 0%, #15803d ${voltagePct}%, #dfe6e1 ${voltagePct}%, #dfe6e1 100%)`,
              }}
            />
            <div className={styles.benchAxisStops}>
              {VOLTAGE_STOPS.map((stop) => {
                const pct = (stop / 12) * 100;
                const alignClass =
                  stop === 0
                    ? styles.benchStopStart
                    : stop === 12
                      ? styles.benchStopEnd
                      : styles.benchStopCenter;
                return (
                  <button
                    key={stop}
                    type="button"
                    onClick={() => setVoltage(stop)}
                    style={{ left: `${pct}%` }}
                    className={`${styles.benchStopBtn} ${alignClass} ${
                      effectiveVoltage === stop ? styles.benchStopBtnActive : ""
                    }`}
                  >
                    {stop}V
                  </button>
                );
              })}
            </div>
          </div>

          {/* Resistor joined segmented control */}
          <div className={styles.benchField}>
            <div className={styles.benchFieldHeader}>
              <span className={styles.benchFieldLabel}>Resistor (R1)</span>
              <span className={styles.benchFieldValue}>{activeResistor.label}</span>
            </div>
            <div className={styles.benchSegGroup} role="group" aria-label="Resistor value">
              {RESISTOR_OPTIONS.map((opt) => {
                const selected = effectiveResistance === opt.ohms;
                return (
                  <button
                    key={opt.ohms}
                    type="button"
                    onClick={() => setResistance(opt.ohms)}
                    aria-pressed={selected}
                    className={`${styles.benchGroupBtn} ${
                      selected ? styles.benchGroupBtnActive : ""
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className={styles.benchRule} />

          {/* Clean inline switch toggle */}
          <div className={styles.benchToggleRow}>
            <span className={styles.benchFieldLabel}>Switch (SW1)</span>
            <button
              type="button"
              role="switch"
              aria-checked={effectiveSwitchClosed}
              onClick={toggleSwitch}
              className={`${styles.benchSwitchControl} ${
                effectiveSwitchClosed ? styles.benchSwitchControlOn : ""
              }`}
            >
              <span className={styles.benchSwitchState}>
                {effectiveSwitchClosed ? "Closed" : "Open"}
              </span>
              <span className={styles.benchSwitchTrack} aria-hidden="true">
                <span className={styles.benchSwitchThumb} />
              </span>
            </button>
          </div>

          {/* Quiet typographic status line */}
          <div
            className={`${styles.benchStatusLine} ${
              statusTone === "ok"
                ? styles.benchStatusOk
                : statusTone === "warn"
                  ? styles.benchStatusWarn
                  : ""
            }`}
            role="status"
          >
            {statusTone === "ok" ? (
              <Check size={14} strokeWidth={2.2} aria-hidden="true" />
            ) : statusTone === "warn" ? (
              <AlertTriangle size={14} strokeWidth={2} aria-hidden="true" />
            ) : (
              <Minus size={14} strokeWidth={2} aria-hidden="true" />
            )}
            <span>{statusText}</span>
          </div>

          <div className={styles.benchFooterActions}>
            <button
              type="button"
              onClick={resetLab}
              className={styles.benchResetInlineBtn}
            >
              <RotateCcw size={14} strokeWidth={2} aria-hidden="true" />
              <span>Reset</span>
            </button>
            <Link
              href={isLoggedIn ? "/editor" : "/signup"}
              className={styles.benchOpenLink}
            >
              {isLoggedIn ? "Open in editor" : "Open this in the editor"}
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
