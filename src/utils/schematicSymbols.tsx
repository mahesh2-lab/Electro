import React from 'react';
import { getDevicePins, getDeviceProp, normalizeArtPath } from '../registry/deviceLoader';
import { ComponentSimOutput, DeviceDefinition, PlacedPart, Point } from '../types/circuit';
import {
  BREADBOARD_SIZES,
  parseBreadboardSize,
  readBreadboardSupplySettings,
} from './breadboard';
import { formatValueWithUnit } from './units';

export interface SchematicBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface RenderedSchematicSymbol {
  /** Full visual bounding box including symbol geometry & labels */
  bounds: SchematicBounds;
  /** Tight interior body box (strictly inside pin terminals) avoided by wire router */
  bodyBounds: SchematicBounds;
  /** Standard schematic pin positions in local symbol coordinates (multiples of 10) */
  pins: Record<string, Point>;
  /** Secondary component value string (e.g. '220 Ω', '5 V', '100 µF') */
  valueLabel?: string;
  element: React.ReactNode;
}

function renderTwoColumnBoard(
  leftPins: string[],
  rightPins: string[],
  title: string,
  valueLabel: string
): RenderedSchematicSymbol {
  const rows = Math.max(leftPins.length, rightPins.length);
  const boxH = rows * 20 + 20;
  const halfH = Math.round(boxH / 20) * 10;
  const halfW = 50;
  const pinsMap: Record<string, Point> = {};

  leftPins.forEach((id, i) => {
    pinsMap[id] = { x: -halfW - 10, y: -halfH + 20 + i * 20 };
  });
  rightPins.forEach((id, i) => {
    pinsMap[id] = { x: halfW + 10, y: -halfH + 20 + i * 20 };
  });

  return {
    bounds: { minX: -halfW - 14, minY: -halfH - 6, maxX: halfW + 14, maxY: halfH + 6 },
    bodyBounds: { minX: -halfW, minY: -halfH, maxX: halfW, maxY: halfH },
    pins: pinsMap,
    valueLabel,
    element: (
      <g>
        <rect
          x={-halfW}
          y={-halfH}
          width={halfW * 2}
          height={halfH * 2}
          fill="#ffffff"
          stroke={SYM_RED}
          strokeWidth={1.6}
        />
        <text
          x={0}
          y={-halfH + 12}
          textAnchor="middle"
          fontSize={7.5}
          fontWeight={700}
          fill={SYM_RED}
          fontFamily="Inter, sans-serif"
        >
          {title}
        </text>
        {leftPins.map((id) => {
          const p = pinsMap[id];
          return (
            <g key={id}>
              <line x1={-halfW} y1={p.y} x2={p.x} y2={p.y} stroke={SYM_RED} strokeWidth={1.4} />
              <text
                x={-halfW + 4}
                y={p.y + 2.5}
                textAnchor="start"
                fontSize={6.5}
                fill={SYM_RED}
                fontFamily="JetBrains Mono, monospace"
              >
                {id.toUpperCase()}
              </text>
            </g>
          );
        })}
        {rightPins.map((id) => {
          const p = pinsMap[id];
          return (
            <g key={id}>
              <line x1={halfW} y1={p.y} x2={p.x} y2={p.y} stroke={SYM_RED} strokeWidth={1.4} />
              <text
                x={halfW - 4}
                y={p.y + 2.5}
                textAnchor="end"
                fontSize={6.5}
                fill={SYM_RED}
                fontFamily="JetBrains Mono, monospace"
              >
                {id.toUpperCase()}
              </text>
            </g>
          );
        })}
      </g>
    ),
  };
}

function renderAtmegaBoardSchematic(
  device: DeviceDefinition,
  part: PlacedPart
): RenderedSchematicSymbol {
  const devicePins = getDevicePins(device, part);
  const leftCount = Math.ceil(devicePins.length / 2);
  const leftPins = devicePins.slice(0, leftCount);
  const rightPins = devicePins.slice(leftCount);
  const rows = Math.max(leftPins.length, rightPins.length);
  const halfW = 52;
  const halfH = rows * 10 + 12;
  const pins: Record<string, Point> = {};
  leftPins.forEach((pin, i) => { pins[pin.id] = { x: -halfW - 10, y: -halfH + 12 + i * 20 }; });
  rightPins.forEach((pin, i) => { pins[pin.id] = { x: halfW + 10, y: -halfH + 12 + i * 20 }; });
  const title = device.id === 'arduino-nano'
    ? 'ARDUINO NANO'
    : device.id.endsWith('3v3') ? 'PRO MINI 3.3V' : 'PRO MINI 5V';

  return {
    bounds: { minX: -halfW - 14, minY: -halfH - 8, maxX: halfW + 14, maxY: halfH + 8 },
    bodyBounds: { minX: -halfW, minY: -halfH, maxX: halfW, maxY: halfH },
    pins,
    valueLabel: 'ATmega328P',
    element: (
      <g>
        <rect x={-halfW} y={-halfH} width={halfW * 2} height={halfH * 2}
          fill="#ffffff" stroke={SYM_RED} strokeWidth={1.6} />
        <text x={0} y={-halfH + 10} textAnchor="middle" fontSize={7.5} fontWeight={700}
          fill={SYM_RED} fontFamily="Inter, sans-serif">{title}</text>
        <text x={0} y={-halfH + 19} textAnchor="middle" fontSize={5.5}
          fill={LABEL_MUTED} fontFamily="JetBrains Mono, monospace">ATmega328P · {device.id.endsWith('3v3') ? '3.3V / 8MHz' : '5V / 16MHz'}</text>
        {leftPins.map((pin) => {
          const point = pins[pin.id];
          return <g key={pin.id}>
            <line x1={-halfW} y1={point.y} x2={point.x} y2={point.y} stroke={SYM_RED} strokeWidth={1.2} />
            <text x={-halfW + 3} y={point.y + 2} textAnchor="start" fontSize={5.1}
              fill={SYM_RED} fontFamily="JetBrains Mono, monospace">{pin.id.toUpperCase()}</text>
          </g>;
        })}
        {rightPins.map((pin) => {
          const point = pins[pin.id];
          return <g key={pin.id}>
            <line x1={halfW} y1={point.y} x2={point.x} y2={point.y} stroke={SYM_RED} strokeWidth={1.2} />
            <text x={halfW - 3} y={point.y + 2} textAnchor="end" fontSize={5.1}
              fill={SYM_RED} fontFamily="JetBrains Mono, monospace">{pin.id.toUpperCase()}</text>
          </g>;
        })}
      </g>
    ),
  };
}

const SYM_RED = '#dc4a4a';
const LABEL_MUTED = '#475569';

type SchematicGateKind =
  | 'and'
  | 'or'
  | 'not'
  | 'nand'
  | 'nor'
  | 'xor'
  | 'xnor'
  | 'buffer';

const SCHEMATIC_GATE_META: Record<
  SchematicGateKind,
  { label: string; singleInput?: boolean; inverted?: boolean }
> = {
  and: { label: 'AND' },
  or: { label: 'OR' },
  not: { label: 'NOT', singleInput: true, inverted: true },
  nand: { label: 'NAND', inverted: true },
  nor: { label: 'NOR', inverted: true },
  xor: { label: 'XOR' },
  xnor: { label: 'XNOR', inverted: true },
  buffer: { label: 'BUF', singleInput: true },
};

function renderSchematicLogicGate(
  kind: SchematicGateKind
): RenderedSchematicSymbol {
  const meta = SCHEMATIC_GATE_META[kind];
  const pins: Record<string, Point> = meta.singleInput
    ? { in: { x: -30, y: 0 }, y: { x: 30, y: 0 } }
    : { a: { x: -30, y: -10 }, b: { x: -30, y: 10 }, y: { x: 30, y: 0 } };

  const isXor = kind === 'xor' || kind === 'xnor';
  const isOr = kind === 'or' || kind === 'nor' || isXor;
  const isAnd = kind === 'and' || kind === 'nand';
  const isTri = kind === 'not' || kind === 'buffer';

  const inputEndX = isXor ? -17.5 : isOr ? -11.5 : -14;
  const bodyEndX = isAnd ? 14 : isOr ? 14 : 11;
  const bubbleCx = bodyEndX + 3;
  const outStartX = meta.inverted ? bubbleCx + 3 : bodyEndX;

  return {
    bounds: { minX: -32, minY: -18, maxX: 32, maxY: 18 },
    bodyBounds: { minX: -18, minY: -16, maxX: 20, maxY: 16 },
    pins,
    valueLabel: meta.label,
    element: (
      <g>
        {meta.singleInput ? (
          <line x1={-30} y1={0} x2={-14} y2={0} stroke={SYM_RED} strokeWidth={1.5} />
        ) : (
          <>
            <line x1={-30} y1={-10} x2={inputEndX} y2={-10} stroke={SYM_RED} strokeWidth={1.5} />
            <line x1={-30} y1={10} x2={inputEndX} y2={10} stroke={SYM_RED} strokeWidth={1.5} />
          </>
        )}
        <line x1={outStartX} y1={0} x2={30} y2={0} stroke={SYM_RED} strokeWidth={1.5} />

        {isAnd && (
          <path
            d="M -14 -14 L 0 -14 A 14 14 0 0 1 0 14 L -14 14 Z"
            fill="#ffffff"
            stroke={SYM_RED}
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
        )}

        {isOr && (
          <>
            {isXor && (
              <path
                d="M -19 -14 Q -13 0 -19 14"
                fill="none"
                stroke={SYM_RED}
                strokeWidth={1.6}
                strokeLinecap="round"
              />
            )}
            <path
              d="M -14 -14 Q -7 0 -14 14 Q 3 14 14 0 Q 3 -14 -14 -14 Z"
              fill="#ffffff"
              stroke={SYM_RED}
              strokeWidth={1.6}
              strokeLinejoin="round"
            />
          </>
        )}

        {isTri && (
          <polygon
            points="-14,-13 -14,13 11,0"
            fill="#ffffff"
            stroke={SYM_RED}
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
        )}

        {meta.inverted && (
          <circle
            cx={bubbleCx}
            cy={0}
            r={3}
            fill="#ffffff"
            stroke={SYM_RED}
            strokeWidth={1.5}
          />
        )}
      </g>
    ),
  };
}

/**
 * Render an authentic IEEE/IEC engineering schematic symbol for any registered device,
 * using standard schematic pin layouts (on 10px grid steps) rather than breadboard offsets.
 */
export function getSchematicSymbol(
  device: DeviceDefinition,
  part: PlacedPart,
  simOutput?: ComponentSimOutput,
  isRunning?: boolean,
  connectedPinIds?: Set<string>
): RenderedSchematicSymbol {
  const key = normalizeArtPath(device.art);

  switch (key) {
    case 'art/power-supply.svg': {
      const setV = getDeviceProp(device, part, 'voltage', 5);
      const dispV =
        isRunning && simOutput?.supplyVoltage !== undefined
          ? simOutput.supplyVoltage
          : setV;
      return {
        bounds: { minX: -32, minY: -18, maxX: 32, maxY: 18 },
        bodyBounds: { minX: -14, minY: -16, maxX: 14, maxY: 16 },
        pins: { pos: { x: -30, y: 0 }, neg: { x: 30, y: 0 } },
        valueLabel: `${Number(dispV.toFixed(2))} V`,
        element: (
          <g>
            {/* Left axial lead to positive long plate */}
            <line x1={-30} y1={0} x2={-9} y2={0} stroke={SYM_RED} strokeWidth={1.5} />
            {/* Right axial lead to negative short plate */}
            <line x1={9} y1={0} x2={30} y2={0} stroke={SYM_RED} strokeWidth={1.5} />
            {/* Multi-cell DC battery / bench source plates (long thin +, short thick -) */}
            <line x1={-9} y1={-13} x2={-9} y2={13} stroke={SYM_RED} strokeWidth={1.4} />
            <line x1={-3} y1={-7} x2={-3} y2={7} stroke={SYM_RED} strokeWidth={2.4} />
            <line x1={3} y1={-13} x2={3} y2={13} stroke={SYM_RED} strokeWidth={1.4} />
            <line x1={9} y1={-7} x2={9} y2={7} stroke={SYM_RED} strokeWidth={2.4} />
            <text
              x={-16}
              y={-5}
              textAnchor="middle"
              fontSize={7.5}
              fontWeight={700}
              fill={SYM_RED}
              fontFamily="Inter, sans-serif"
            >
              +
            </text>
          </g>
        ),
      };
    }

    case 'art/battery-9v.svg': {
      const setV = getDeviceProp(device, part, 'voltage', 9);
      return {
        bounds: { minX: -32, minY: -18, maxX: 32, maxY: 18 },
        bodyBounds: { minX: -14, minY: -16, maxX: 14, maxY: 16 },
        pins: { pos: { x: -30, y: 0 }, neg: { x: 30, y: 0 } },
        valueLabel: `${Number(setV.toFixed(1))} V`,
        element: (
          <g>
            <line x1={-30} y1={0} x2={-11} y2={0} stroke={SYM_RED} strokeWidth={1.5} />
            <line x1={11} y1={0} x2={30} y2={0} stroke={SYM_RED} strokeWidth={1.5} />
            <line x1={-11} y1={-13} x2={-11} y2={13} stroke={SYM_RED} strokeWidth={1.4} />
            <line x1={-5.5} y1={-7} x2={-5.5} y2={7} stroke={SYM_RED} strokeWidth={2.4} />
            <line x1={0} y1={-13} x2={0} y2={13} stroke={SYM_RED} strokeWidth={1.4} />
            <line x1={5.5} y1={-7} x2={5.5} y2={7} stroke={SYM_RED} strokeWidth={2.4} />
            <line x1={11} y1={-13} x2={11} y2={13} stroke={SYM_RED} strokeWidth={1.4} />
            <text x={-18} y={-5} textAnchor="middle" fontSize={7.5} fontWeight={700} fill={SYM_RED} fontFamily="Inter, sans-serif">
              +
            </text>
          </g>
        ),
      };
    }

    case 'art/battery-pack.svg': {
      const count = Math.max(1, Math.min(4, Number(part.properties.count ?? 1) || 1));
      const hasSwitch = String(part.properties.builtInSwitch ?? 'no') === 'yes';
      const switchOn = hasSwitch ? getDeviceProp(device, part, 'switchOn', true) : true;
      const totalV = count * 1.5;
      return {
        bounds: { minX: -32, minY: -18, maxX: 32, maxY: 18 },
        bodyBounds: { minX: -14, minY: -16, maxX: 14, maxY: 16 },
        pins: { pos: { x: -30, y: 0 }, neg: { x: 30, y: 0 } },
        valueLabel: hasSwitch && !switchOn ? `${totalV.toFixed(1)} V (OFF)` : `${totalV.toFixed(1)} V`,
        element: (
          <g>
            <line x1={-30} y1={0} x2={-9} y2={0} stroke={SYM_RED} strokeWidth={1.5} />
            <line x1={9} y1={0} x2={30} y2={0} stroke={SYM_RED} strokeWidth={1.5} />
            <line x1={-9} y1={-13} x2={-9} y2={13} stroke={SYM_RED} strokeWidth={1.4} />
            <line x1={-3} y1={-7} x2={-3} y2={7} stroke={SYM_RED} strokeWidth={2.4} />
            {count > 1 && (
              <>
                <line x1={3} y1={-13} x2={3} y2={13} stroke={SYM_RED} strokeWidth={1.4} />
                <line x1={9} y1={-7} x2={9} y2={7} stroke={SYM_RED} strokeWidth={2.4} />
              </>
            )}
            <text x={-16} y={-5} textAnchor="middle" fontSize={7.5} fontWeight={700} fill={SYM_RED} fontFamily="Inter, sans-serif">
              +
            </text>
          </g>
        ),
      };
    }

    case 'art/dc-motor.svg': {
      return {
        bounds: { minX: -34, minY: -20, maxX: 34, maxY: 20 },
        bodyBounds: { minX: -22, minY: -18, maxX: 22, maxY: 18 },
        pins: { pos: { x: -30, y: 0 }, neg: { x: 30, y: 0 } },
        element: (
          <g>
            {/* Left & Right axial leads */}
            <line x1={-30} y1={0} x2={-20} y2={0} stroke={SYM_RED} strokeWidth={1.5} />
            <line x1={20} y1={0} x2={30} y2={0} stroke={SYM_RED} strokeWidth={1.5} />
            {/* Side brush blocks */}
            <rect
              x={-20}
              y={-5.5}
              width={5}
              height={11}
              fill="#ffffff"
              stroke={SYM_RED}
              strokeWidth={1.3}
            />
            <rect
              x={15}
              y={-5.5}
              width={5}
              height={11}
              fill="#ffffff"
              stroke={SYM_RED}
              strokeWidth={1.3}
            />
            {/* Motor circle + M glyph */}
            <circle cx={0} cy={0} r={15.5} fill="#ffffff" stroke={SYM_RED} strokeWidth={1.6} />
            <text
              x={0}
              y={5}
              textAnchor="middle"
              fontSize={14}
              fontWeight={600}
              fill={SYM_RED}
              fontFamily="Inter, sans-serif"
            >
              M
            </text>
            <text
              x={-24}
              y={-4.5}
              textAnchor="middle"
              fontSize={6.5}
              fontWeight={700}
              fill={SYM_RED}
              fontFamily="Inter, sans-serif"
            >
              +
            </text>
            <text
              x={24}
              y={-4.5}
              textAnchor="middle"
              fontSize={7.5}
              fontWeight={700}
              fill={SYM_RED}
              fontFamily="Inter, sans-serif"
            >
              -
            </text>
          </g>
        ),
      };
    }

    case 'art/resistor.svg': {
      const ohms = getDeviceProp(device, part, 'resistance', 1000);
      return {
        bounds: { minX: -10, minY: -32, maxX: 10, maxY: 32 },
        bodyBounds: { minX: -8, minY: -18, maxX: 8, maxY: 18 },
        pins: { '1': { x: 0, y: 30 }, '2': { x: 0, y: -30 } },
        valueLabel: formatValueWithUnit(ohms, 'Ω'),
        element: (
          <polyline
            points="0,-30 0,-16 -5.5,-13 5.5,-8 -5.5,-3 5.5,2 -5.5,7 5.5,12 0,15 0,30"
            fill="none"
            stroke={SYM_RED}
            strokeWidth={1.6}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ),
      };
    }

    case 'art/capacitor.svg': {
      const uF = getDeviceProp(device, part, 'capacitance', 100e-6);
      return {
        bounds: { minX: -14, minY: -32, maxX: 14, maxY: 32 },
        bodyBounds: { minX: -12, minY: -8, maxX: 12, maxY: 8 },
        pins: { pos: { x: 0, y: -30 }, neg: { x: 0, y: 30 } },
        valueLabel: formatValueWithUnit(uF, 'F'),
        element: (
          <g>
            <line x1={0} y1={-30} x2={0} y2={-3.5} stroke={SYM_RED} strokeWidth={1.5} />
            <line x1={0} y1={4.5} x2={0} y2={30} stroke={SYM_RED} strokeWidth={1.5} />
            {/* Straight anode plate */}
            <line x1={-11} y1={-3.5} x2={11} y2={-3.5} stroke={SYM_RED} strokeWidth={1.7} />
            {/* Curved polarized cathode plate */}
            <path
              d="M -11 6.5 Q 0 1 11 6.5"
              fill="none"
              stroke={SYM_RED}
              strokeWidth={1.7}
              strokeLinecap="round"
            />
            <text
              x={-8}
              y={-8}
              textAnchor="middle"
              fontSize={7.5}
              fontWeight={700}
              fill={SYM_RED}
              fontFamily="Inter, sans-serif"
            >
              +
            </text>
          </g>
        ),
      };
    }

    case 'art/diode.svg': {
      return {
        bounds: { minX: -32, minY: -14, maxX: 32, maxY: 14 },
        bodyBounds: { minX: -12, minY: -12, maxX: 12, maxY: 12 },
        pins: { anode: { x: -30, y: 0 }, cathode: { x: 30, y: 0 } },
        element: (
          <g>
            <line x1={-30} y1={0} x2={-9} y2={0} stroke={SYM_RED} strokeWidth={1.5} />
            <line x1={9} y1={0} x2={30} y2={0} stroke={SYM_RED} strokeWidth={1.5} />
            <polygon
              points="-9,-9 -9,9 9,0"
              fill="#ffffff"
              stroke={SYM_RED}
              strokeWidth={1.6}
              strokeLinejoin="round"
            />
            <line x1={9} y1={-9} x2={9} y2={9} stroke={SYM_RED} strokeWidth={1.8} />
          </g>
        ),
      };
    }

    case 'art/led.svg': {
      const colorName = getDeviceProp(device, part, 'color', 'Red');
      return {
        bounds: { minX: -32, minY: -22, maxX: 32, maxY: 14 },
        bodyBounds: { minX: -12, minY: -16, maxX: 14, maxY: 12 },
        pins: { anode: { x: -30, y: 0 }, cathode: { x: 30, y: 0 } },
        valueLabel: colorName,
        element: (
          <g>
            <line x1={-30} y1={0} x2={-9} y2={0} stroke={SYM_RED} strokeWidth={1.5} />
            <line x1={9} y1={0} x2={30} y2={0} stroke={SYM_RED} strokeWidth={1.5} />
            <polygon
              points="-9,-9 -9,9 9,0"
              fill="#ffffff"
              stroke={SYM_RED}
              strokeWidth={1.6}
              strokeLinejoin="round"
            />
            <line x1={9} y1={-9} x2={9} y2={9} stroke={SYM_RED} strokeWidth={1.8} />
            {/* Photon emission arrows */}
            <path
              d="M 1,-11 L 7,-17 M 4,-17 L 7,-17 L 7,-14"
              fill="none"
              stroke={SYM_RED}
              strokeWidth={1.2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <path
              d="M 7,-9 L 13,-15 M 10,-15 L 13,-15 L 13,-12"
              fill="none"
              stroke={SYM_RED}
              strokeWidth={1.2}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        ),
      };
    }

    case 'art/led-rgb.svg': {
      return {
        bounds: { minX: -32, minY: -28, maxX: 32, maxY: 28 },
        bodyBounds: { minX: -18, minY: -26, maxX: 20, maxY: 26 },
        pins: {
          r: { x: -30, y: -20 },
          b: { x: -30, y: 0 },
          g: { x: -30, y: 20 },
          k: { x: 30, y: 0 },
        },
        valueLabel: 'RGB',
        element: (
          <g>
            {([-20, 0, 20] as const).map((y, idx) => (
              <g key={idx}>
                <line x1={-30} y1={y} x2={-8} y2={y} stroke={SYM_RED} strokeWidth={1.4} />
                <polygon
                  points={`-8,${y - 5.5} -8,${y + 5.5} 4,${y}`}
                  fill="#ffffff"
                  stroke={SYM_RED}
                  strokeWidth={1.4}
                  strokeLinejoin="round"
                />
                <line x1={4} y1={y - 5.5} x2={4} y2={y + 5.5} stroke={SYM_RED} strokeWidth={1.5} />
                <line x1={4} y1={y} x2={16} y2={y} stroke={SYM_RED} strokeWidth={1.4} />
              </g>
            ))}
            {/* Common cathode bus */}
            <line x1={16} y1={-20} x2={16} y2={20} stroke={SYM_RED} strokeWidth={1.5} />
            <line x1={16} y1={0} x2={30} y2={0} stroke={SYM_RED} strokeWidth={1.5} />
            <text x={-22} y={-23} fontSize={6.5} fill={LABEL_MUTED} fontFamily="JetBrains Mono, monospace">R</text>
            <text x={-22} y={-3} fontSize={6.5} fill={LABEL_MUTED} fontFamily="JetBrains Mono, monospace">B</text>
            <text x={-22} y={17} fontSize={6.5} fill={LABEL_MUTED} fontFamily="JetBrains Mono, monospace">G</text>
          </g>
        ),
      };
    }

    case 'art/potentiometer.svg': {
      const rTotal = getDeviceProp(device, part, 'resistance', 10000);
      return {
        bounds: { minX: -12, minY: -32, maxX: 32, maxY: 32 },
        bodyBounds: { minX: -8, minY: -18, maxX: 16, maxY: 18 },
        pins: { t1: { x: 0, y: -30 }, t3: { x: 0, y: 30 }, wiper: { x: 30, y: 0 } },
        valueLabel: formatValueWithUnit(rTotal, 'Ω'),
        element: (
          <g>
            <polyline
              points="0,-30 0,-16 -5.5,-13 5.5,-8 -5.5,-3 5.5,2 -5.5,7 5.5,12 0,15 0,30"
              fill="none"
              stroke={SYM_RED}
              strokeWidth={1.6}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
            {/* Wiper arrow */}
            <line x1={30} y1={0} x2={8} y2={0} stroke={SYM_RED} strokeWidth={1.5} />
            <polygon points="6,0 12,-3.5 12,3.5" fill={SYM_RED} />
          </g>
        ),
      };
    }

    case 'art/switch.svg': {
      const closed = getDeviceProp(device, part, 'closed', false);
      return {
        bounds: { minX: -32, minY: -16, maxX: 32, maxY: 10 },
        bodyBounds: { minX: -16, minY: -14, maxX: 16, maxY: 8 },
        pins: { '1': { x: -30, y: 0 }, '2': { x: 30, y: 0 } },
        element: (
          <g>
            <line x1={-30} y1={0} x2={-13} y2={0} stroke={SYM_RED} strokeWidth={1.5} />
            <line x1={13} y1={0} x2={30} y2={0} stroke={SYM_RED} strokeWidth={1.5} />
            <line
              x1={-11}
              y1={0}
              x2={closed ? 11 : 9}
              y2={closed ? 0 : -11}
              stroke={SYM_RED}
              strokeWidth={1.7}
              strokeLinecap="round"
            />
            <circle cx={-12} cy={0} r={2.3} fill="#ffffff" stroke={SYM_RED} strokeWidth={1.4} />
            <circle cx={12} cy={0} r={2.3} fill="#ffffff" stroke={SYM_RED} strokeWidth={1.4} />
          </g>
        ),
      };
    }

    case 'art/push-button.svg': {
      const pressed = getDeviceProp(device, part, 'pressed', false);
      return {
        bounds: { minX: -32, minY: -18, maxX: 32, maxY: 16 },
        bodyBounds: { minX: -20, minY: -16, maxX: 20, maxY: 14 },
        pins: {
          '1a': { x: -30, y: -10 },
          '1b': { x: -30, y: 10 },
          '2a': { x: 30, y: -10 },
          '2b': { x: 30, y: 10 },
        },
        element: (
          <g>
            {/* Left pair bridged */}
            <line x1={-30} y1={-10} x2={-14} y2={-10} stroke={SYM_RED} strokeWidth={1.5} />
            <line x1={-30} y1={10} x2={-14} y2={10} stroke={SYM_RED} strokeWidth={1.5} />
            <line x1={-14} y1={-10} x2={-14} y2={10} stroke={SYM_RED} strokeWidth={1.5} />
            <line x1={-14} y1={0} x2={-10} y2={0} stroke={SYM_RED} strokeWidth={1.5} />
            {/* Right pair bridged */}
            <line x1={30} y1={-10} x2={14} y2={-10} stroke={SYM_RED} strokeWidth={1.5} />
            <line x1={30} y1={10} x2={14} y2={10} stroke={SYM_RED} strokeWidth={1.5} />
            <line x1={14} y1={-10} x2={14} y2={10} stroke={SYM_RED} strokeWidth={1.5} />
            <line x1={10} y1={0} x2={14} y2={0} stroke={SYM_RED} strokeWidth={1.5} />
            {/* NO contact bridge + plunger */}
            <line
              x1={-10}
              y1={pressed ? 0 : -7}
              x2={10}
              y2={pressed ? 0 : -7}
              stroke={SYM_RED}
              strokeWidth={1.7}
              strokeLinecap="round"
            />
            <line
              x1={0}
              y1={pressed ? 0 : -7}
              x2={0}
              y2={pressed ? -7 : -14}
              stroke={SYM_RED}
              strokeWidth={1.4}
            />
            <circle cx={-10} cy={0} r={2} fill="#ffffff" stroke={SYM_RED} strokeWidth={1.3} />
            <circle cx={10} cy={0} r={2} fill="#ffffff" stroke={SYM_RED} strokeWidth={1.3} />
          </g>
        ),
      };
    }

    case 'art/npn-transistor.svg': {
      return {
        bounds: { minX: -32, minY: -32, maxX: 24, maxY: 32 },
        bodyBounds: { minX: -18, minY: -18, maxX: 16, maxY: 18 },
        pins: { b: { x: -30, y: 0 }, c: { x: 20, y: -30 }, e: { x: 20, y: 30 } },
        valueLabel: 'NPN',
        element: (
          <g>
            <circle cx={-1} cy={0} r={16} fill="#ffffff" stroke={SYM_RED} strokeWidth={1.4} />
            {/* Base */}
            <line x1={-30} y1={0} x2={-7} y2={0} stroke={SYM_RED} strokeWidth={1.5} />
            <line x1={-7} y1={-10} x2={-7} y2={10} stroke={SYM_RED} strokeWidth={2.2} />
            {/* Collector */}
            <polyline
              points="-7,-5 8,-14 20,-14 20,-30"
              fill="none"
              stroke={SYM_RED}
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
            {/* Emitter with outward arrow */}
            <polyline
              points="-7,5 8,14 20,14 20,30"
              fill="none"
              stroke={SYM_RED}
              strokeWidth={1.5}
              strokeLinejoin="round"
            />
            <polygon points="8,14 1,13 4,8" fill={SYM_RED} />
          </g>
        ),
      };
    }

    case 'art/multimeter.svg': {
      const mode = getDeviceProp(device, part, 'mode', 'V');
      return {
        bounds: { minX: -34, minY: -20, maxX: 34, maxY: 20 },
        bodyBounds: { minX: -20, minY: -18, maxX: 20, maxY: 18 },
        pins: { pos: { x: -30, y: 0 }, com: { x: 30, y: 0 } },
        element: (
          <g>
            <line x1={-30} y1={0} x2={-16} y2={0} stroke={SYM_RED} strokeWidth={1.5} />
            <line x1={16} y1={0} x2={30} y2={0} stroke={SYM_RED} strokeWidth={1.5} />
            <circle cx={0} cy={0} r={16} fill="#ffffff" stroke={SYM_RED} strokeWidth={1.6} />
            <text
              x={0}
              y={5}
              textAnchor="middle"
              fontSize={13.5}
              fontWeight={600}
              fill={SYM_RED}
              fontFamily="Inter, sans-serif"
            >
              {mode}
            </text>
            <text
              x={-23}
              y={-4.5}
              textAnchor="middle"
              fontSize={6.5}
              fontWeight={700}
              fill={SYM_RED}
              fontFamily="Inter, sans-serif"
            >
              +
            </text>
            <text
              x={23}
              y={-4.5}
              textAnchor="middle"
              fontSize={7.5}
              fontWeight={700}
              fill={SYM_RED}
              fontFamily="Inter, sans-serif"
            >
              -
            </text>
          </g>
        ),
      };
    }

    case 'art/gate-and.svg':
      return renderSchematicLogicGate('and');
    case 'art/gate-or.svg':
      return renderSchematicLogicGate('or');
    case 'art/gate-not.svg':
      return renderSchematicLogicGate('not');
    case 'art/gate-nand.svg':
      return renderSchematicLogicGate('nand');
    case 'art/gate-nor.svg':
      return renderSchematicLogicGate('nor');
    case 'art/gate-xor.svg':
      return renderSchematicLogicGate('xor');
    case 'art/gate-xnor.svg':
      return renderSchematicLogicGate('xnor');
    case 'art/gate-buffer.svg':
      return renderSchematicLogicGate('buffer');

    case 'art/arduino-uno.svg': {
      const leftPins = [
        'vin',
        '5v',
        '3v3',
        'ioref',
        'reset',
        'aref',
        'gnd1',
        'gnd2',
        'gnd3',
        'a0',
        'a1',
        'a2',
        'a3',
        'a4',
        'a5',
      ];
      const rightPins = [
        'd0',
        'd1',
        'd2',
        'd3',
        'd4',
        'd5',
        'd6',
        'd7',
        'd8',
        'd9',
        'd10',
        'd11',
        'd12',
        'd13',
      ];
      return renderTwoColumnBoard(leftPins, rightPins, 'UNO R3', 'ATmega328P');
    }

    case 'art/arduino-nano.svg':
    case 'art/arduino-pro-mini.svg':
      return renderAtmegaBoardSchematic(device, part);

    case 'art/rpi-pico.svg': {
      const leftPins = [
        'gp0', 'gp1', 'gnd1', 'gp2', 'gp3', 'gp4', 'gp5', 'gnd2', 'gp6', 'gp7',
        'gp8', 'gp9', 'gnd3', 'gp10', 'gp11', 'gp12', 'gp13', 'gnd4', 'gp14', 'gp15',
      ];
      const rightPins = [
        'vbus', 'vsys', 'gnd7', '3v3_en', '3v3', 'adc_vref', 'gp28', 'agnd', 'gp27', 'gp26',
        'run', 'gp22', 'gnd6', 'gp21', 'gp20', 'gp19', 'gp18', 'gnd5', 'gp17', 'gp16',
      ];
      return renderTwoColumnBoard(leftPins, rightPins, 'RPI PICO', 'RP2040');
    }

    case 'art/keypad-4x4.svg': {
      const keys = [
        ['1', '2', '3', 'A'],
        ['4', '5', '6', 'B'],
        ['7', '8', '9', 'C'],
        ['*', '0', '#', 'D'],
      ];
      const rawPressed = String(getDeviceProp(device, part, 'pressedKey', 'none'));
      const pressedKey = rawPressed === 'none' ? '' : rawPressed;
      const rowYs = [-30, -10, 10, 30];
      const colXs = [-30, -10, 10, 30];
      const pinsMap: Record<string, Point> = {};
      rowYs.forEach((y, i) => {
        pinsMap[`r${i + 1}`] = { x: -50, y };
      });
      colXs.forEach((x, i) => {
        pinsMap[`c${i + 1}`] = { x, y: 50 };
      });

      return {
        bounds: { minX: -54, minY: -44, maxX: 44, maxY: 54 },
        bodyBounds: { minX: -40, minY: -40, maxX: 40, maxY: 40 },
        pins: pinsMap,
        valueLabel: pressedKey ? `Key: ${pressedKey}` : '4x4',
        element: (
          <g>
            <rect
              x={-40}
              y={-40}
              width={80}
              height={80}
              fill="#ffffff"
              stroke={SYM_RED}
              strokeWidth={1.4}
              strokeDasharray="3 2"
            />
            {rowYs.map((y, rIdx) => (
              <g key={`kp-r-${rIdx}`}>
                <line x1={-50} y1={y} x2={34} y2={y} stroke={SYM_RED} strokeWidth={1.2} />
                <text
                  x={-42}
                  y={y - 3}
                  textAnchor="end"
                  fontSize={5.5}
                  fill={SYM_RED}
                  fontFamily="JetBrains Mono, monospace"
                >
                  R{rIdx + 1}
                </text>
              </g>
            ))}
            {colXs.map((x, cIdx) => (
              <g key={`kp-c-${cIdx}`}>
                <line x1={x} y1={-34} x2={x} y2={50} stroke={SYM_RED} strokeWidth={1.2} />
                <text
                  x={x + 3}
                  y={47}
                  textAnchor="start"
                  fontSize={5.5}
                  fill={SYM_RED}
                  fontFamily="JetBrains Mono, monospace"
                >
                  C{cIdx + 1}
                </text>
              </g>
            ))}
            {keys.map((rowKeys, rIdx) =>
              rowKeys.map((k, cIdx) => {
                const isPressed = pressedKey === k;
                const cx = colXs[cIdx];
                const cy = rowYs[rIdx];
                return (
                  <g key={`kp-node-${k}`}>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={2.8}
                      fill={isPressed ? '#16a34a' : '#ffffff'}
                      stroke={SYM_RED}
                      strokeWidth={1}
                    />
                    <text
                      x={cx - 4}
                      y={cy - 3}
                      textAnchor="end"
                      fontSize={4.8}
                      fontWeight={700}
                      fill={SYM_RED}
                      fontFamily="Inter, sans-serif"
                    >
                      {k}
                    </text>
                  </g>
                );
              })
            )}
          </g>
        ),
      };
    }

    case 'art/led-matrix-8x8.svg': {
      const color = String(getDeviceProp(device, part, 'color', 'red')).toUpperCase();
      const ys = [-70, -50, -30, -10, 10, 30, 50, 70];
      const halfW = 40;
      const halfH = 80;
      const pinsMap: Record<string, Point> = {};
      ys.forEach((y, i) => {
        pinsMap[`r${i + 1}`] = { x: -50, y };
        pinsMap[`c${i + 1}`] = { x: 50, y };
      });
      const leds = isRunning && Array.isArray(simOutput?.matrixLeds) ? simOutput!.matrixLeds! : [];

      return {
        bounds: { minX: -54, minY: -84, maxX: 54, maxY: 84 },
        bodyBounds: { minX: -halfW, minY: -halfH, maxX: halfW, maxY: halfH },
        pins: pinsMap,
        valueLabel: `8x8 ${color}`,
        element: (
          <g>
            <rect
              x={-halfW}
              y={-halfH}
              width={halfW * 2}
              height={halfH * 2}
              fill="#ffffff"
              stroke={SYM_RED}
              strokeWidth={1.6}
            />
            {ys.map((y, i) => (
              <g key={`mat-sym-${i}`}>
                <line x1={-50} y1={y} x2={-halfW} y2={y} stroke={SYM_RED} strokeWidth={1.4} />
                <text
                  x={-halfW + 3.5}
                  y={y + 2}
                  textAnchor="start"
                  fontSize={5.8}
                  fill={SYM_RED}
                  fontFamily="JetBrains Mono, monospace"
                >
                  R{i + 1}
                </text>
                <line x1={halfW} y1={y} x2={50} y2={y} stroke={SYM_RED} strokeWidth={1.4} />
                <text
                  x={halfW - 3.5}
                  y={y + 2}
                  textAnchor="end"
                  fontSize={5.8}
                  fill={SYM_RED}
                  fontFamily="JetBrains Mono, monospace"
                >
                  C{i + 1}
                </text>
              </g>
            ))}
            {/* Inner 8x8 diode grid indicator */}
            {Array.from({ length: 8 }, (_, r) =>
              Array.from({ length: 8 }, (__, c) => {
                const gx = -17.5 + c * 5;
                const gy = -17.5 + r * 5;
                const lit = (leds[r * 8 + c] ?? 0) > 0.05;
                return (
                  <circle
                    key={`sg-${r}-${c}`}
                    cx={gx}
                    cy={gy}
                    r={1.4}
                    fill={lit ? '#ef4444' : 'none'}
                    stroke={SYM_RED}
                    strokeWidth={0.6}
                  />
                );
              })
            )}
          </g>
        ),
      };
    }

    case 'art/breadboard.svg':
    case 'art/breadboard-supply.svg': {
      const hasSupply = key === 'art/breadboard-supply.svg';
      const size = parseBreadboardSize(part.properties?.size);
      const spec = BREADBOARD_SIZES[size];
      const allPins = getDevicePins(device, part);
      const usedPins =
        connectedPinIds && connectedPinIds.size > 0
          ? allPins.filter((p) => connectedPinIds.has(p.id))
          : [];
      const halfLeft = Math.ceil(usedPins.length / 2);
      const rows = Math.max(2, halfLeft);
      const boxH = Math.max(40, rows * 20);
      const halfH = Math.round(boxH / 20) * 10;
      const halfW = 40;
      const pinsMap: Record<string, Point> = {};

      usedPins.forEach((pin, i) => {
        const isLeft = i < halfLeft;
        const rowIdx = isLeft ? i : i - halfLeft;
        const y = -halfH + 20 + rowIdx * 20;
        pinsMap[pin.id] = {
          x: isLeft ? -halfW - 10 : halfW + 10,
          y: Math.round(y / 10) * 10,
        };
      });

      let valueLabel = spec.shortLabel;
      if (hasSupply) {
        const { powerOn, topV, botV, hasBottomRail } =
          readBreadboardSupplySettings(part);
        if (!powerOn) {
          valueLabel = `${spec.shortLabel} (OFF)`;
        } else if (hasBottomRail) {
          valueLabel = `${spec.shortLabel} · ${topV}V/${botV}V`;
        } else {
          valueLabel = `${spec.shortLabel} · ${topV}V`;
        }
      }

      return {
        bounds: {
          minX: -halfW - 14,
          minY: -halfH - 4,
          maxX: halfW + 14,
          maxY: halfH + 4,
        },
        bodyBounds: { minX: -halfW, minY: -halfH, maxX: halfW, maxY: halfH },
        pins: pinsMap,
        valueLabel,
        element: (
          <g>
            <rect
              x={-halfW}
              y={-halfH}
              width={halfW * 2}
              height={halfH * 2}
              fill="#ffffff"
              stroke={SYM_RED}
              strokeWidth={1.6}
            />
            <text
              x={0}
              y={usedPins.length === 0 ? 3 : -halfH + 11}
              textAnchor="middle"
              fontSize={7}
              fontWeight={700}
              fill={SYM_RED}
              fontFamily="Inter, sans-serif"
            >
              {hasSupply ? 'BB + PWR' : 'BREADBOARD'}
            </text>
            {usedPins.map((pin, i) => {
              const isLeft = i < halfLeft;
              const p = pinsMap[pin.id];
              const edgeX = isLeft ? -halfW : halfW;
              return (
                <g key={pin.id}>
                  <line
                    x1={edgeX}
                    y1={p.y}
                    x2={p.x}
                    y2={p.y}
                    stroke={SYM_RED}
                    strokeWidth={1.4}
                  />
                  <text
                    x={isLeft ? -halfW + 4 : halfW - 4}
                    y={p.y + 2.5}
                    textAnchor={isLeft ? 'start' : 'end'}
                    fontSize={6}
                    fill={SYM_RED}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {pin.id.toUpperCase()}
                  </text>
                </g>
              );
            })}
          </g>
        ),
      };
    }

    default: {
      // Standard IC / custom block schematic symbol with evenly spaced 10px-grid pin stubs
      const partPins = getDevicePins(device, part);
      const halfLeft = Math.ceil(partPins.length / 2);
      const rows = Math.max(1, halfLeft);
      const boxH = Math.max(36, rows * 20);
      const halfH = boxH / 2;
      const boxW = 56;
      const halfW = boxW / 2;
      const pinsMap: Record<string, Point> = {};

      return {
        bounds: {
          minX: -halfW - 14,
          minY: -halfH - 4,
          maxX: halfW + 14,
          maxY: halfH + 4,
        },
        bodyBounds: { minX: -halfW, minY: -halfH, maxX: halfW, maxY: halfH },
        pins: (() => {
          partPins.forEach((pin, i) => {
            const isLeft = i < halfLeft;
            const rowIdx = isLeft ? i : i - halfLeft;
            const countSide = isLeft ? halfLeft : Math.max(1, partPins.length - halfLeft);
            const y = Math.round(((rowIdx - (countSide - 1) / 2) * 20) / 10) * 10;
            pinsMap[pin.id] = { x: isLeft ? -halfW - 12 : halfW + 12, y };
          });
          // Snap outer pins to multiples of 10
          for (const k of Object.keys(pinsMap)) {
            pinsMap[k] = {
              x: Math.round(pinsMap[k].x / 10) * 10,
              y: Math.round(pinsMap[k].y / 10) * 10,
            };
          }
          return pinsMap;
        })(),
        element: (
          <g>
            <rect
              x={-halfW}
              y={-halfH}
              width={boxW}
              height={boxH}
              fill="#ffffff"
              stroke={SYM_RED}
              strokeWidth={1.5}
            />
            {partPins.map((pin, i) => {
              const isLeft = i < halfLeft;
              const p = pinsMap[pin.id];
              const edgeX = isLeft ? -halfW : halfW;
              return (
                <g key={pin.id}>
                  <line x1={edgeX} y1={p.y} x2={p.x} y2={p.y} stroke={SYM_RED} strokeWidth={1.4} />
                  <text
                    x={isLeft ? -halfW + 4 : halfW - 4}
                    y={p.y + 2.5}
                    textAnchor={isLeft ? 'start' : 'end'}
                    fontSize={6}
                    fill={SYM_RED}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {pin.id.slice(0, 6)}
                  </text>
                </g>
              );
            })}
          </g>
        ),
      };
    }
  }
}
