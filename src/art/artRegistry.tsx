"use client";

import React, { useEffect, useRef, useState } from 'react';
import { getDeviceProp, normalizeArtPath } from '../registry/deviceLoader';
export type { ArtBounds, DeviceArtContext, RenderedDeviceArt } from './deviceArt';
import { renderSensorArt } from './sensorArt';
import type { DeviceDefinition } from '../types/circuit';
import { makeSvgUid, type DeviceArtContext, type RenderedDeviceArt } from './deviceArt';
import {
  BOT_ROWS,
  BreadboardColor,
  generateBreadboardPins,
  getBreadboardGeometry,
  parseBreadboardColor,
  parseBreadboardSize,
  readBreadboardSupplySettings,
  SUPPLY_MODULE_WIDTH,
  TOP_ROWS,
} from '../utils/breadboard';
import { formatValueWithUnit } from '../utils/units';
import { playSfx } from '../utils/sfx';
import { clamp, MultimeterMode, MultimeterModeDial, RotaryDial } from './RotaryDial';

export const OverloadSpark: React.FC<{ x: number; y: number; scale?: number }> = ({
  x,
  y,
  scale = 1,
}) => (
  <g transform={`translate(${x}, ${y}) scale(${scale})`} style={{ pointerEvents: 'none' }}>
    <g className="cb-overload-spark">
      <polygon
        points="0,-13 2.4,-6.2 9.2,-9.8 5.4,-3.2 13,0 5.6,3.2 9.4,9.6 2.6,6.2 0,13 -2.6,6.2 -9.4,9.6 -5.6,3.2 -13,0 -5.4,-3.2 -9.2,-9.8 -2.4,-6.2"
        fill="#ef4444"
        fillOpacity={0.88}
        stroke="#facc15"
        strokeWidth={0.9}
        strokeLinejoin="round"
      />
      <polygon
        points="0,-7.5 1.8,-3.5 5.8,-5.4 3.4,-1.8 7.5,0 3.4,1.8 5.6,5.6 1.8,3.5 0,7.5 -1.8,3.5 -5.6,5.6 -3.4,1.8 -7.5,0 -3.4,-1.8 -5.8,-5.4 -1.8,-3.5"
        fill="#fde047"
      />
      <circle r={2.4} fill="#ffffff" fillOpacity={0.94} />
    </g>
    <g stroke="#f97316" strokeWidth={1.3} strokeLinecap="round" className="cb-overload-rays">
      <line x1={-10.5} y1={-10.5} x2={-14} y2={-14} />
      <line x1={10.5} y1={-10.5} x2={14} y2={-14} />
      <line x1={-10.5} y1={10.5} x2={-14} y2={14} />
      <line x1={10.5} y1={10.5} x2={14} y2={14} />
    </g>
  </g>
);

const DIGIT_COLORS = [
  '#1e293b', // 0 black
  '#78350f', // 1 brown
  '#dc2626', // 2 red
  '#ea580c', // 3 orange
  '#eab308', // 4 yellow
  '#16a34a', // 5 green
  '#2563eb', // 6 blue
  '#7c3aed', // 7 violet
  '#64748b', // 8 grey
  '#f8fafc', // 9 white
];

function getResistorColorBands(ohms: number): [string, string, string, string] {
  const safeOhms = Number.isFinite(ohms) && ohms > 0 ? ohms : 1000;
  const exp = Math.floor(Math.log10(safeOhms));
  // Normalize to two significant digits [10..99]
  let sig = Math.round(safeOhms / Math.pow(10, exp - 1));
  let multPower = exp - 1;
  if (sig >= 100) {
    sig = Math.round(sig / 10);
    multPower += 1;
  }
  if (sig < 10) {
    sig = 10;
  }

  const d1 = Math.min(9, Math.max(0, Math.floor(sig / 10)));
  const d2 = Math.min(9, Math.max(0, sig % 10));

  let multColor = '#d4af37'; // 10^-1 gold
  if (multPower <= -2) {
    multColor = '#94a3b8'; // 10^-2 silver
  } else if (multPower === -1) {
    multColor = '#d4af37'; // 10^-1 gold
  } else {
    multColor = DIGIT_COLORS[Math.min(9, multPower)] ?? '#1e293b';
  }

  return [DIGIT_COLORS[d1], DIGIT_COLORS[d2], multColor, '#d4af37'];
}

function renderResistorArt(ctx: DeviceArtContext): RenderedDeviceArt {
  const ohms = getDeviceProp(ctx.device, ctx.part, 'resistance', 1000);
  const rating = getDeviceProp(ctx.device, ctx.part, 'powerRating', 0.25);
  const overheated = Boolean(
    ctx.isRunning &&
      (ctx.simOutput?.overcurrent ||
        (ctx.simOutput?.powerWatts !== undefined && ctx.simOutput.powerWatts > rating))
  );
  const bands = getResistorColorBands(ohms);

  const uid = makeSvgUid(ctx);
  const bodyGradId = `res-body-${uid}`;
  const clipId = `res-clip-${uid}`;

  return {
    bounds: { minX: -12, minY: -22, maxX: 12, maxY: 22 },
    sparkAnchor: { x: 0, y: 0 },
    selectionOutline: (
      <path
        d="M -5.4 -10.5 C -6.2 -8.2, -6.2 -6, -4.4 -4.8 L -4.4 4.8 C -6.2 6, -6.2 8.2, -5.4 10.5 L 5.4 10.5 C 6.2 8.2, 6.2 6, 4.4 4.8 L 4.4 -4.8 C 6.2 -6, 6.2 -8.2, 5.4 -10.5 Z"
        fill="#3b8ed7"
        stroke="#3b8ed7"
        strokeWidth={2.6}
        strokeLinejoin="round"
      />
    ),
    element: (
      <g>
        <defs>
          <linearGradient id={bodyGradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor={overheated ? '#fca5a5' : '#ead4b0'} />
            <stop offset="35%" stopColor={overheated ? '#f87171' : '#e2c598'} />
            <stop offset="78%" stopColor={overheated ? '#ef4444' : '#caa874'} />
            <stop offset="100%" stopColor={overheated ? '#b91c1c' : '#b3905c'} />
          </linearGradient>
          <clipPath id={clipId}>
            <path d="M -5.4 -10.5 C -6.2 -8.2, -6.2 -6, -4.4 -4.8 L -4.4 4.8 C -6.2 6, -6.2 8.2, -5.4 10.5 L 5.4 10.5 C 6.2 8.2, 6.2 6, 4.4 4.8 L 4.4 -4.8 C 6.2 -6, 6.2 -8.2, 5.4 -10.5 Z" />
          </clipPath>
        </defs>

        {overheated && (
          <ellipse
            cx={0}
            cy={0}
            rx={9}
            ry={13.5}
            fill="rgba(220, 38, 38, 0.18)"
            stroke="#dc2626"
            strokeWidth={0.9}
            strokeDasharray="2 2"
          />
        )}

        {/* Brushed tinned copper leads ending at (0, -20) and (0, 20) */}
        <line x1={0} y1={-20} x2={0} y2={-10} stroke="#8f97a0" strokeWidth={2.1} strokeLinecap="round" />
        <line x1={-0.35} y1={-19.6} x2={-0.35} y2={-10.2} stroke="#c8ced6" strokeWidth={0.65} strokeLinecap="round" />
        <line x1={0} y1={10} x2={0} y2={20} stroke="#8f97a0" strokeWidth={2.1} strokeLinecap="round" />
        <line x1={-0.35} y1={10.2} x2={-0.35} y2={19.6} stroke="#c8ced6" strokeWidth={0.65} strokeLinecap="round" />

        {/* Metallic end press caps */}
        <rect x={-2.6} y={-11.4} width={5.2} height={1.4} rx={0.5} fill="#a3abb4" />
        <rect x={-2.6} y={10} width={5.2} height={1.4} rx={0.5} fill="#a3abb4" />

        {/* Ceramic dumbbell body */}
        <path
          d="M -5.4 -10.5 C -6.2 -8.2, -6.2 -6, -4.4 -4.8 L -4.4 4.8 C -6.2 6, -6.2 8.2, -5.4 10.5 L 5.4 10.5 C 6.2 8.2, 6.2 6, 4.4 4.8 L 4.4 -4.8 C 6.2 -6, 6.2 -8.2, 5.4 -10.5 Z"
          fill={`url(#${bodyGradId})`}
          stroke={overheated ? '#b91c1c' : '#a88754'}
          strokeWidth={0.55}
          strokeLinejoin="round"
        />

        {/* Wrap-around color bands clipped cleanly to curved contour */}
        <g clipPath={`url(#${clipId})`}>
          <rect x={-7} y={-8.8} width={14} height={2.1} fill={bands[0]} />
          <rect x={-7} y={-4.3} width={14} height={1.9} fill={bands[1]} />
          <rect x={-7} y={-0.5} width={14} height={1.9} fill={bands[2]} />
          <rect x={-7} y={6.2} width={14} height={2} fill={bands[3]} />
          {/* Cylindrical shadow veil across bands so they wrap naturally */}
          <rect x={1.8} y={-11} width={5} height={22} fill="#000000" fillOpacity={0.14} />
          <rect x={-4.2} y={-11} width={2.2} height={22} fill="#ffffff" fillOpacity={0.16} />
        </g>
      </g>
    ),
  };
}

function renderRgbLedArt(ctx: DeviceArtContext): RenderedDeviceArt {
  const rgb = ctx.isRunning
    ? ctx.simOutput?.rgbBrightness ?? { r: 0, g: 0, b: 0 }
    : { r: 0, g: 0, b: 0 };
  const r = clamp(rgb.r ?? 0, 0, 1);
  const g = clamp(rgb.g ?? 0, 0, 1);
  const b = clamp(rgb.b ?? 0, 0, 1);
  const intensity = Math.max(r, g, b);
  const isLit = Boolean(ctx.isRunning && intensity > 0.01);
  const overcurrent = Boolean(ctx.isRunning && ctx.simOutput?.overcurrent);

  const toByte = (c: number) => (c <= 0.005 ? 0 : Math.round(Math.pow(c, 0.72) * 255));
  const mixedRgb = `rgb(${toByte(r)}, ${toByte(g)}, ${toByte(b)})`;
  const glowGradId = `rgb-glow-${makeSvgUid(ctx)}`;

  return {
    bounds: { minX: -20, minY: -40, maxX: 20, maxY: 2 },
    sparkAnchor: { x: 0, y: -23 },
    selectionOutline: (
      <g fill="#3b8ed7" stroke="#3b8ed7" strokeWidth={2.8} strokeLinejoin="round">
        <path d="M -12 -14 L -12 -24 A 12 12 0 0 1 12 -24 L 12 -14 Z" />
        <rect x={-14} y={-14.5} width={28} height={4} rx={1.6} />
      </g>
    ),
    element: (
      <g>
        {/* Subtle outer color glow & ring when lit (smooth signature entrance) */}
        <defs>
          <radialGradient id={glowGradId} cx="50%" cy="55%" r="55%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity={0.65 * intensity} />
            <stop offset="50%" stopColor={mixedRgb} stopOpacity={0.78 * intensity} />
            <stop offset="100%" stopColor={mixedRgb} stopOpacity={0.12 * intensity} />
          </radialGradient>
        </defs>

        <g className="cb-led-glow" style={{ opacity: isLit ? 1 : 0, pointerEvents: 'none' }}>
          <circle
            cx={0}
            cy={-23}
            r={16 + intensity * 4}
            fill={mixedRgb}
            fillOpacity={0.16 + intensity * 0.24}
          />
          <circle
            cx={0}
            cy={-23}
            r={14.8}
            fill="none"
            stroke={mixedRgb}
            strokeWidth={1.6}
            strokeOpacity={0.4 + intensity * 0.55}
          />
        </g>

        {overcurrent && (
          <circle
            cx={0}
            cy={-23}
            r={16.5}
            fill="none"
            stroke="#ef4444"
            strokeWidth={1.3}
            strokeDasharray="3 2"
          />
        )}

        {/* 4 leads ending exactly at r:(-15,0), k:(-5,0), b:(5,0), g:(15,0) */}
        <path d="M -9 -11 L -9 -7 L -15 -3.5 L -15 0" fill="none" stroke="#9ea6af" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        <path d="M -3 -11 L -3 -7 L -5 -3.5 L -5 0" fill="none" stroke="#7d8690" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
        <path d="M 3 -11 L 3 -7 L 5 -3.5 L 5 0" fill="none" stroke="#9ea6af" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        <path d="M 9 -11 L 9 -7 L 15 -3.5 L 15 0" fill="none" stroke="#9ea6af" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />

        {/* Internal anvil posts + 3 individual RGB dies */}
        <path d="M -6.5 -14 L -6.5 -21 L -2.5 -21 L -2.5 -14" fill="#646d78" opacity={0.42} />
        <path d="M 1.5 -14 L 1.5 -23 L 5.5 -23 L 5.5 -14" fill="#646d78" opacity={0.42} />
        <circle cx={-4.5} cy={-21.5} r={1.8} fill="#ef4444" opacity={isLit ? 0.35 + r * 0.65 : 0.65} />
        <circle cx={0} cy={-25} r={1.8} fill="#3b82f6" opacity={isLit ? 0.35 + b * 0.65 : 0.65} />
        <circle cx={4.5} cy={-21.5} r={1.8} fill="#22c55e" opacity={isLit ? 0.35 + g * 0.65 : 0.65} />

        {/* Diffused clear/tinted dome above y = 0 */}
        <path
          className="cb-led-dome"
          d="M -12 -14 L -12 -24 A 12 12 0 0 1 12 -24 L 12 -14 Z"
          fill={isLit ? mixedRgb : '#dde3ea'}
          fillOpacity={isLit ? 0.34 + intensity * 0.54 : 0.62}
          stroke={isLit ? mixedRgb : '#9aa3ae'}
          strokeWidth={0.7}
        />
        <path
          className="cb-led-glow"
          d="M -12 -14 L -12 -24 A 12 12 0 0 1 12 -24 L 12 -14 Z"
          fill={`url(#${glowGradId})`}
          style={{ opacity: isLit ? 1 : 0, pointerEvents: 'none' }}
        />

        {/* Soft elliptical lens reflection */}
        <ellipse
          cx={-5}
          cy={-26}
          rx={2.3}
          ry={5}
          transform="rotate(-22, -5, -26)"
          fill="#ffffff"
          fillOpacity={0.34}
        />

        {/* Base rim flange */}
        <rect
          x={-14}
          y={-14.5}
          width={28}
          height={4}
          rx={1.5}
          fill="#d2d8df"
          stroke="#9aa3ae"
          strokeWidth={0.65}
        />

        {/* Subtle pin tint rings near leg bases */}
        <circle cx={-9} cy={-7} r={0.95} fill="#d93838" />
        <circle cx={3} cy={-7} r={0.95} fill="#2f72e0" />
        <circle cx={9} cy={-7} r={0.95} fill="#25a858" />
      </g>
    ),
  };
}

const PowerSupplyView: React.FC<{ ctx: DeviceArtContext }> = ({ ctx }) => {
  const [adjustingLimit, setAdjustingLimit] = useState(false);
  const { device, part, simOutput, isRunning, onInteractiveAction } = ctx;
  const setV = clamp(getDeviceProp(device, part, 'voltage', 5), 0, 30);
  const setI = clamp(getDeviceProp(device, part, 'currentLimit', 1), 0, 5);
  const outputEnabled =
    part?.properties?.on !== undefined
      ? Boolean(part.properties.on)
      : part?.properties?.powerOn !== undefined
      ? Boolean(part.properties.powerOn)
      : getDeviceProp(device, part, 'on', true);
  const simActive = Boolean(isRunning);
  const powerOn = part ? simActive && outputEnabled : outputEnabled;

  const dispV =
    powerOn
      ? simActive && simOutput?.supplyVoltage !== undefined
        ? simOutput.supplyVoltage
        : setV
      : 0;
  const dispI =
    powerOn && simActive && simOutput?.supplyCurrent !== undefined
      ? simOutput.supplyCurrent
      : 0;
  const mode =
    powerOn
      ? simActive && simOutput?.supplyMode
        ? simOutput.supplyMode
        : 'CV'
      : 'OFF';
  const lcdTextColor = !powerOn ? '#94a3b8' : simActive ? '#3b3f3e' : '#737d87';
  const interactive = Boolean(onInteractiveAction);
  const showLimitOnLcd = powerOn && adjustingLimit && interactive;

  return (
    <g>
      {/* Benchtop chassis */}
      <rect
        x={-68}
        y={-66}
        width={136}
        height={102}
        rx={4}
        fill="#e2e4e7"
        stroke="#c5cad1"
        strokeWidth={1.4}
      />
      {/* Bottom bar divider */}
      <line x1={-68} y1={12} x2={68} y2={12} stroke="#c5cad1" strokeWidth={1} />

      {/* Voltage LCD */}
      <rect x={-60} y={-58} width={72} height={28} rx={2.5} fill="#4e5251" />
      <rect
        className="cb-lcd-screen"
        x={-57.5}
        y={-55.5}
        width={67}
        height={23}
        rx={1}
        fill={powerOn ? '#dae5e9' : '#cbd5dc'}
      />
      <text
        className="cb-lcd-ink"
        x={-52}
        y={-39.5}
        fontSize={13}
        fontWeight={700}
        fill={lcdTextColor}
        fontFamily="JetBrains Mono, monospace"
      >
        {dispV.toFixed(2)} V
      </text>

      {/* Current LCD (shows setpoint live while adjusting Current Limit dial) */}
      <rect x={-60} y={-23} width={72} height={28} rx={2.5} fill="#4e5251" />
      <rect
        className="cb-lcd-screen"
        x={-57.5}
        y={-20.5}
        width={67}
        height={23}
        rx={1}
        fill={powerOn ? '#dae5e9' : '#cbd5dc'}
      />
      <text
        className="cb-lcd-ink"
        x={-52}
        y={-4.5}
        fontSize={12.5}
        fontWeight={700}
        fill={lcdTextColor}
        fontFamily="JetBrains Mono, monospace"
      >
        {(showLimitOnLcd ? setI : dispI).toFixed(3)} A
      </text>

      {/* Accessible VOLTS knurled dial (0-30V) */}
      <RotaryDial
        cx={36}
        cy={-44}
        radius={12.5}
        value={setV}
        min={0}
        max={30}
        step={0.5}
        unit="V"
        label="Power Supply Voltage"
        interactive={interactive}
        onChange={(val, record) =>
          onInteractiveAction?.('setProp', { key: 'voltage', value: val, record })
        }
      />
      <text x={20} y={-29} fontSize={5} fontWeight={600} fill="#4e5251" fontFamily="Inter, sans-serif">
        0
      </text>
      <text x={46} y={-29} fontSize={5} fontWeight={600} fill="#4e5251" fontFamily="Inter, sans-serif">
        30 V
      </text>
      <circle
        cx={53.5}
        cy={-54.5}
        r={2.2}
        fill={simActive && powerOn && mode === 'CV' ? '#20ed0f' : '#c8c8c8'}
        stroke="#a8a8a8"
        strokeWidth={0.4}
      />
      <text x={57.5} y={-52.8} fontSize={5.5} fontWeight={700} fill="#4e5251" fontFamily="Inter, sans-serif">
        CV
      </text>

      {/* Accessible AMPS knurled dial (0-5A) */}
      <RotaryDial
        cx={36}
        cy={-9}
        radius={12.5}
        value={setI}
        min={0}
        max={5}
        step={0.1}
        unit="A"
        label="Power Supply Current Limit"
        interactive={interactive}
        pillPlacement="right"
        onActiveChange={setAdjustingLimit}
        onChange={(val, record) =>
          onInteractiveAction?.('setProp', { key: 'currentLimit', value: val, record })
        }
      />
      <text x={20} y={6} fontSize={5} fontWeight={600} fill="#4e5251" fontFamily="Inter, sans-serif">
        0
      </text>
      <text x={48} y={6} fontSize={5} fontWeight={600} fill="#4e5251" fontFamily="Inter, sans-serif">
        5 A
      </text>
      <circle
        cx={53.5}
        cy={-19.5}
        r={2.2}
        fill={simActive && powerOn && mode === 'CC' ? '#f59e0b' : '#c8c8c8'}
        stroke="#a8a8a8"
        strokeWidth={0.4}
      />
      <text x={57.5} y={-17.8} fontSize={5.5} fontWeight={700} fill="#4e5251" fontFamily="Inter, sans-serif">
        CC
      </text>

      {/* Clickable pill ON/OFF switch ('togglePower' active only while simulating) */}
      <g
        data-supply-power-toggle="true"
        data-power-on={powerOn ? 'true' : 'false'}
        style={{ cursor: interactive ? (simActive ? 'pointer' : 'not-allowed') : 'default' }}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          if (!onInteractiveAction) return;
          e.stopPropagation();
          if (!simActive) return;
          playSfx(powerOn ? 'psSwitchOff' : 'psSwitchOn');
          onInteractiveAction('togglePower');
        }}
      >
        <title>
          {simActive
            ? powerOn
              ? 'Click to turn power supply output off'
              : 'Click to turn power supply output on'
            : 'Power supply turns ON automatically when simulation starts'}
        </title>
        <rect x={-60} y={17.5} width={30} height={13} rx={6.5} fill="#c4c4c4" />
        <rect
          x={powerOn ? -45 : -60}
          y={17.5}
          width={15}
          height={13}
          rx={6.5}
          fill={powerOn ? '#16a34a' : '#4e5251'}
        />
        <text
          x={powerOn ? -52.5 : -37.5}
          y={26}
          textAnchor="middle"
          fontSize={5.2}
          fontWeight={700}
          fill="#4e5251"
          fontFamily="Inter, sans-serif"
        >
          {powerOn ? 'ON' : 'OFF'}
        </text>
      </g>

      {/* Red (+) terminal ending at (-10, 40) */}
      <line
        x1={-10}
        y1={24}
        x2={-10}
        y2={40}
        stroke="#af1c1c"
        strokeWidth={2.4}
        strokeLinecap="round"
      />
      <circle cx={-10} cy={24} r={6} fill="#af1c1c" />
      <circle cx={-10} cy={24} r={4.6} fill="none" stroke="#383838" strokeOpacity={0.2} strokeWidth={0.6} />
      <circle cx={-10} cy={24} r={1.8} fill="#2b2b2b" />
      <text
        x={-19}
        y={27}
        textAnchor="middle"
        fontSize={8}
        fontWeight={700}
        fill="#af1c1c"
        fontFamily="Inter, sans-serif"
      >
        +
      </text>

      {/* Black (-) terminal ending at (10, 40) */}
      <line
        x1={10}
        y1={24}
        x2={10}
        y2={40}
        stroke="#4e5251"
        strokeWidth={2.4}
        strokeLinecap="round"
      />
      <circle cx={10} cy={24} r={6} fill="#4e5251" />
      <circle cx={10} cy={24} r={4.6} fill="none" stroke="#1e293b" strokeOpacity={0.25} strokeWidth={0.6} />
      <circle cx={10} cy={24} r={1.8} fill="#2b2b2b" />
      <text
        x={19}
        y={27}
        textAnchor="middle"
        fontSize={9}
        fontWeight={700}
        fill="#4e5251"
        fontFamily="Inter, sans-serif"
      >
        -
      </text>

      {/* Right branding */}
      <text x={27} y={22.5} fontSize={4.4} fontWeight={700} fill="#9ca3af" fontFamily="Inter, sans-serif">
        VOLTAGE
      </text>
      <text x={27} y={28} fontSize={4.4} fontWeight={700} fill="#9ca3af" fontFamily="Inter, sans-serif">
        SUPPLY
      </text>
      <polygon points="56,19 52,24.5 55,24.5 53.5,29.5 58.5,23.5 55.5,23.5" fill="#b4b9c2" />
    </g>
  );
};

function renderPowerSupplyArt(ctx: DeviceArtContext): RenderedDeviceArt {
  return {
    bounds: { minX: -70, minY: -68, maxX: 70, maxY: 42 },
    sparkAnchor: { x: 0, y: 24 },
    selectionOutline: (
      <rect
        x={-68}
        y={-66}
        width={136}
        height={102}
        rx={4}
        fill="#3b8ed7"
        stroke="#3b8ed7"
        strokeWidth={3.5}
        strokeLinejoin="round"
      />
    ),
    element: <PowerSupplyView ctx={ctx} />,
  };
}

function renderBattery9vArt(ctx: DeviceArtContext): RenderedDeviceArt {
  const voltage = clamp(getDeviceProp(ctx.device, ctx.part, 'voltage', 9), 0.5, 12);
  const overcurrent = Boolean(ctx.isRunning && ctx.simOutput?.overcurrent);
  const vLabel = Number.isInteger(voltage) ? `${voltage}V` : `${voltage.toFixed(1)}V`;

  return {
    bounds: { minX: -42, minY: -24, maxX: 46, maxY: 24 },
    sparkAnchor: { x: -30, y: 0 },
    selectionOutline: (
      <rect
        x={-22}
        y={-22}
        width={66}
        height={44}
        rx={2.5}
        fill="#1e5a8a"
        stroke="#1e5a8a"
        strokeWidth={3}
        strokeLinejoin="round"
      />
    ),
    element: (
      <g>
        {/* Wire leads exiting to neg:(-40,-10) and pos:(-40,10) */}
        <line x1={-39.5} y1={-10} x2={-33} y2={-10} stroke="#262626" strokeWidth={1.6} strokeLinecap="round" />
        <rect x={-38.5} y={-11.2} width={3.6} height={2.4} rx={0.5} fill="#262626" />
        <rect x={-40.5} y={-10.7} width={2.2} height={1.4} rx={0.3} fill="#a3a3a3" />

        <line x1={-39.5} y1={10} x2={-33} y2={10} stroke="#c82323" strokeWidth={1.6} strokeLinecap="round" />
        <rect x={-38.5} y={8.8} width={3.6} height={2.4} rx={0.5} fill="#c82323" />
        <rect x={-40.5} y={9.3} width={2.2} height={1.4} rx={0.3} fill="#a3a3a3" />

        {/* Snap cap vertical bar */}
        <rect x={-34} y={-18} width={4} height={36} rx={1.2} fill="#2b2b2b" />

        {/* Top (-) and Bottom (+) metallic snap connectors */}
        <rect x={-30} y={-16} width={8} height={11.5} rx={0.8} fill="#b8b8b8" />
        <rect x={-26.5} y={-15.5} width={4.5} height={10.5} rx={0.4} fill="#c8c8c8" />

        <rect x={-30} y={4.5} width={8} height={11.5} rx={0.8} fill="#8a8a8a" />
        <rect x={-25.5} y={5} width={3.5} height={10.5} rx={0.4} fill="#a8a8a8" />

        {/* Main 9V casing: matte charcoal body + copper-ochre top band */}
        <rect
          x={-22}
          y={-22}
          width={66}
          height={44}
          rx={2.5}
          fill="#333333"
          stroke={overcurrent ? '#b42318' : 'none'}
          strokeWidth={overcurrent ? 1.5 : 0}
        />
        <path
          d="M -19.5 -22 L -2 -22 L -2 22 L -19.5 22 A 2.5 2.5 0 0 1 -22 19.5 L -22 -19.5 A 2.5 2.5 0 0 1 -19.5 -22 Z"
          fill="#cb8d4c"
        />

        {/* (-) and (+) polarity circles on copper band */}
        <circle cx={-16} cy={-10} r={3.6} fill="none" stroke="#5b3d1e" strokeWidth={0.75} />
        <line x1={-17.8} y1={-10} x2={-14.2} y2={-10} stroke="#5b3d1e" strokeWidth={0.95} strokeLinecap="round" />

        <circle cx={-16} cy={10} r={3.6} fill="none" stroke="#5b3d1e" strokeWidth={0.75} />
        <line x1={-17.8} y1={10} x2={-14.2} y2={10} stroke="#5b3d1e" strokeWidth={0.95} strokeLinecap="round" />
        <line x1={-16} y1={8.2} x2={-16} y2={11.8} stroke="#5b3d1e" strokeWidth={0.95} strokeLinecap="round" />

        {/* Clean rotated 9V label */}
        <text
          x={20}
          y={0}
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={14}
          fontWeight={600}
          fill="#d4d4d4"
          fontFamily="Inter, sans-serif"
          transform="rotate(-90 20 0)"
        >
          {vLabel}
        </text>
      </g>
    ),
  };
}

function renderBatteryPackArt(ctx: DeviceArtContext): RenderedDeviceArt {
  const rawCount = Number(ctx.part?.properties?.count ?? getDeviceProp(ctx.device, ctx.part, 'count', '1'));
  const count = clamp(Math.round(Number.isFinite(rawCount) ? rawCount : 1), 1, 4);
  const cellType = getDeviceProp(ctx.device, ctx.part, 'cellType', 'AA') === 'AAA' ? 'AAA' : 'AA';
  const hasSwitch = getDeviceProp(ctx.device, ctx.part, 'builtInSwitch', 'no') === 'yes';
  const switchOn = hasSwitch ? getDeviceProp(ctx.device, ctx.part, 'switchOn', true) : true;
  const interactive = Boolean(ctx.onInteractiveAction);
  const overcurrent = Boolean(ctx.isRunning && ctx.simOutput?.overcurrent);

  const cellW = cellType === 'AAA' ? 14 : 18;
  const cellH = cellType === 'AAA' ? 60 : 70;
  const gap = 2.5;
  const cellsTotalW = count * cellW + (count - 1) * gap;
  const sideRailW = 4;
  const holderW = Math.max(28, cellsTotalW + sideRailW * 2 + 2);
  const holderTop = -42;
  const topBarH = 5;
  const bottomBarH = hasSwitch ? 14 : 5;
  const holderH = topBarH + cellH + 4 + bottomBarH;
  const holderX = -holderW / 2;
  const cellTop = holderTop + topBarH + 2;
  const innerX = holderX + sideRailW;
  const innerW = holderW - sideRailW * 2;
  const innerY = holderTop + topBarH;
  const innerH = cellH + 4;

  // Top leads connect cleanly to pins neg:(-10, -50) and pos:(10, -50)
  const negInX = Math.max(holderX + 6, -5);
  const posInX = Math.min(holderX + holderW - 6, 5);

  return {
    bounds: {
      minX: Math.min(-14, holderX - 2),
      minY: -52,
      maxX: Math.max(14, holderX + holderW + 2),
      maxY: holderTop + holderH + 2,
    },
    sparkAnchor: { x: 0, y: holderTop + 6 },
    selectionOutline: (
      <rect
        x={holderX}
        y={holderTop}
        width={holderW}
        height={holderH}
        rx={2}
        fill="#1e5a8a"
        stroke="#1e5a8a"
        strokeWidth={3}
        strokeLinejoin="round"
      />
    ),
    element: (
      <g>
        {/* Wire stubs exiting to neg:(-10,-50) and pos:(10,-50) */}
        <polyline
          points={`-10,-50 -10,-46 ${negInX},-46 ${negInX},${holderTop}`}
          fill="none"
          stroke="#262626"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <polyline
          points={`10,-50 10,-46 ${posInX},-46 ${posInX},${holderTop}`}
          fill="none"
          stroke="#c82323"
          strokeWidth={1.8}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Matte dark battery holder frame */}
        <rect
          x={holderX}
          y={holderTop}
          width={holderW}
          height={holderH}
          rx={2}
          fill="#2d2d2d"
          stroke={overcurrent ? '#b42318' : 'none'}
          strokeWidth={overcurrent ? 1.5 : 0}
        />

        {/* Recessed dark interior bay */}
        <rect
          x={innerX}
          y={innerY}
          width={innerW}
          height={innerH}
          rx={1}
          fill="#1b1b1b"
        />

        {/* Side thumb-retention grip contours on left and right inner rails */}
        <path
          d={`M ${innerX} ${innerY + innerH * 0.28} Q ${innerX + 2.2} ${innerY + innerH * 0.5} ${innerX} ${innerY + innerH * 0.72} Z`}
          fill="#2d2d2d"
        />
        <path
          d={`M ${innerX + innerW} ${innerY + innerH * 0.28} Q ${innerX + innerW - 2.2} ${innerY + innerH * 0.5} ${innerX + innerW} ${innerY + innerH * 0.72} Z`}
          fill="#2d2d2d"
        />

        {/* Cells */}
        {Array.from({ length: count }, (_, idx) => {
          const cx = -cellsTotalW / 2 + idx * (cellW + gap) + cellW / 2;
          const cellX = cx - cellW / 2;
          // In single-cell holder: + at top; in multi-cell: alternating orientation
          const posAtTop = idx % 2 === 0;
          const collarH = Math.round(cellH * 0.32);
          const collarY = posAtTop ? cellTop : cellTop + cellH - collarH;

          return (
            <g key={`cell-${idx}`}>
              {/* Silver + button cap / - spring plate */}
              {posAtTop ? (
                <>
                  <rect x={cx - 3.4} y={cellTop - 1.8} width={6.8} height={2} rx={0.4} fill="#bcbcbc" />
                  <line x1={cx - 5.2} y1={cellTop + cellH + 1} x2={cx + 5.2} y2={cellTop + cellH + 1} stroke="#a3a3a3" strokeWidth={1.1} strokeLinecap="round" />
                  <line x1={cx - 3.6} y1={cellTop + cellH + 2} x2={cx + 3.6} y2={cellTop + cellH + 2} stroke="#737373" strokeWidth={0.8} strokeLinecap="round" />
                </>
              ) : (
                <>
                  <line x1={cx - 5.2} y1={cellTop - 1} x2={cx + 5.2} y2={cellTop - 1} stroke="#a3a3a3" strokeWidth={1.1} strokeLinecap="round" />
                  <line x1={cx - 3.6} y1={cellTop - 2} x2={cx + 3.6} y2={cellTop - 2} stroke="#737373" strokeWidth={0.8} strokeLinecap="round" />
                  <rect x={cx - 3.4} y={cellTop + cellH - 0.2} width={6.8} height={2} rx={0.4} fill="#bcbcbc" />
                </>
              )}

              {/* Deep teal lower cell body */}
              <rect
                x={cellX}
                y={cellTop}
                width={cellW}
                height={cellH}
                rx={1}
                fill="#23767a"
              />
              {/* Bright aqua-teal top collar on (+) half */}
              <rect
                x={cellX}
                y={collarY}
                width={cellW}
                height={collarH}
                rx={1}
                fill="#40b9b8"
              />

              {/* Crisp cell label */}
              <text
                x={cx}
                y={cellTop + cellH / 2 + (posAtTop ? 5 : -5)}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={cellType === 'AAA' ? 5.2 : 6}
                fontWeight={500}
                fill="#f0fdfa"
                fontFamily="Inter, sans-serif"
                transform={`rotate(${posAtTop ? -90 : 90} ${cx} ${cellTop + cellH / 2 + (posAtTop ? 5 : -5)})`}
              >
                {cellType} 1.5V
              </text>
            </g>
          );
        })}

        {/* Top (-) and (+) polarity circles matching reference */}
        <g>
          <circle cx={negInX} cy={holderTop + 3.6} r={3.2} fill="#262626" stroke="#7a7a7a" strokeWidth={0.6} />
          <line x1={negInX - 1.6} y1={holderTop + 3.6} x2={negInX + 1.6} y2={holderTop + 3.6} stroke="#e5e5e5" strokeWidth={0.85} strokeLinecap="round" />

          <circle cx={posInX} cy={holderTop + 3.6} r={3.2} fill="#262626" stroke="#7a7a7a" strokeWidth={0.6} />
          <line x1={posInX - 1.6} y1={holderTop + 3.6} x2={posInX + 1.6} y2={holderTop + 3.6} stroke="#e5e5e5" strokeWidth={0.85} strokeLinecap="round" />
          <line x1={posInX} y1={holderTop + 2} x2={posInX} y2={holderTop + 5.2} stroke="#e5e5e5" strokeWidth={0.85} strokeLinecap="round" />
        </g>

        {/* Optional built-in slide switch on bottom frame bar */}
        {hasSwitch && (
          <g
            data-battery-pack-switch="true"
            style={{ cursor: interactive ? 'pointer' : 'default' }}
            onMouseDown={(e) => {
              if (interactive) e.stopPropagation();
            }}
            onClick={(e) => {
              if (!ctx.onInteractiveAction) return;
              e.stopPropagation();
              playSfx(switchOn ? 'slideSwitchOff' : 'slideSwitchOn');
              ctx.onInteractiveAction('toggleProp', 'switchOn');
            }}
          >
            <title>{switchOn ? 'Built-in switch: ON (click to turn OFF)' : 'Built-in switch: OFF (click to turn ON)'}</title>
            <rect
              x={-11}
              y={innerY + innerH + 2.2}
              width={22}
              height={9.2}
              rx={1.4}
              fill="#171717"
              stroke="#404040"
              strokeWidth={0.6}
            />
            <circle
              cx={-8}
              cy={innerY + innerH + 6.8}
              r={1.3}
              fill={switchOn ? '#22c55e' : '#52525b'}
            />
            <rect
              className="cb-switch-slider"
              y={innerY + innerH + 3.4}
              x={-5.5}
              width={7.5}
              height={6.8}
              rx={0.9}
              fill="#52525b"
              stroke="#262626"
              strokeWidth={0.5}
              style={{ transform: `translateX(${switchOn ? 7 : 0}px)` }}
            />
            <text
              x={0}
              y={innerY + innerH + 8.1}
              textAnchor="middle"
              fontSize={3.7}
              fontWeight={700}
              fill="#e4e4e7"
              fontFamily="JetBrains Mono, monospace"
              style={{ pointerEvents: 'none' }}
            >
              {switchOn ? 'ON' : 'OFF'}
            </text>
          </g>
        )}
      </g>
    ),
  };
}

function renderCapacitorArt(ctx: DeviceArtContext): RenderedDeviceArt {
  const cap = getDeviceProp(ctx.device, ctx.part, 'capacitance', 0.0001);
  const uid = makeSvgUid(ctx);
  const sleeveGradId = `cap-sleeve-${uid}`;
  const ventGradId = `cap-vent-${uid}`;

  return {
    bounds: { minX: -20, minY: -28, maxX: 20, maxY: 22 },
    sparkAnchor: { x: 0, y: -14 },
    selectionOutline: (
      <g fill="#3b8ed7" stroke="#3b8ed7" strokeWidth={2.8} strokeLinejoin="round">
        <rect x={-15} y={-22} width={30} height={27} rx={3.5} />
        <ellipse cx={0} cy={-22} rx={14.5} ry={3.8} />
      </g>
    ),
    element: (
      <g>
        <defs>
          <linearGradient id={sleeveGradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#2b5797" />
            <stop offset="28%" stopColor="#3264ad" />
            <stop offset="72%" stopColor="#1e4074" />
            <stop offset="100%" stopColor="#162f57" />
          </linearGradient>
          <linearGradient id={ventGradId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#e5e9ee" />
            <stop offset="50%" stopColor="#cfd6de" />
            <stop offset="100%" stopColor="#aeb7c2" />
          </linearGradient>
        </defs>

        {/* Tinned radial leads ending at (-10, 20) and (10, 20) */}
        <line x1={-10} y1={5} x2={-10} y2={20} stroke="#8f97a0" strokeWidth={2.1} strokeLinecap="round" />
        <line x1={-10.35} y1={6} x2={-10.35} y2={19.6} stroke="#c8ced6" strokeWidth={0.65} strokeLinecap="round" />
        <line x1={10} y1={5} x2={10} y2={20} stroke="#8f97a0" strokeWidth={2.1} strokeLinecap="round" />
        <line x1={9.65} y1={6} x2={9.65} y2={19.6} stroke="#c8ced6" strokeWidth={0.65} strokeLinecap="round" />

        {/* Rubber bottom seal */}
        <rect x={-13.5} y={3.2} width={27} height={4} rx={1.4} fill="#2c3036" />

        {/* Electrolytic sleeve */}
        <rect x={-15} y={-22} width={30} height={27} rx={3.5} fill={`url(#${sleeveGradId})`} />

        {/* Cathode (-) vertical silver stripe */}
        <rect x={5.5} y={-21.5} width={7.2} height={26} rx={0.8} fill="#d7dce2" />
        <rect x={11} y={-21.5} width={1.7} height={26} fill="#b8c0ca" />
        <text x={9.1} y={-12} textAnchor="middle" fontSize={7.2} fontWeight={700} fill="#274066">-</text>
        <text x={9.1} y={-3} textAnchor="middle" fontSize={7.2} fontWeight={700} fill="#274066">-</text>
        <text x={9.1} y={2.5} textAnchor="middle" fontSize={4.5} fontWeight={700} fill="#274066">▼</text>

        {/* Brushed aluminum top crown with safety vent cross */}
        <ellipse cx={0} cy={-22} rx={14.5} ry={3.8} fill={`url(#${ventGradId})`} stroke="#9ea7b2" strokeWidth={0.6} />
        <ellipse cx={0} cy={-22.3} rx={11.5} ry={2.5} fill="#dfe4ea" />
        <line x1={-7} y1={-23.4} x2={7} y2={-21.2} stroke="#9fa8b3" strokeWidth={0.75} />
        <line x1={-7} y1={-21.2} x2={7} y2={-23.4} stroke="#9fa8b3" strokeWidth={0.75} />

        {/* Silkscreen value printed onto sleeve */}
        <text x={-4.6} y={-6} textAnchor="middle" fontSize={5.3} fontWeight={700} fill="#e2ecf7" fontFamily="JetBrains Mono, monospace">
          {formatValueWithUnit(cap, 'F').replace(' ', '')}
        </text>
      </g>
    ),
  };
}

function renderDiodeArt(): RenderedDeviceArt {
  return {
    bounds: { minX: -22, minY: -12, maxX: 22, maxY: 12 },
    selectionOutline: (
      <rect
        x={-11}
        y={-6.8}
        width={22}
        height={13.6}
        rx={2.2}
        fill="#3b8ed7"
        stroke="#3b8ed7"
        strokeWidth={2.6}
        strokeLinejoin="round"
      />
    ),
    element: (
      <g>
        {/* Exposed axial leads ending at (-20, 0) and (20, 0) */}
        <line x1={-20} y1={0} x2={-10.5} y2={0} stroke="#8f97a0" strokeWidth={2.1} strokeLinecap="round" />
        <line x1={-19.5} y1={-0.35} x2={-10.8} y2={-0.35} stroke="#c8ced6" strokeWidth={0.65} strokeLinecap="round" />
        <line x1={10.5} y1={0} x2={20} y2={0} stroke="#8f97a0" strokeWidth={2.1} strokeLinecap="round" />
        <line x1={10.8} y1={-0.35} x2={19.5} y2={-0.35} stroke="#c8ced6" strokeWidth={0.65} strokeLinecap="round" />

        {/* Cylindrical DO-41 matte epoxy barrel */}
        <rect x={-11} y={-6.8} width={22} height={13.6} rx={2.2} fill="#252930" />
        <rect x={-10.5} y={-6} width={21} height={3.5} rx={1.2} fill="#3c424d" />
        <rect x={-10.5} y={2.5} width={21} height={3.6} rx={1.2} fill="#14171b" />

        {/* Metallic silver cathode band */}
        <rect x={4.5} y={-6.8} width={4.2} height={13.6} fill="#cbd2da" />
        <rect x={4.5} y={-6} width={4.2} height={3.5} fill="#e7ecf1" />
        <rect x={4.5} y={2.5} width={4.2} height={3.6} fill="#9ca5b0" />
      </g>
    ),
  };
}

function renderSingleLedArt(ctx: DeviceArtContext): RenderedDeviceArt {
  const colorName = getDeviceProp(ctx.device, ctx.part, 'color', 'red');
  const colorMap: Record<string, { base: string; rim: string; glow: string; core: string }> = {
    red: { base: '#d93838', rim: '#b32828', glow: '#ff6b6b', core: '#ffd5d5' },
    green: { base: '#25a858', rim: '#1a7f41', glow: '#5be08a', core: '#d4fce2' },
    blue: { base: '#2f72e0', rim: '#1f53ab', glow: '#6ba8ff', core: '#d8e9ff' },
    yellow: { base: '#dca016', rim: '#ad7a0b', glow: '#ffd147', core: '#fff3c4' },
    white: { base: '#dbe2ea', rim: '#9ca6b2', glow: '#ffffff', core: '#ffffff' },
  };
  const palette = colorMap[colorName] ?? colorMap.red;
  const brightness = ctx.isRunning ? clamp(ctx.simOutput?.ledBrightness ?? 0, 0, 1) : 0;
  const overcurrent = Boolean(ctx.isRunning && ctx.simOutput?.overcurrent);
  const uid = makeSvgUid(ctx);
  const domeGradId = `led-dome-${uid}`;
  const haloGradId = `led-halo-${uid}`;

  return {
    bounds: { minX: -18, minY: -36, maxX: 18, maxY: 2 },
    sparkAnchor: { x: 0, y: -20 },
    selectionOutline: (
      <g fill="#3b8ed7" stroke="#3b8ed7" strokeWidth={2.8} strokeLinejoin="round">
        <path d="M -9.5 -13 L -9.5 -22.5 A 9.5 9.5 0 0 1 9.5 -22.5 L 9.5 -13 Z" />
        <path d="M -11.5 -13 L 9.5 -13 L 9.5 -9.5 L -11.5 -9.5 Q -12.5 -11.2 -11.5 -13 Z" />
      </g>
    ),
    element: (
      <g>
        <defs>
          <linearGradient id={domeGradId} x1="0%" y1="0%" x2="100%" y2="25%">
            <stop offset="0%" stopColor={brightness > 0.05 ? palette.core : palette.glow} stopOpacity={brightness > 0.05 ? 0.96 : 0.82} />
            <stop offset="55%" stopColor={brightness > 0.05 ? palette.glow : palette.base} stopOpacity={brightness > 0.05 ? 0.94 : 0.78} />
            <stop offset="100%" stopColor={palette.rim} stopOpacity={0.9} />
          </linearGradient>
          <radialGradient id={haloGradId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={palette.core} stopOpacity={0.85 * brightness} />
            <stop offset="45%" stopColor={palette.glow} stopOpacity={0.48 * brightness} />
            <stop offset="100%" stopColor={palette.base} stopOpacity={0} />
          </radialGradient>
        </defs>

        <circle
          className="cb-led-glow"
          cx={0}
          cy={-20}
          r={14 + brightness * 10}
          fill={`url(#${haloGradId})`}
          style={{ opacity: brightness > 0.02 ? 1 : 0, pointerEvents: 'none' }}
        />

        {/* Characteristic Tinkercad kinked anode (left) and straighter cathode (right) leads */}
        <path d="M -5 -9.5 L -5 -6 L -10 -2.5 L -10 0" fill="none" stroke="#9ea6af" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        <path d="M 5 -9.5 L 5 -4.5 L 10 -1.5 L 10 0" fill="none" stroke="#89929c" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />

        {/* Internal anvil & post silhouette behind translucent dome */}
        <path d="M -4.2 -13 L -4.2 -19.5 L -1.2 -19.5 L -1.2 -13" fill="#4f565f" opacity={0.4} />
        <path d="M 1.4 -13 L 1.4 -21 L 4.4 -22.5 L 4.4 -13" fill="#4f565f" opacity={0.4} />

        {/* Translucent 5mm T-1 3/4 epoxy dome */}
        <path
          className="cb-led-dome"
          d="M -9.5 -13 L -9.5 -22.5 A 9.5 9.5 0 0 1 9.5 -22.5 L 9.5 -13 Z"
          fill={`url(#${domeGradId})`}
          stroke={overcurrent ? '#dc2626' : palette.rim}
          strokeWidth={overcurrent ? 1.8 : 0.65}
        />

        {/* Soft internal die glow core */}
        <circle
          className="cb-led-dome"
          cx={0}
          cy={-20.5}
          r={brightness > 0.05 ? 3.2 : 1.7}
          fill={brightness > 0.05 ? '#ffffff' : palette.core}
          opacity={brightness > 0.05 ? 0.92 : 0.36}
        />

        {/* Subtle elliptical lens reflection (no rigid cartoon stroke) */}
        <ellipse
          cx={-3.6}
          cy={-24.5}
          rx={2}
          ry={4.2}
          transform="rotate(-22, -3.6, -24.5)"
          fill="#ffffff"
          fillOpacity={0.28}
        />

        {/* Base collar with flat cathode side on right */}
        <path
          d="M -11.5 -13 L 9.5 -13 L 9.5 -9.5 L -11.5 -9.5 Q -12.5 -11.2 -11.5 -13 Z"
          fill={palette.base}
          stroke={palette.rim}
          strokeWidth={0.65}
        />
        <rect x={-10.5} y={-10.8} width={19.5} height={1.1} fill="#000000" fillOpacity={0.14} />
      </g>
    ),
  };
}

function renderPotentiometerArt(ctx: DeviceArtContext): RenderedDeviceArt {
  const wiper = clamp(getDeviceProp(ctx.device, ctx.part, 'wiper', 50), 0, 100);
  const interactive = Boolean(ctx.onInteractiveAction);
  const ticks = [-135, -90, -45, 0, 45, 90, 135];
  const shellGradId = `pot-shell-${makeSvgUid(ctx)}`;

  return {
    bounds: { minX: -24, minY: -32, maxX: 24, maxY: 22 },
    selectionOutline: (
      <rect
        x={-20}
        y={-27.5}
        width={40}
        height={35}
        rx={4}
        fill="#3b8ed7"
        stroke="#3b8ed7"
        strokeWidth={3.2}
        strokeLinejoin="round"
      />
    ),
    element: (
      <g>
        <defs>
          <linearGradient id={shellGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#e5e8ec" />
            <stop offset="65%" stopColor="#d2d7de" />
            <stop offset="100%" stopColor="#b8c0ca" />
          </linearGradient>
        </defs>

        {/* 3 stamped solder lugs ending at (-15, 20), (0, 20), (15, 20) */}
        <line x1={-15} y1={7} x2={-15} y2={20} stroke="#8f97a0" strokeWidth={2.2} strokeLinecap="round" />
        <line x1={0} y1={7} x2={0} y2={20} stroke="#8f97a0" strokeWidth={2.2} strokeLinecap="round" />
        <line x1={15} y1={7} x2={15} y2={20} stroke="#8f97a0" strokeWidth={2.2} strokeLinecap="round" />
        <rect x={-16.8} y={7.5} width={3.6} height={4.2} rx={0.6} fill="#afb7c0" />
        <rect x={-1.8} y={7.5} width={3.6} height={4.2} rx={0.6} fill="#afb7c0" />
        <rect x={13.2} y={7.5} width={3.6} height={4.2} rx={0.6} fill="#afb7c0" />

        {/* Phenolic lower terminal wafer */}
        <rect x={-18.5} y={3.5} width={37} height={5} rx={1.2} fill="#6b4f3a" />

        {/* Brushed aluminum panel body (matches Tinkercad PS1 materials) */}
        <rect x={-20} y={-27.5} width={40} height={33} rx={4} fill={`url(#${shellGradId})`} stroke="#b4bcc6" strokeWidth={0.8} />
        <circle cx={0} cy={-10.5} r={15.2} fill="#cdd3db" stroke="#aeb6c0" strokeWidth={0.6} />

        {ticks.map((deg) => (
          <line
            key={deg}
            x1={0}
            y1={-13.5}
            x2={0}
            y2={-15.4}
            stroke="#5a626a"
            strokeWidth={0.95}
            strokeLinecap="round"
            transform={`translate(0, -10.5) rotate(${deg})`}
          />
        ))}

        <RotaryDial
          cx={0}
          cy={-10.5}
          radius={11.5}
          value={wiper}
          min={0}
          max={100}
          step={1}
          unit="%"
          label="Potentiometer Wiper"
          interactive={interactive}
          onChange={(val, record) =>
            ctx.onInteractiveAction?.('setProp', { key: 'wiper', value: val, record })
          }
        />
      </g>
    ),
  };
}

function renderSwitchArt(ctx: DeviceArtContext): RenderedDeviceArt {
  const closed = getDeviceProp(ctx.device, ctx.part, 'closed', false);
  const interactive = Boolean(ctx.onInteractiveAction);
  const plateGradId = `sw-plate-${makeSvgUid(ctx)}`;

  return {
    bounds: { minX: -22, minY: -14, maxX: 22, maxY: 16 },
    selectionOutline: (
      <rect
        x={-11.5}
        y={-8}
        width={23}
        height={16}
        rx={2.2}
        fill="#3b8ed7"
        stroke="#3b8ed7"
        strokeWidth={2.6}
        strokeLinejoin="round"
      />
    ),
    element: (
      <g
        style={{ cursor: interactive ? 'pointer' : 'default' }}
        onClick={(e) => {
          if (!ctx.onInteractiveAction) return;
          e.stopPropagation();
          playSfx(closed ? 'slideSwitchOff' : 'slideSwitchOn');
          ctx.onInteractiveAction('toggleProp', 'closed');
        }}
      >
        <defs>
          <linearGradient id={plateGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#e3e7ec" />
            <stop offset="55%" stopColor="#cfd5dc" />
            <stop offset="100%" stopColor="#b2bac4" />
          </linearGradient>
        </defs>

        {/* Tinned terminal legs ending at (-20, 0) and (20, 0) */}
        <line x1={-20} y1={0} x2={-11} y2={0} stroke="#8f97a0" strokeWidth={2.2} strokeLinecap="round" />
        <line x1={-19.5} y1={-0.35} x2={-11.5} y2={-0.35} stroke="#c8ced6" strokeWidth={0.65} strokeLinecap="round" />
        <line x1={11} y1={0} x2={20} y2={0} stroke="#8f97a0" strokeWidth={2.2} strokeLinecap="round" />
        <line x1={11.5} y1={-0.35} x2={19.5} y2={-0.35} stroke="#c8ced6" strokeWidth={0.65} strokeLinecap="round" />
        <rect x={-13} y={-2} width={2} height={4} rx={0.4} fill="#9ca4ae" />
        <rect x={11} y={-2} width={2} height={4} rx={0.4} fill="#9ca4ae" />

        {/* Stamped galvanized steel casing */}
        <rect x={-11.5} y={-8} width={23} height={16} rx={2.2} fill={`url(#${plateGradId})`} stroke="#a7afb9" strokeWidth={0.7} />
        {/* Tiny corner crimps */}
        <circle cx={-9.2} cy={-5.8} r={0.85} fill="#8c949e" />
        <circle cx={9.2} cy={-5.8} r={0.85} fill="#8c949e" />
        <circle cx={-9.2} cy={5.8} r={0.85} fill="#8c949e" />
        <circle cx={9.2} cy={5.8} r={0.85} fill="#8c949e" />

        {/* Dark slotted slide channel */}
        <rect x={-8.2} y={-4.1} width={16.4} height={8.2} rx={1.1} fill="#252930" />

        {/* Subtle left green contact marker inside channel when closed */}
        <circle cx={-5.2} cy={0} r={1.2} fill={closed ? '#22c55e' : '#3a4048'} />

        {/* Matte black serrated phenolic slider */}
        <g
          className="cb-switch-slider"
          style={{ transform: `translate(${closed ? 0 : -7.6}px, -3.4px)` }}
        >
          <rect x={0} y={0} width={7.6} height={6.8} rx={1} fill="#464b53" stroke="#2f3339" strokeWidth={0.6} />
          <line x1={2.2} y1={1.1} x2={2.2} y2={5.7} stroke="#6c737d" strokeWidth={0.8} />
          <line x1={3.8} y1={1.1} x2={3.8} y2={5.7} stroke="#6c737d" strokeWidth={0.8} />
          <line x1={5.4} y1={1.1} x2={5.4} y2={5.7} stroke="#6c737d" strokeWidth={0.8} />
        </g>
      </g>
    ),
  };
}

const PushButtonView: React.FC<{ ctx: DeviceArtContext }> = ({ ctx }) => {
  const pressed = getDeviceProp(ctx.device, ctx.part, 'pressed', false);
  const interactive = Boolean(ctx.onInteractiveAction);
  const plateGradId = `pb-plate-${makeSvgUid(ctx)}`;
  const holdingRef = useRef(false);
  const cleanupRef = useRef<(() => void) | null>(null);
  const onActionRef = useRef(ctx.onInteractiveAction);

  useEffect(() => {
    onActionRef.current = ctx.onInteractiveAction;
  }, [ctx.onInteractiveAction]);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      if (holdingRef.current) {
        holdingRef.current = false;
        onActionRef.current?.('setProp', {
          key: 'pressed',
          value: false,
          record: false,
        });
      }
    };
  }, []);

  const startHold = (e: React.MouseEvent | React.TouchEvent) => {
    if (!ctx.onInteractiveAction) return;
    if ('button' in e && e.button !== 0) return;
    e.stopPropagation();

    if (holdingRef.current) return;
    holdingRef.current = true;
    playSfx('pushButton');
    ctx.onInteractiveAction('setProp', {
      key: 'pressed',
      value: true,
      record: false,
    });

    const finishHold = () => {
      if (!holdingRef.current) return;
      holdingRef.current = false;
      cleanupRef.current?.();
      cleanupRef.current = null;
      playSfx('pushRelease');
      ctx.onInteractiveAction?.('setProp', {
        key: 'pressed',
        value: false,
        record: false,
      });
    };

    window.addEventListener('mouseup', finishHold);
    window.addEventListener('pointerup', finishHold);
    window.addEventListener('pointercancel', finishHold);
    window.addEventListener('touchend', finishHold);
    window.addEventListener('blur', finishHold);

    cleanupRef.current = () => {
      window.removeEventListener('mouseup', finishHold);
      window.removeEventListener('pointerup', finishHold);
      window.removeEventListener('pointercancel', finishHold);
      window.removeEventListener('touchend', finishHold);
      window.removeEventListener('blur', finishHold);
    };
  };

  return (
    <g>
      <defs>
        <linearGradient id={plateGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#e6e9ee" />
          <stop offset="65%" stopColor="#d0d5dd" />
          <stop offset="100%" stopColor="#b5bdc6" />
        </linearGradient>
      </defs>

      {/* 4 gull-wing tinned legs ending at (-15,-20), (15,-20), (-15,20), (15,20) */}
      <path d="M -10.5 -12 L -10.5 -15 L -15 -16.8 L -15 -20" fill="none" stroke="#8f97a0" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M 10.5 -12 L 10.5 -15 L 15 -16.8 L 15 -20" fill="none" stroke="#8f97a0" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M -10.5 12 L -10.5 15 L -15 16.8 L -15 20" fill="none" stroke="#8f97a0" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M 10.5 12 L 10.5 15 L 15 16.8 L 15 20" fill="none" stroke="#8f97a0" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />

      {/* Dark phenolic body + brushed silver retaining bracket (draggable to move part) */}
      <rect x={-13} y={-12} width={26} height={24} rx={2.4} fill="#363b42" />
      <rect x={-12} y={-11} width={24} height={22} rx={1.8} fill={`url(#${plateGradId})`} stroke="#a7afb8" strokeWidth={0.65} />

      {/* 4 dark molded corner stakes */}
      <circle cx={-8.8} cy={-8} r={1.4} fill="#2b2f36" />
      <circle cx={8.8} cy={-8} r={1.4} fill="#2b2f36" />
      <circle cx={-8.8} cy={8} r={1.4} fill="#2b2f36" />
      <circle cx={8.8} cy={8} r={1.4} fill="#2b2f36" />

      {/* Raised collar + momentary tactile plunger (press & hold to close contacts) */}
      <g
        data-pushbutton-plunger="true"
        data-pressed={pressed ? 'true' : 'false'}
        style={{ cursor: interactive ? 'pointer' : 'default' }}
        onMouseDown={startHold}
        onTouchStart={startHold}
        onClick={(e) => e.stopPropagation()}
      >
        <title>Hold down to press (momentary)</title>
        <circle cx={0} cy={0} r={7.8} fill="#adb5bf" stroke="#969fa9" strokeWidth={0.6} />
        <circle
          className="cb-push-plunger"
          cx={0}
          cy={pressed ? 0.6 : 0}
          r={pressed ? 5.1 : 5.9}
          fill={pressed ? '#1e2228' : '#2f343c'}
          stroke="#1d2026"
          strokeWidth={0.7}
        />
        <circle
          className="cb-push-plunger"
          cx={0}
          cy={pressed ? 0.6 : 0}
          r={pressed ? 3.5 : 4}
          fill={pressed ? '#16191e' : '#3d434d'}
        />
        {pressed && (
          <circle cx={0} cy={0.6} r={1.6} fill="#22c55e" fillOpacity={0.85} />
        )}
      </g>
    </g>
  );
};

function renderPushButtonArt(ctx: DeviceArtContext): RenderedDeviceArt {
  return {
    bounds: { minX: -22, minY: -22, maxX: 22, maxY: 22 },
    selectionOutline: (
      <rect
        x={-13}
        y={-12}
        width={26}
        height={24}
        rx={2.4}
        fill="#3b8ed7"
        stroke="#3b8ed7"
        strokeWidth={2.8}
        strokeLinejoin="round"
      />
    ),
    element: <PushButtonView ctx={ctx} />,
  };
}

function renderNpnTransistorArt(): RenderedDeviceArt {
  return {
    bounds: { minX: -22, minY: -26, maxX: 22, maxY: 22 },
    sparkAnchor: { x: 0, y: -3 },
    selectionOutline: (
      <path
        d="M -18 -9 A 18 11 0 0 1 18 -9 L 18 5 L -18 5 Z"
        fill="#3b8ed7"
        stroke="#3b8ed7"
        strokeWidth={2.8}
        strokeLinejoin="round"
      />
    ),
    element: (
      <g>
        {/* 3 formed leads ending at (-15,20), (0,20), (15,20) */}
        <path d="M -8 4.5 L -8 9.5 L -15 14.5 L -15 20" fill="none" stroke="#8f97a0" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" />
        <line x1={0} y1={4.5} x2={0} y2={20} stroke="#8f97a0" strokeWidth={2.1} strokeLinecap="round" />
        <path d="M 8 4.5 L 8 9.5 L 15 14.5 L 15 20" fill="none" stroke="#8f97a0" strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" />

        {/* Matte TO-92 epoxy package */}
        <path d="M -18 -9 A 18 11 0 0 1 18 -9 L 18 5 L -18 5 Z" fill="#262a31" />
        <path d="M -17 -9.2 A 17 10.2 0 0 1 17 -9.2 L 17 -5.5 L -17 -5.5 Z" fill="#3a404a" />
        <rect x={-17.5} y={-5.5} width={35} height={10.5} fill="#2c3139" />
        <rect x={11} y={-5.5} width={6.5} height={10.5} fill="#1b1f25" />

        {/* Crisp laser-etched silkscreen */}
        <text x={0} y={-5.8} textAnchor="middle" fontSize={5.2} fontWeight={600} fill="#b8c0cb" fontFamily="JetBrains Mono, monospace">
          2N2222
        </text>
        <text x={-8} y={3.4} textAnchor="middle" fontSize={4.2} fontWeight={600} fill="#7e8794" fontFamily="JetBrains Mono, monospace">E</text>
        <text x={0} y={3.4} textAnchor="middle" fontSize={4.2} fontWeight={600} fill="#7e8794" fontFamily="JetBrains Mono, monospace">B</text>
        <text x={8} y={3.4} textAnchor="middle" fontSize={4.2} fontWeight={600} fill="#7e8794" fontFamily="JetBrains Mono, monospace">C</text>
      </g>
    ),
  };
}

function renderLightBulbArt(ctx: DeviceArtContext): RenderedDeviceArt {
  const brightness = ctx.isRunning ? clamp(ctx.simOutput?.ledBrightness ?? 0, 0, 1) : 0;
  const filamentColor = brightness > 0.05 ? '#e4a044' : '#b7b9b8';
  return {
    bounds: { minX: -21, minY: -49, maxX: 21, maxY: 24 },
    selectionOutline: (
      <g fill="none" stroke="#3b8ed7" strokeWidth="1.6" strokeLinejoin="round">
        <path d="M-8 7C-8 1-10-4-14-10C-21-20-21-31-16-39C-11-46-5-48 0-48S11-46 16-39C21-31 21-20 14-10C10-4 8 1 8 7" />
        <path d="M-10 5H10V11C10 17 5 20 0 20S-10 17-10 11Z" />
      </g>
    ),
    element: (
      <g>
        {/* Clear glass envelope, drawn as a simple outline. */}
        <path d="M-8 7C-8 1-10-4-14-10C-21-20-21-31-16-39C-11-46-5-48 0-48S11-46 16-39C21-31 21-20 14-10C10-4 8 1 8 7" fill="none" stroke="#aeb1b0" strokeWidth=".65" strokeLinecap="round" />

        {/* Inner supports and the broad, inverted-V filament. */}
        <path d="M-3.5 8L-3.5-5L-8-22Q0-19 8-22L3.5-5V8" fill="none" stroke={filamentColor} strokeWidth=".8" strokeLinecap="round" strokeLinejoin="round" />

        {/* Dark screw base and two separate contacts. */}
        <path d="M-10 6Q-10 4-8 4H8Q10 4 10 6V11C10 17 5 20 0 20S-10 17-10 11Z" fill="#333333" />
        <ellipse cx="0" cy="5.8" rx="9.6" ry="2.2" fill="#282828" stroke="#aeb1b0" strokeWidth=".6" />
        <rect x="-7.8" y="15" width="3.6" height="4" rx="1" fill="#242424" />
        <rect x="4.2" y="15" width="3.6" height="4" rx="1" fill="#242424" />
        <path d="M-6 18.5V22M6 18.5V22" fill="none" stroke="#989d9e" strokeWidth="1.45" strokeLinecap="round" />
        <path d="M-6 20V22M6 20V22" stroke="#d4d7d6" strokeWidth=".38" strokeLinecap="round" />
      </g>
    ),
  };
}

function renderPositionalServoArt(ctx: DeviceArtContext): RenderedDeviceArt {
  const angle = clamp(
    Number(ctx.isRunning ? ctx.simOutput?.servoAngle ?? getDeviceProp(ctx.device, ctx.part, 'angle', 90) : getDeviceProp(ctx.device, ctx.part, 'angle', 90)),
    0,
    180
  );
  const hornAngle = angle - 90;
  const hornPivotX = -0.09;
  const hornPivotY = -8.34;
  const svgTransform = 'translate(-36.45 -61.4) scale(0.18 0.14)';
  return {
    bounds: { minX: -17, minY: -52, maxX: 17, maxY: 32 },
    selectionOutline: <rect x="-17" y="-52" width="34" height="84" rx="2" fill="none" stroke="#3b8ed7" strokeWidth="1.5" />,
    element: (
      <g>
        <g transform={svgTransform}>
          <image href="/art/positional-servo.svg" x="110" y="72" width="184" height="590" preserveAspectRatio="none" pointerEvents="none" />
        </g>
        <g transform={`translate(${hornPivotX} ${hornPivotY})`}>
          <g
            style={{
              transform: `rotate(${hornAngle}deg)`,
              transformBox: 'view-box',
              transformOrigin: '0px 0px',
              transition: ctx.isRunning ? 'transform 240ms cubic-bezier(0.22, 1, 0.36, 1)' : undefined,
            }}
          >
            <g transform={`translate(${-hornPivotX} ${-hornPivotY})`}>
              <g transform={svgTransform}>
                <image href="/art/positional-servo-horn.svg" x="110" y="72" width="184" height="590" preserveAspectRatio="none" pointerEvents="none" />
              </g>
            </g>
          </g>
        </g>
      </g>
    ),
  };
}

function renderDcMotorArt(ctx: DeviceArtContext): RenderedDeviceArt {
  const rpm = ctx.isRunning ? ctx.simOutput?.motorRpm ?? 0 : 0;
  const spinning = Math.abs(rpm) > 1;
  const dirText = rpm > 1 ? 'CW' : rpm < -1 ? 'CCW' : '';
  const uid = makeSvgUid(ctx);
  const canGradId = `mot-can-${uid}`;
  const shaftGradId = `mot-shaft-${uid}`;

  return {
    bounds: { minX: -32, minY: -24, maxX: 44, maxY: 26 },
    sparkAnchor: { x: 5, y: -2 },
    selectionOutline: (
      <g fill="#3b8ed7" stroke="#3b8ed7" strokeWidth={3} strokeLinejoin="round">
        <rect x={-21} y={-17} width={8} height={34} rx={2.5} />
        <rect x={-14} y={-20} width={38} height={40} rx={4.5} />
        <rect x={24} y={-10} width={5.5} height={20} rx={1.5} />
        <rect x={29.5} y={-5.5} width={2.5} height={11} rx={0.8} />
        <rect x={32} y={-3} width={10} height={6} rx={1.2} />
      </g>
    ),
    element: (
      <g>
        <defs>
          <linearGradient id={canGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#d0d6dd" />
            <stop offset="22%" stopColor="#ebeff3" />
            <stop offset="58%" stopColor="#bfc6cf" />
            <stop offset="100%" stopColor="#8d96a1" />
          </linearGradient>
          <linearGradient id={shaftGradId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#e5e9ee" />
            <stop offset="50%" stopColor="#c5ccd4" />
            <stop offset="100%" stopColor="#87909b" />
          </linearGradient>
        </defs>

        {/* Insulated terminal wires ending at (-30, -10) and (-30, 10) */}
        <line x1={-30} y1={-10} x2={-20} y2={-10} stroke="#af1c1c" strokeWidth={2.4} strokeLinecap="round" />
        <line x1={-30} y1={10} x2={-20} y2={10} stroke="#2f3338" strokeWidth={2.4} strokeLinecap="round" />

        {/* Dark nylon rear endbell + copper terminal tabs */}
        <rect x={-21} y={-17} width={8} height={34} rx={2.5} fill="#363b42" />
        <rect x={-22.4} y={-11.8} width={3.6} height={3.6} rx={0.6} fill="#c49448" />
        <rect x={-22.4} y={8.2} width={3.6} height={3.6} rx={0.6} fill="#c49448" />

        {/* Cylindrical brushed steel motor can */}
        <rect x={-14} y={-20} width={38} height={40} rx={4.5} fill={`url(#${canGradId})`} stroke="#a0a8b2" strokeWidth={0.65} />
        <line x1={-8} y1={-19.5} x2={-8} y2={19.5} stroke="#9ca4ae" strokeWidth={0.75} />
        <line x1={18} y1={-19.5} x2={18} y2={19.5} stroke="#9ca4ae" strokeWidth={0.75} />

        {/* Machined front boss, sintered bronze bushing & steel shaft */}
        <rect x={24} y={-10} width={5.5} height={20} rx={1.5} fill="#9ca4ae" />
        <rect x={29.5} y={-5.5} width={2.5} height={11} rx={0.8} fill="#c49448" />
        <rect x={32} y={-3} width={10} height={6} rx={1.2} fill={`url(#${shaftGradId})`} />

        {/* Recessed rotor inspection window */}
        <g transform="translate(5, -2)">
          <circle r={9.5} fill="#252930" stroke="#98a0aa" strokeWidth={0.8} />
          <g className={spinning ? (rpm > 0 ? 'cb-spin-cw' : 'cb-spin-ccw') : ''}>
            <line x1={-6.5} y1={0} x2={6.5} y2={0} stroke={spinning ? '#d49b38' : '#7f8791'} strokeWidth={2.2} strokeLinecap="round" />
            <line x1={0} y1={-6.5} x2={0} y2={6.5} stroke={spinning ? '#d49b38' : '#7f8791'} strokeWidth={2.2} strokeLinecap="round" />
            <circle cx={0} cy={-4.6} r={1.3} fill="#e2e8f0" />
          </g>
          <circle r={2.4} fill="#cfd5dd" />
        </g>

        {/* Integrated stamped nameplate badge inside housing */}
        <rect x={-5.5} y={10.2} width={21} height={6.6} rx={1.2} fill="#3c4148" />
        <text x={5} y={15} textAnchor="middle" fontSize={4.2} fontWeight={700} fill="#dce3eb" fontFamily="JetBrains Mono, monospace">
          {spinning ? `${Math.round(Math.abs(rpm))} ${dirText}` : 'DC 12V'}
        </text>
      </g>
    ),
  };
}

function renderMultimeterArt(ctx: DeviceArtContext): RenderedDeviceArt {
  const rawMode = getDeviceProp(ctx.device, ctx.part, 'mode', 'V');
  const mode: MultimeterMode =
    rawMode === 'A' || rawMode === 'Ω' || rawMode === 'V' ? rawMode : 'V';
  const val = ctx.isRunning && ctx.simOutput?.meterValue !== undefined ? ctx.simOutput.meterValue : 0;
  const unit = ctx.isRunning && ctx.simOutput?.meterUnit ? ctx.simOutput.meterUnit : mode;
  const interactive = Boolean(ctx.onInteractiveAction);

  let displayReading = `${val.toFixed(2)} ${unit}`;
  if (mode === 'Ω' && ctx.isRunning) {
    if (val >= 999990) {
      displayReading = 'OL Ω';
    } else if (val >= 1000) {
      displayReading = `${(val / 1000).toFixed(2)} kΩ`;
    }
  }
  const modeBadge = mode === 'Ω' ? 'OHM' : `DC ${mode}`;

  return {
    bounds: { minX: -36, minY: -44, maxX: 36, maxY: 42 },
    selectionOutline: (
      <rect
        x={-34}
        y={-42}
        width={68}
        height={74}
        rx={7}
        fill="#3b8ed7"
        stroke="#3b8ed7"
        strokeWidth={3.5}
        strokeLinejoin="round"
      />
    ),
    element: (
      <g>
        {/* Amber-mustard instrument boot (matches Tinkercad / Fluke palette) */}
        <rect x={-34} y={-42} width={68} height={74} rx={7} fill="#e4a91a" stroke="#c89010" strokeWidth={0.8} />
        {/* Charcoal faceplate */}
        <rect x={-29.5} y={-37.5} width={59} height={65} rx={4.5} fill="#2d3239" />

        {/* Recessed LCD screen matching Power Supply LCD finish */}
        <rect x={-25} y={-33} width={50} height={20} rx={2} fill="#4e5251" />
        <rect
          className="cb-lcd-screen"
          x={-23.5}
          y={-31.5}
          width={47}
          height={17}
          rx={1.2}
          fill={ctx.isRunning ? '#dae5e9' : '#cfd7dd'}
        />
        <text
          className="cb-lcd-ink"
          x={-21.5}
          y={-26}
          fontSize={3.6}
          fontWeight={700}
          fill={ctx.isRunning ? '#4e5251' : '#6b7280'}
          fontFamily="Inter, sans-serif"
        >
          {modeBadge}
        </text>
        <text
          className="cb-lcd-ink"
          x={21.5}
          y={-17.2}
          textAnchor="end"
          fontSize={8.2}
          fontWeight={700}
          fill={ctx.isRunning ? '#27272a' : '#6b7280'}
          fontFamily="JetBrains Mono, monospace"
        >
          {displayReading}
        </text>

        {/* Interactive rotary range selector & clickable V / Ω / A stops */}
        <MultimeterModeDial
          mode={mode}
          interactive={interactive}
          onChange={(nextMode) =>
            ctx.onInteractiveAction?.('setProp', { key: 'mode', value: nextMode, record: true })
          }
        />

        {/* Shrouded binding jacks + leads ending at (-10, 40) and (10, 40) */}
        <line x1={-10} y1={22} x2={-10} y2={40} stroke="#af1c1c" strokeWidth={2.2} strokeLinecap="round" />
        <line x1={10} y1={22} x2={10} y2={40} stroke="#2f3338" strokeWidth={2.2} strokeLinecap="round" />
        <circle cx={-10} cy={20.5} r={4.8} fill="#af1c1c" />
        <circle cx={-10} cy={20.5} r={2} fill="#26292e" />
        <circle cx={10} cy={20.5} r={4.8} fill="#3c4046" />
        <circle cx={10} cy={20.5} r={2} fill="#202327" />
      </g>
    ),
  };
}

function renderFallbackDevice(ctx: DeviceArtContext): RenderedDeviceArt {
  const pins = ctx.device.pins ?? [];
  const xs = pins.map((p) => p.x);
  const ys = pins.map((p) => p.y);
  const bodyHalfW = Math.max(20, Math.min(48, (Math.max(0, ...xs) - Math.min(0, ...xs)) * 0.45 + 12));
  const bodyHalfH = Math.max(14, Math.min(36, (Math.max(0, ...ys) - Math.min(0, ...ys)) * 0.45 + 10));

  const minX = Math.min(-bodyHalfW - 6, ...xs.map((x) => x - 4));
  const maxX = Math.max(bodyHalfW + 6, ...xs.map((x) => x + 4));
  const minY = Math.min(-bodyHalfH - 6, ...ys.map((y) => y - 4));
  const maxY = Math.max(bodyHalfH + 6, ...ys.map((y) => y + 4));

  return {
    bounds: { minX, minY, maxX, maxY },
    element: (
      <g>
        {pins.map((pin) => {
          const anchorX = clamp(pin.x, -bodyHalfW, bodyHalfW);
          const anchorY = clamp(pin.y, -bodyHalfH, bodyHalfH);
          return (
            <line
              key={pin.id}
              x1={anchorX}
              y1={anchorY}
              x2={pin.x}
              y2={pin.y}
              stroke="#94a3b8"
              strokeWidth={2}
              strokeLinecap="round"
            />
          );
        })}
        <rect
          x={-bodyHalfW}
          y={-bodyHalfH}
          width={bodyHalfW * 2}
          height={bodyHalfH * 2}
          rx={5}
          fill="#334155"
          stroke="#64748b"
          strokeWidth={1.6}
        />
        <text
          x={0}
          y={3}
          textAnchor="middle"
          fontSize={8.5}
          fontWeight={700}
          fill="#f8fafc"
          fontFamily="JetBrains Mono, monospace"
        >
          {ctx.device.refPrefix || ctx.device.id}
        </text>
      </g>
    ),
  };
}

type LogicGateKind =
  | 'and'
  | 'or'
  | 'not'
  | 'nand'
  | 'nor'
  | 'xor'
  | 'xnor'
  | 'buffer';

const LOGIC_GATE_META: Record<
  LogicGateKind,
  { badge: string; singleInput?: boolean; inverted?: boolean }
> = {
  and: { badge: 'AND' },
  or: { badge: 'OR' },
  not: { badge: 'NOT', singleInput: true, inverted: true },
  nand: { badge: 'NAND', inverted: true },
  nor: { badge: 'NOR', inverted: true },
  xor: { badge: 'XOR' },
  xnor: { badge: 'XNOR', inverted: true },
  buffer: { badge: 'BUF', singleInput: true },
};

function renderLogicGateSymbolPath(
  kind: LogicGateKind,
  bodyFill: string
): React.ReactNode {
  switch (kind) {
    case 'and':
    case 'nand':
      return (
        <path
          d="M -9.5 -8.5 L 0 -8.5 A 8.5 8.5 0 0 1 0 8.5 L -9.5 8.5 Z"
          fill={bodyFill}
          strokeWidth={1.4}
          strokeLinejoin="round"
        />
      );
    case 'or':
    case 'nor':
      return (
        <path
          d="M -10 -8.5 Q -5.5 0 -10 8.5 Q 1.5 8.5 9.5 0 Q 1.5 -8.5 -10 -8.5 Z"
          fill={bodyFill}
          strokeWidth={1.4}
          strokeLinejoin="round"
        />
      );
    case 'xor':
    case 'xnor':
      return (
        <g>
          <path
            d="M -12.5 -8.5 Q -8 0 -12.5 8.5"
            fill="none"
            strokeWidth={1.35}
            strokeLinecap="round"
          />
          <path
            d="M -8.5 -8.5 Q -4 0 -8.5 8.5 Q 2.5 8.5 10 0 Q 2.5 -8.5 -8.5 -8.5 Z"
            fill={bodyFill}
            strokeWidth={1.4}
            strokeLinejoin="round"
          />
        </g>
      );
    case 'not':
    case 'buffer':
      return (
        <path
          d="M -8.5 -8 L -8.5 8 L 7.5 0 Z"
          fill={bodyFill}
          strokeWidth={1.4}
          strokeLinejoin="round"
        />
      );
  }
}

function renderLogicGateArt(
  kind: LogicGateKind,
  ctx: DeviceArtContext
): RenderedDeviceArt {
  const meta = LOGIC_GATE_META[kind];
  const uid = makeSvgUid(ctx);
  const bodyGradId = `gate-body-${uid}`;
  const isRunning = Boolean(ctx.isRunning);
  const sim = ctx.simOutput;
  const outHigh = Boolean(isRunning && sim?.logicOutput);
  const overcurrent = Boolean(isRunning && sim?.overcurrent);
  const aHigh = Boolean(isRunning && sim?.logicInputs?.[meta.singleInput ? 'in' : 'a']);
  const bHigh = Boolean(isRunning && !meta.singleInput && sim?.logicInputs?.b);

  const symbolStroke = overcurrent
    ? '#b42318'
    : outHigh
      ? '#166534'
      : '#18181b';
  const symbolFill = overcurrent
    ? '#fee2e2'
    : outHigh
      ? '#dcfce7'
      : '#ffffff';

  const bubbleX =
    kind === 'nand'
      ? 10.6
      : kind === 'nor' || kind === 'xnor'
        ? 11.8
        : kind === 'not'
          ? 9.6
          : 0;

  return {
    bounds: { minX: -32, minY: -20, maxX: 32, maxY: 20 },
    sparkAnchor: { x: 0, y: 0 },
    selectionOutline: (
      <rect
        x={-21}
        y={-18}
        width={42}
        height={36}
        rx={3.5}
        fill="#1e5a8a"
        stroke="#1e5a8a"
        strokeWidth={2.8}
        strokeLinejoin="round"
      />
    ),
    element: (
      <g>
        <defs>
          <linearGradient id={bodyGradId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#e6e9ee" />
            <stop offset="65%" stopColor="#d3d8e0" />
            <stop offset="100%" stopColor="#bcc3cd" />
          </linearGradient>
        </defs>

        {/* Tinned terminal leads with stamped collars ending at exact 10px grid pins */}
        {meta.singleInput ? (
          <g>
            <line x1={-30} y1={0} x2={-21} y2={0} stroke="#8f97a0" strokeWidth={2.2} strokeLinecap="round" />
            <line x1={-29.5} y1={-0.35} x2={-21.5} y2={-0.35} stroke="#c8ced6" strokeWidth={0.65} strokeLinecap="round" />
            <rect x={-23} y={-2} width={2} height={4} rx={0.4} fill="#9ca4ae" />
          </g>
        ) : (
          <g>
            <line x1={-30} y1={-10} x2={-21} y2={-10} stroke="#8f97a0" strokeWidth={2.2} strokeLinecap="round" />
            <line x1={-29.5} y1={-10.35} x2={-21.5} y2={-10.35} stroke="#c8ced6" strokeWidth={0.65} strokeLinecap="round" />
            <rect x={-23} y={-12} width={2} height={4} rx={0.4} fill="#9ca4ae" />
            <line x1={-30} y1={10} x2={-21} y2={10} stroke="#8f97a0" strokeWidth={2.2} strokeLinecap="round" />
            <line x1={-29.5} y1={9.65} x2={-21.5} y2={9.65} stroke="#c8ced6" strokeWidth={0.65} strokeLinecap="round" />
            <rect x={-23} y={8} width={2} height={4} rx={0.4} fill="#9ca4ae" />
          </g>
        )}
        <line x1={21} y1={0} x2={30} y2={0} stroke="#8f97a0" strokeWidth={2.2} strokeLinecap="round" />
        <line x1={21.5} y1={-0.35} x2={29.5} y2={-0.35} stroke="#c8ced6" strokeWidth={0.65} strokeLinecap="round" />
        <rect x={21} y={-2} width={2} height={4} rx={0.4} fill="#9ca4ae" />

        {/* Brushed aluminum / light engineering module housing matching Switch & PowerSupply */}
        <rect
          x={-21}
          y={-18}
          width={42}
          height={36}
          rx={3.5}
          fill={`url(#${bodyGradId})`}
          stroke={overcurrent ? '#b42318' : '#a7afb9'}
          strokeWidth={overcurrent ? 1.4 : 0.8}
        />

        {/* Recessed clean drafting-paper faceplate */}
        <rect
          x={-18}
          y={-15}
          width={36}
          height={30}
          rx={2}
          fill="#fafafa"
          stroke="#cbd5e1"
          strokeWidth={0.65}
        />

        {/* Crisp IEEE gate symbol in Cirkit ink / sim-green */}
        <g transform="translate(0, -2.5)" stroke={symbolStroke}>
          {meta.singleInput ? (
            <line x1={-15} y1={0} x2={-8.5} y2={0} strokeWidth={1.2} />
          ) : (
            <>
              <line
                x1={-15}
                y1={-4.5}
                x2={kind === 'xor' || kind === 'xnor' ? -10.5 : -9}
                y2={-4.5}
                strokeWidth={1.2}
              />
              <line
                x1={-15}
                y1={4.5}
                x2={kind === 'xor' || kind === 'xnor' ? -10.5 : -9}
                y2={4.5}
                strokeWidth={1.2}
              />
            </>
          )}
          {renderLogicGateSymbolPath(kind, symbolFill)}
          {meta.inverted && (
            <circle cx={bubbleX} cy={0} r={1.9} fill={symbolFill} strokeWidth={1.3} />
          )}
          <line
            x1={meta.inverted ? bubbleX + 2 : kind === 'and' || kind === 'buffer' ? 9 : 10}
            y1={0}
            x2={15}
            y2={0}
            strokeWidth={1.2}
          />
        </g>

        {/* Monospace silkscreen gate name */}
        <text
          x={0}
          y={12.4}
          textAnchor="middle"
          fontSize={4.8}
          fontWeight={700}
          letterSpacing={0.4}
          fill={overcurrent ? '#b42318' : outHigh ? '#166534' : '#4e5251'}
          fontFamily="JetBrains Mono, monospace"
        >
          {meta.badge}
        </text>

        {/* Subtle pin logic-state indicator dots */}
        {meta.singleInput ? (
          <circle
            cx={-16}
            cy={0}
            r={1.35}
            fill={isRunning ? (aHigh ? '#16a34a' : '#cbd5e1') : '#cbd5e1'}
            stroke={isRunning && aHigh ? '#166534' : '#94a3b8'}
            strokeWidth={0.45}
          />
        ) : (
          <>
            <circle
              cx={-16}
              cy={-9.5}
              r={1.35}
              fill={isRunning ? (aHigh ? '#16a34a' : '#cbd5e1') : '#cbd5e1'}
              stroke={isRunning && aHigh ? '#166534' : '#94a3b8'}
              strokeWidth={0.45}
            />
            <circle
              cx={-16}
              cy={9.5}
              r={1.35}
              fill={isRunning ? (bHigh ? '#16a34a' : '#cbd5e1') : '#cbd5e1'}
              stroke={isRunning && bHigh ? '#166534' : '#94a3b8'}
              strokeWidth={0.45}
            />
          </>
        )}
        <circle
          cx={16}
          cy={0}
          r={1.5}
          fill={
            overcurrent
              ? '#b42318'
              : isRunning
                ? outHigh
                  ? '#16a34a'
                  : '#cbd5e1'
                : '#cbd5e1'
          }
          stroke={
            overcurrent
              ? '#912018'
              : isRunning && outHigh
                ? '#166534'
                : '#94a3b8'
          }
          strokeWidth={0.45}
        />
      </g>
    ),
  };
}

function renderArduinoUnoArt(ctx: DeviceArtContext): RenderedDeviceArt {
  const usbPowered = getDeviceProp(ctx.device, ctx.part, 'usbPowered', true);
  const sim = ctx.simOutput;
  const powered = Boolean(ctx.isRunning && (sim?.mcuPowered ?? usbPowered));
  const ledDuty = ctx.isRunning ? clamp(sim?.mcuLedBrightness ?? 0, 0, 1) : 0;
  const txActive = Boolean(ctx.isRunning && sim?.mcuTxActive);
  const rxActive = Boolean(ctx.isRunning && sim?.mcuRxActive);
  const overcurrent = Boolean(ctx.isRunning && sim?.overcurrent);
  const interactive = Boolean(ctx.onInteractiveAction);

  const topLeftPins = [
    { x: -60, label: 'AREF' },
    { x: -50, label: 'GND' },
    { x: -40, label: '13' },
    { x: -30, label: '12' },
    { x: -20, label: '~11' },
    { x: -10, label: '~10' },
    { x: 0, label: '~9' },
    { x: 10, label: '8' },
  ];
  const topRightPins = [
    { x: 30, label: '7' },
    { x: 40, label: '~6' },
    { x: 50, label: '~5' },
    { x: 60, label: '4' },
    { x: 70, label: '~3' },
    { x: 80, label: '2' },
    { x: 90, label: 'TX1' },
    { x: 100, label: 'RX0' },
  ];
  const powerPins = [
    { x: -20, label: 'IORF' },
    { x: -10, label: 'RST' },
    { x: 0, label: '3V3' },
    { x: 10, label: '5V' },
    { x: 20, label: 'GND' },
    { x: 30, label: 'GND' },
    { x: 40, label: 'VIN' },
  ];
  const analogPins = [
    { x: 60, label: 'A0' },
    { x: 70, label: 'A1' },
    { x: 80, label: 'A2' },
    { x: 90, label: 'A3' },
    { x: 100, label: 'A4' },
    { x: 110, label: 'A5' },
  ];

  const pcbPath =
    'M -122 -90 L 118 -90 L 126 -82 L 126 -24 L 129 -20 L 129 66 L 122 73 L 122 90 L -122 90 Z';

  return {
    bounds: { minX: -136, minY: -94, maxX: 132, maxY: 94 },
    sparkAnchor: { x: 0, y: 0 },
    selectionOutline: (
      <path
        d={pcbPath}
        fill="#3b8ed7"
        stroke="#3b8ed7"
        strokeWidth={3.2}
        strokeLinejoin="round"
      />
    ),
    element: (
      <g>
        {/* Teal-blue Arduino Uno R3 PCB */}
        <path
          d={pcbPath}
          fill="#0b7a8e"
          stroke={overcurrent ? '#b42318' : '#085968'}
          strokeWidth={overcurrent ? 1.8 : 1.1}
          strokeLinejoin="round"
        />
        <path
          d="M -118 -86 L 116 -86 L 122 -80 L 122 68 L 118 86 L -118 86 Z"
          fill="none"
          stroke="#1394aa"
          strokeWidth={0.6}
          opacity={0.55}
        />

        {/* Mounting holes */}
        {[
          { cx: -78, cy: -80 },
          { cx: 112, cy: -22 },
          { cx: 112, cy: 58 },
          { cx: -75, cy: 78 },
        ].map((h, i) => (
          <g key={i}>
            <circle cx={h.cx} cy={h.cy} r={4.8} fill="#d4af37" opacity={0.85} />
            <circle cx={h.cx} cy={h.cy} r={2.8} fill="#f4f4f5" />
          </g>
        ))}

        {/* USB-B connector (left) */}
        <rect
          x={-134}
          y={-56}
          width={42}
          height={34}
          rx={2}
          fill="#cfd5dc"
          stroke="#7b8490"
          strokeWidth={1}
        />
        <rect x={-134} y={-52} width={6} height={26} fill="#9aa3ae" />
        <line x1={-124} y1={-48} x2={-96} y2={-48} stroke="#eef2f6" strokeWidth={1.2} />

        {/* DC Barrel Jack (bottom-left) */}
        <rect
          x={-132}
          y={44}
          width={40}
          height={28}
          rx={2}
          fill="#26292d"
          stroke="#111315"
          strokeWidth={1}
        />
        <rect x={-134} y={48} width={6} height={20} rx={1} fill="#3c4047" />
        <rect x={-106} y={48} width={8} height={20} fill="#181a1d" />

        {/* Interactive Reset tactile button (top-left) */}
        <g
          style={{ cursor: interactive ? 'pointer' : 'default' }}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            if (!ctx.onInteractiveAction) return;
            e.stopPropagation();
            playSfx('pushButton');
            ctx.onInteractiveAction('resetMcu');
          }}
        >
          <title>Reset Arduino Uno MCU</title>
          <rect
            x={-114}
            y={-82}
            width={22}
            height={18}
            rx={2}
            fill="#d7dce2"
            stroke="#7b8490"
            strokeWidth={0.8}
          />
          <circle cx={-103} cy={-73} r={5.2} fill="#f8fafc" stroke="#94a3b8" strokeWidth={0.8} />
          <text
            x={-103}
            y={-58}
            textAnchor="middle"
            fontSize={4.2}
            fontWeight={700}
            fill="#e2f4f7"
            fontFamily="Inter, sans-serif"
          >
            RESET
          </text>
        </g>

        {/* ATmega16U2 USB interface IC & 16MHz crystal */}
        <rect
          x={-84}
          y={-42}
          width={18}
          height={18}
          rx={1.5}
          fill="#22252a"
          stroke="#4b5563"
          strokeWidth={0.7}
        />
        <rect
          x={-72}
          y={-8}
          width={26}
          height={10}
          rx={5}
          fill="#d1d5db"
          stroke="#9ca3af"
          strokeWidth={0.8}
        />

        {/* Voltage regulator + electrolytic caps */}
        <rect x={-104} y={14} width={14} height={18} rx={1} fill="#25282c" />
        <rect x={-108} y={18} width={4} height={10} fill="#b8bec6" />
        <circle cx={-66} cy={56} r={9.5} fill="#d1d5db" stroke="#64748b" strokeWidth={0.8} />
        <path d="M -73 50 A 9 9 0 0 1 -59 50 Z" fill="#334155" />
        <circle cx={-44} cy={56} r={9.5} fill="#d1d5db" stroke="#64748b" strokeWidth={0.8} />
        <path d="M -51 50 A 9 9 0 0 1 -37 50 Z" fill="#334155" />

        {/* ATmega328P DIP-28 Microcontroller */}
        <g>
          <rect
            x={-16}
            y={26}
            width={116}
            height={34}
            rx={2}
            fill="#1e2024"
            stroke="#3f444d"
            strokeWidth={0.8}
          />
          <rect
            x={-12}
            y={30}
            width={108}
            height={26}
            rx={1}
            fill="#2b2f36"
          />
          <path d="M -12 39 A 4 4 0 0 1 -12 47 Z" fill="#181a1d" />
          {Array.from({ length: 14 }).map((_, idx) => {
            const px = -8 + idx * 7.8;
            return (
              <g key={idx}>
                <rect x={px} y={23} width={3.2} height={4} fill="#b8c0ca" />
                <rect x={px} y={59} width={3.2} height={4} fill="#b8c0ca" />
              </g>
            );
          })}
          <text
            x={42}
            y={45}
            textAnchor="middle"
            fontSize={6.2}
            fontWeight={600}
            fill="#9ca3af"
            fontFamily="JetBrains Mono, monospace"
          >
            ATMEGA328P-PU
          </text>
        </g>

        {/* Arduino UNO R3 Silkscreen */}
        <g fill="#ffffff">
          <circle cx={14} cy={-30} r={9} fill="none" stroke="#ffffff" strokeWidth={2.2} />
          <circle cx={34} cy={-30} r={9} fill="none" stroke="#ffffff" strokeWidth={2.2} />
          <line x1={10.5} y1={-30} x2={17.5} y2={-30} stroke="#ffffff" strokeWidth={1.8} />
          <line x1={30.5} y1={-30} x2={37.5} y2={-30} stroke="#ffffff" strokeWidth={1.8} />
          <line x1={34} y1={-33.5} x2={34} y2={-26.5} stroke="#ffffff" strokeWidth={1.8} />
          <text
            x={24}
            y={-10}
            textAnchor="middle"
            fontSize={10}
            fontWeight={800}
            letterSpacing={1.2}
            fontFamily="Inter, sans-serif"
          >
            ARDUINO
          </text>
          <rect x={-10} y={-4} width={42} height={14} rx={2} fill="#ffffff" />
          <text
            x={11}
            y={6.2}
            textAnchor="middle"
            fontSize={9}
            fontWeight={800}
            fill="#0b7a8e"
            fontFamily="Inter, sans-serif"
          >
            UNO
          </text>
          <rect x={35} y={-4} width={22} height={14} rx={2} fill="none" stroke="#ffffff" strokeWidth={1.3} />
          <text
            x={46}
            y={6.2}
            textAnchor="middle"
            fontSize={8.5}
            fontWeight={700}
            fill="#ffffff"
            fontFamily="Inter, sans-serif"
          >
            R3
          </text>
        </g>

        {/* Status SMD LEDs: ON (green), L/D13 (amber), TX (amber), RX (amber) */}
        <g>
          {/* ON LED */}
          <rect x={78} y={-42} width={10} height={6} rx={1} fill="#e2e8f0" stroke="#64748b" strokeWidth={0.5} />
          <rect
            x={80}
            y={-41}
            width={6}
            height={4}
            rx={0.6}
            fill={powered ? '#22c55e' : '#94a3b8'}
          />
          {powered && (
            <circle cx={83} cy={-39} r={7} fill="#22c55e" fillOpacity={0.28} />
          )}
          <text x={93} y={-37} fontSize={5} fontWeight={700} fill="#ffffff" fontFamily="Inter, sans-serif">
            ON
          </text>

          {/* L (Pin 13) LED */}
          <rect x={-52} y={-48} width={10} height={6} rx={1} fill="#e2e8f0" stroke="#64748b" strokeWidth={0.5} />
          <rect
            x={-50}
            y={-47}
            width={6}
            height={4}
            rx={0.6}
            fill={ledDuty > 0.02 ? '#f59e0b' : '#94a3b8'}
            fillOpacity={ledDuty > 0.02 ? 0.35 + ledDuty * 0.65 : 1}
          />
          {ledDuty > 0.02 && (
            <circle cx={-47} cy={-45} r={7 + ledDuty * 3} fill="#f59e0b" fillOpacity={0.2 + ledDuty * 0.35} />
          )}
          <text x={-57} y={-43} textAnchor="end" fontSize={5} fontWeight={700} fill="#ffffff" fontFamily="Inter, sans-serif">
            L
          </text>

          {/* TX LED */}
          <rect x={-52} y={-36} width={10} height={6} rx={1} fill="#e2e8f0" stroke="#64748b" strokeWidth={0.5} />
          <rect
            x={-50}
            y={-35}
            width={6}
            height={4}
            rx={0.6}
            fill={txActive ? '#f59e0b' : '#94a3b8'}
          />
          {txActive && <circle cx={-47} cy={-33} r={6} fill="#f59e0b" fillOpacity={0.35} />}
          <text x={-57} y={-31} textAnchor="end" fontSize={5} fontWeight={700} fill="#ffffff" fontFamily="Inter, sans-serif">
            TX
          </text>

          {/* RX LED */}
          <rect x={-52} y={-24} width={10} height={6} rx={1} fill="#e2e8f0" stroke="#64748b" strokeWidth={0.5} />
          <rect
            x={-50}
            y={-23}
            width={6}
            height={4}
            rx={0.6}
            fill={rxActive ? '#f59e0b' : '#94a3b8'}
          />
          {rxActive && <circle cx={-47} cy={-21} r={6} fill="#f59e0b" fillOpacity={0.35} />}
          <text x={-57} y={-19} textAnchor="end" fontSize={5} fontWeight={700} fill="#ffffff" fontFamily="Inter, sans-serif">
            RX
          </text>
        </g>

        {/* ICSP 2x3 pin header */}
        <rect x={100} y={-10} width={16} height={24} rx={1.5} fill="#1f2328" />
        {[0, 1].map((col) =>
          [0, 1, 2].map((row) => (
            <circle
              key={`icsp-${col}-${row}`}
              cx={104.5 + col * 7}
              cy={-4 + row * 6}
              r={1.6}
              fill="#d4af37"
            />
          ))
        )}

        {/* Top digital headers (AREF..D8, D7..D0) */}
        <rect x={-66} y={-90} width={82} height={10} rx={1} fill="#1a1d21" />
        <rect x={24} y={-90} width={82} height={10} rx={1} fill="#1a1d21" />
        {[...topLeftPins, ...topRightPins].map((p) => (
          <g key={p.label}>
            <rect x={p.x - 2.6} y={-87.6} width={5.2} height={5.2} rx={0.6} fill="#0b0d0f" stroke="#4b5563" strokeWidth={0.4} />
            <text
              x={p.x}
              y={-72}
              textAnchor="end"
              fontSize={5}
              fontWeight={600}
              fill="#eef7f9"
              fontFamily="JetBrains Mono, monospace"
              transform={`rotate(-90 ${p.x} -72)`}
            >
              {p.label}
            </text>
          </g>
        ))}
        <text x={20} y={-60} textAnchor="middle" fontSize={4.8} fontWeight={700} fill="#cbe8ee" fontFamily="Inter, sans-serif">
          DIGITAL (PWM ~)
        </text>

        {/* Bottom Power & Analog In headers */}
        <rect x={-26} y={80} width={72} height={10} rx={1} fill="#1a1d21" />
        <rect x={54} y={80} width={62} height={10} rx={1} fill="#1a1d21" />
        {[...powerPins, ...analogPins].map((p) => (
          <g key={`${p.x}-${p.label}`}>
            <rect x={p.x - 2.6} y={82.4} width={5.2} height={5.2} rx={0.6} fill="#0b0d0f" stroke="#4b5563" strokeWidth={0.4} />
            <text
              x={p.x}
              y={77}
              textAnchor="start"
              fontSize={5}
              fontWeight={600}
              fill="#eef7f9"
              fontFamily="JetBrains Mono, monospace"
              transform={`rotate(-90 ${p.x} 77)`}
            >
              {p.label}
            </text>
          </g>
        ))}
        <text x={10} y={65} textAnchor="middle" fontSize={4.5} fontWeight={700} fill="#cbe8ee" fontFamily="Inter, sans-serif">
          POWER
        </text>
        <text x={85} y={65} textAnchor="middle" fontSize={4.5} fontWeight={700} fill="#cbe8ee" fontFamily="Inter, sans-serif">
          ANALOG IN
        </text>
      </g>
    ),
  };
}

const BREADBOARD_THEMES: Record<
  BreadboardColor,
  {
    body: string;
    bodyOpacity?: number;
    border: string;
    bevel: string;
    groove: string;
    ravine: string;
    ravineStroke: string;
    holeFill: string;
    holeStroke: string;
    labelInk: string;
    negStripe: string;
    posStripe: string;
    railLineOpacity: number;
  }
> = {
  white: {
    body: '#e5e6e8',
    border: '#c2c4c7',
    bevel: '#d4d6d9',
    groove: '#c5c7ca',
    ravine: '#d2d4d6',
    ravineStroke: '#bfc1c4',
    holeFill: '#242527',
    holeStroke: '#a7a9ac',
    labelInk: '#3f3f46',
    negStripe: '#27272a',
    posStripe: '#b91c1c',
    railLineOpacity: 0.95,
  },
  translucent: {
    body: '#edf2f7',
    bodyOpacity: 0.86,
    border: '#cbd5e1',
    bevel: '#dbe3ec',
    groove: '#cbd5e1',
    ravine: '#dde5ee',
    ravineStroke: '#cbd5e1',
    holeFill: '#1e293b',
    holeStroke: '#94a3b8',
    labelInk: '#475569',
    negStripe: '#1e293b',
    posStripe: '#dc2626',
    railLineOpacity: 0.85,
  },
  blue: {
    body: '#dbeafe',
    border: '#60a5fa',
    bevel: '#bfdbfe',
    groove: '#93c5fd',
    ravine: '#bfdbfe',
    ravineStroke: '#93c5fd',
    holeFill: '#0f172a',
    holeStroke: '#60a5fa',
    labelInk: '#1e40af',
    negStripe: '#1e3a8a',
    posStripe: '#dc2626',
    railLineOpacity: 0.92,
  },
  black: {
    body: '#24272d',
    border: '#3f4450',
    bevel: '#1a1d22',
    groove: '#383d47',
    ravine: '#17191e',
    ravineStroke: '#383d47',
    holeFill: '#090a0d',
    holeStroke: '#525866',
    labelInk: '#a1a1aa',
    negStripe: '#60a5fa',
    posStripe: '#ef4444',
    railLineOpacity: 0.95,
  },
};

function nextRailVoltageOption(curr: string): string {
  if (curr === '5') return '3.3';
  if (curr === '3.3') return '0';
  return '5';
}

function formatRailBadge(v: number): string {
  if (v === 0) return 'OFF';
  return Number.isInteger(v) ? `${v}V` : `${v.toFixed(1)}V`;
}

function renderMb102VoltageJumper(params: {
  x: number;
  y: number;
  label: string;
  valueStr: string;
  voltage: number;
  interactive: boolean;
  dataAttr: 'data-bb-top-rail-btn' | 'data-bb-bot-rail-btn';
  title: string;
  onSelect: () => void;
}) {
  const { x, y, label, valueStr, voltage, interactive, dataAttr, title, onSelect } = params;
  const is5V = valueStr === '5';
  const is3V3 = valueStr === '3.3';
  const isOff = !is5V && !is3V3;

  const pinXs = [x + 5.5, x + 13.5, x + 21.5];
  const shuntX = is5V ? x + 2.5 : is3V3 ? x + 10.5 : x + 10;
  const shuntW = isOff ? 7 : 14;

  return (
    <g
      {...{ [dataAttr]: 'true' }}
      style={{ cursor: interactive ? 'pointer' : 'default' }}
      onMouseDown={(e) => {
        if (interactive) e.stopPropagation();
      }}
      onClick={(e) => {
        if (!interactive) return;
        e.stopPropagation();
        onSelect();
      }}
    >
      <title>{title}</title>
      {/* Silkscreen Silkbox + option hints */}
      <rect
        x={x - 1}
        y={y - 1}
        width={52}
        height={18}
        rx={2}
        fill="#13171d"
        stroke="#2d3440"
        strokeWidth={0.6}
      />
      {/* 3-pin male header block */}
      <rect
        x={x + 1.5}
        y={y + 4.5}
        width={24}
        height={8}
        rx={1}
        fill="#090b0e"
        stroke="#363d49"
        strokeWidth={0.5}
      />
      {pinXs.map((px, i) => (
        <rect
          key={i}
          x={px - 1.1}
          y={y + 7.4}
          width={2.2}
          height={2.2}
          rx={0.3}
          fill="#d4a843"
        />
      ))}
      {/* Tactile jumper shunt cap */}
      <rect
        x={shuntX}
        y={y + 4}
        width={shuntW}
        height={9}
        rx={1.4}
        fill={isOff ? '#475569' : '#eab308'}
        stroke={isOff ? '#64748b' : '#a16207'}
        strokeWidth={0.65}
      />
      {!isOff && (
        <line
          x1={shuntX + 2}
          y1={y + 5.4}
          x2={shuntX + shuntW - 2}
          y2={y + 5.4}
          stroke="#fef08a"
          strokeWidth={0.7}
          strokeLinecap="round"
        />
      )}
      {/* Micro labels above pins (5V / 3V3) */}
      <text
        x={x + 5.5}
        y={y + 2.8}
        textAnchor="middle"
        fontSize={2.8}
        fontWeight={700}
        fill={is5V ? '#fbbf24' : '#7d8590'}
        fontFamily="Inter, sans-serif"
      >
        5V
      </text>
      <text
        x={x + 21.5}
        y={y + 2.8}
        textAnchor="middle"
        fontSize={2.8}
        fontWeight={700}
        fill={is3V3 ? '#fbbf24' : '#7d8590'}
        fontFamily="Inter, sans-serif"
      >
        3.3
      </text>
      {/* Clear voltage readout on the right side (never overlapping jumper) */}
      <text
        x={x + 39}
        y={y + 5.5}
        textAnchor="middle"
        fontSize={3.2}
        fontWeight={700}
        fill="#8b949e"
        fontFamily="Inter, sans-serif"
        style={{ pointerEvents: 'none' }}
      >
        {label}
      </text>
      <text
        x={x + 39}
        y={y + 13}
        textAnchor="middle"
        fontSize={5.4}
        fontWeight={800}
        fill={isOff ? '#64748b' : '#f8fafc'}
        fontFamily="JetBrains Mono, monospace"
        style={{ pointerEvents: 'none' }}
      >
        {formatRailBadge(voltage)}
      </text>
    </g>
  );
}

function renderSmallAtmegaBoardArt(
  ctx: DeviceArtContext,
  boardKind: 'nano' | 'pro-mini'
): RenderedDeviceArt {
  const isNano = boardKind === 'nano';
  const powered = Boolean(ctx.isRunning && (ctx.simOutput?.mcuPowered ?? true));
  const ledDuty = ctx.isRunning ? clamp(ctx.simOutput?.mcuLedBrightness ?? 0, 0, 1) : 0;
  const overcurrent = Boolean(ctx.isRunning && ctx.simOutput?.overcurrent);
  const body = isNano
    ? { x: -30, y: -79, width: 60, height: 158, radius: 5 }
    : { x: -31, y: -66, width: 62, height: 132, radius: 4 };
  const boardColor = isNano ? '#075f79' : '#075b83';
  const pinTextColor = '#e0f2fe';
  const ledPin = ctx.device.pins.find((p) => p.id === 'd13');

  return {
    bounds: { minX: -48, minY: -91, maxX: 48, maxY: 91 },
    sparkAnchor: { x: 0, y: 0 },
    selectionOutline: (
      <rect x={body.x} y={body.y} width={body.width} height={body.height} rx={body.radius}
        fill="#3b8ed7" stroke="#3b8ed7" strokeWidth={3.2} />
    ),
    element: (
      <g>
        <rect x={body.x} y={body.y} width={body.width} height={body.height} rx={body.radius}
          fill={boardColor} stroke={overcurrent ? '#b42318' : '#073b55'} strokeWidth={overcurrent ? 1.8 : 1.1} />
        <rect x={body.x + 3} y={body.y + 3} width={body.width - 6} height={body.height - 6}
          rx={body.radius - 1} fill="none" stroke="#38bdf8" strokeWidth={0.55} opacity={0.55} />
        {isNano ? (
          <>
            <rect x={-14} y={-90} width={28} height={20} rx={2.2} fill="#cbd5e1" stroke="#64748b" strokeWidth={0.8} />
            <rect x={-10} y={-87} width={20} height={12} rx={1} fill="#64748b" />
            <rect x={-22} y={-61} width={16} height={10} rx={1.3} fill="#252a30" stroke="#475569" strokeWidth={0.5} />
            <text x={-14} y={-55} textAnchor="middle" fontSize={3.3} fill="#cbd5e1" fontFamily="JetBrains Mono, monospace">CH340</text>
          </>
        ) : (
          <g>
            <rect x={-25} y={-61} width={50} height={6} rx={1} fill="#d4af37" />
            {[-20, -12, -4, 4, 12, 20].map((x) => <circle key={x} cx={x} cy={-58} r={1.6} fill="#0f172a" />)}
            <text x={0} y={-49} textAnchor="middle" fontSize={3.5} fill="#e0f2fe" fontFamily="JetBrains Mono, monospace">FTDI</text>
          </g>
        )}
        <g>
          <rect x={-20} y={-19} width={40} height={32} rx={2} fill="#1e2024" stroke="#64748b" strokeWidth={0.6} />
          <path d="M -16 -15 H 16 V 9 H -16 Z" fill="#2b2f36" />
          <text x={0} y={-2} textAnchor="middle" fontSize={4.2} fontWeight={700} fill="#e2e8f0" fontFamily="JetBrains Mono, monospace">ATMEGA</text>
          <text x={0} y={5} textAnchor="middle" fontSize={3.7} fill="#94a3b8" fontFamily="JetBrains Mono, monospace">328P</text>
        </g>
        <rect x={-9} y={23} width={18} height={8} rx={1} fill="#cbd5e1" stroke="#64748b" strokeWidth={0.5} />
        <text x={0} y={37} textAnchor="middle" fontSize={4.4} fontWeight={800} fill="#f0f9ff" fontFamily="Inter, sans-serif">{isNano ? 'NANO' : 'PRO MINI'}</text>
        <text x={0} y={44} textAnchor="middle" fontSize={3.8} fill="#bae6fd" fontFamily="JetBrains Mono, monospace">
          {isNano ? '5V · 16MHz' : (ctx.device.id.endsWith('3v3') ? '3.3V · 8MHz' : '5V · 16MHz')}
        </text>
        <g onMouseDown={(e) => e.stopPropagation()} onClick={(e) => {
          if (!ctx.onInteractiveAction) return;
          e.stopPropagation();
          ctx.onInteractiveAction('resetMcu');
        }} style={{ cursor: ctx.onInteractiveAction ? 'pointer' : 'default' }}>
          <title>{`Reset ${isNano ? 'Arduino Nano' : 'Arduino Pro Mini'}`}</title>
          <rect x={-8} y={54} width={16} height={9} rx={2} fill="#cbd5e1" stroke="#64748b" strokeWidth={0.6} />
          <circle cx={0} cy={58.5} r={3} fill="#f8fafc" stroke="#94a3b8" strokeWidth={0.5} />
          <text x={0} y={68} textAnchor="middle" fontSize={3.3} fill="#e0f2fe" fontFamily="JetBrains Mono, monospace">RESET</text>
        </g>
        {powered && <circle cx={-18} cy={39} r={1.8} fill="#22c55e" />}
        {ledPin && (
          <g>
            <circle cx={18} cy={39} r={2.3} fill={ledDuty > 0.02 ? '#22c55e' : '#64748b'} />
            {ledDuty > 0.02 && <circle cx={18} cy={39} r={5 + ledDuty * 3} fill="#22c55e" fillOpacity={0.22 + ledDuty * 0.3} />}
            <text x={22} y={40.5} fontSize={3.2} fill={pinTextColor} fontFamily="JetBrains Mono, monospace">L</text>
          </g>
        )}
        {ctx.device.pins.map((pin) => (
          <g key={pin.id}>
            <circle cx={pin.x} cy={pin.y} r={2.5} fill="#d4af37" stroke="#92400e" strokeWidth={0.35} />
            <circle cx={pin.x} cy={pin.y} r={1.15} fill="#111827" />
            {(Math.abs(pin.x) > 25 || pin.id.startsWith('a')) && (
              <text x={pin.x + (pin.x < 0 ? 4 : pin.x > 25 ? -4 : 4)} y={pin.y + 1.4}
                textAnchor={pin.x < 0 || pin.x <= 25 ? 'start' : 'end'} fontSize={3.2} fill={pinTextColor}
                fontFamily="JetBrains Mono, monospace" style={{ pointerEvents: 'none' }}>
                {pin.id.toUpperCase()}
              </text>
            )}
          </g>
        ))}
      </g>
    ),
  };
}

function renderArduinoNanoArt(ctx: DeviceArtContext): RenderedDeviceArt {
  return renderSmallAtmegaBoardArt(ctx, 'nano');
}

function renderArduinoProMiniArt(ctx: DeviceArtContext): RenderedDeviceArt {
  return renderSmallAtmegaBoardArt(ctx, 'pro-mini');
}

function renderBreadboardArt(
  ctx: DeviceArtContext,
  hasPowerSupply: boolean
): RenderedDeviceArt {
  const size = parseBreadboardSize(ctx.part?.properties?.size);
  const color = parseBreadboardColor(ctx.part?.properties?.color);
  const theme = BREADBOARD_THEMES[color];
  const geom = getBreadboardGeometry(size, hasPowerSupply);
  const { spec, colXs, railXs, yOffsets, bodyMinX, bodyMaxX, bodyMinY } = geom;

  if (ctx.preview) {
    // Keep the board footprint and its sections without expanding tie-point holes.
    return {
      bounds: geom.bounds,
      element: (
        <g>
          {hasPowerSupply && (
            <rect x={bodyMinX - SUPPLY_MODULE_WIDTH} y={-28}
              width={SUPPLY_MODULE_WIDTH + 4} height={56} rx={4} fill="#334155" />
          )}
          <rect x={bodyMinX} y={bodyMinY} width={spec.bodyWidth} height={spec.bodyHeight}
            rx={4} fill={theme.body} stroke={theme.border} strokeWidth={2} />
          {yOffsets.map((y) => (
            <line key={y} x1={bodyMinX + 6} x2={bodyMaxX - 6} y1={y} y2={y}
              stroke={theme.groove} strokeWidth={5} />
          ))}
        </g>
      ),
    };
  }

  const pins = generateBreadboardPins(size, hasPowerSupply);
  const interactive = Boolean(ctx.onInteractiveAction);
  const simActive = Boolean(ctx.isRunning);
  const overcurrent = Boolean(simActive && ctx.simOutput?.overcurrent);
  const supplySettings = hasPowerSupply
    ? readBreadboardSupplySettings({ properties: ctx.part?.properties ?? {} })
    : null;
  const supplyOn = Boolean(supplySettings?.powerOn);
  const ledLit = Boolean(simActive && supplyOn && ((supplySettings?.topV ?? 0) > 0 || (supplySettings?.botV ?? 0) > 0));

  const modX = bodyMinX - SUPPLY_MODULE_WIDTH;
  const modW = SUPPLY_MODULE_WIDTH + 6;
  const modMinY = spec.hasRails ? yOffsets[0] - 102 : -70;
  const modMaxY = spec.hasRails ? yOffsets[yOffsets.length - 1] + 102 : 70;
  const modH = modMaxY - modMinY;
  const leftLabelX = colXs[0] - 11.5;
  const rightLabelX = colXs[colXs.length - 1] + 11.5;

  const topRailStr = String(ctx.part?.properties?.topRailVoltage ?? '5');
  const botRailStr = String(ctx.part?.properties?.bottomRailVoltage ?? '5');

  const dcY = spec.hasRails ? -64 : -41;
  const regXOffset = spec.hasRails ? 41.5 : 25;
  const regY = spec.hasRails ? -61 : -38;
  const capXOffset = spec.hasRails ? 32 : 14;
  const capY = spec.hasRails ? -57 : 18;
  const usbY = spec.hasRails ? 30 : 38;
  const swY = spec.hasRails ? -12 : -15;
  const ledXOffset = spec.hasRails ? 36.5 : 26;
  const ledY = spec.hasRails ? -6 : -7;

  const railSegments =
    spec.id === 'half'
      ? [
          [railXs[0], railXs[railXs.length - 1]],
        ]
      : spec.id === 'full' || spec.id === 'large'
        ? [
            [railXs[0], railXs[24]],
            [railXs[25], railXs[49]],
          ]
        : [];

  return {
    bounds: geom.bounds,
    sparkAnchor: hasPowerSupply
      ? { x: modX + modW / 2, y: 0 }
      : { x: 0, y: 0 },
    selectionOutline: (
      <g fill="#3b8ed7" stroke="#3b8ed7" strokeWidth={3} strokeLinejoin="round">
        <rect
          x={bodyMinX}
          y={bodyMinY}
          width={spec.bodyWidth}
          height={spec.bodyHeight}
          rx={3}
        />
        {hasPowerSupply && (
          <rect x={modX} y={modMinY} width={modW} height={modH} rx={4} />
        )}
      </g>
    ),
    element: (
      <g>
        {/* Main ABS breadboard body */}
        <rect
          x={bodyMinX}
          y={bodyMinY}
          width={spec.bodyWidth}
          height={spec.bodyHeight}
          rx={3}
          fill={theme.body}
          fillOpacity={theme.bodyOpacity ?? 1}
          stroke={overcurrent && hasPowerSupply ? '#b42318' : theme.border}
          strokeWidth={1.1}
        />

        {/* Subtle mold grooves separating power rail strips from main terminal field */}
        {spec.hasRails &&
          yOffsets.map((yOff, sIdx) => (
            <g key={`grooves-${sIdx}`} stroke={theme.groove} strokeWidth={0.75}>
              <line x1={bodyMinX + 0.6} y1={yOff - 74} x2={bodyMaxX - 0.6} y2={yOff - 74} />
              <line x1={bodyMinX + 0.6} y1={yOff + 74} x2={bodyMaxX - 0.6} y2={yOff + 74} />
            </g>
          ))}

        {/* Per-section center DIP ravine, power stripes, and silkscreen */}
        {yOffsets.map((yOff, sIdx) => (
          <g key={`sec-${sIdx}`}>
            {/* Full-width recessed DIP IC ravine */}
            <rect
              x={bodyMinX + 0.6}
              y={yOff - 5.5}
              width={spec.bodyWidth - 1.2}
              height={11}
              fill={theme.ravine}
            />
            <line
              x1={bodyMinX + 0.6}
              y1={yOff - 5.5}
              x2={bodyMaxX - 0.6}
              y2={yOff - 5.5}
              stroke={theme.ravineStroke}
              strokeWidth={0.7}
            />
            <line
              x1={bodyMinX + 0.6}
              y1={yOff + 5.5}
              x2={bodyMaxX - 0.6}
              y2={yOff + 5.5}
              stroke={theme.ravineStroke}
              strokeWidth={0.55}
              opacity={0.75}
            />

            {/* Power bus stripes + rotated polarity signs */}
            {spec.hasRails && (
              <g opacity={theme.railLineOpacity}>
                {railSegments.map(([x0, x1], segIdx) => (
                  <g key={`rseg-${segIdx}`}>
                    <line
                      x1={x0 - 4}
                      y1={yOff + geom.topRailNegY - 6.5}
                      x2={x1 + 4}
                      y2={yOff + geom.topRailNegY - 6.5}
                      stroke={theme.negStripe}
                      strokeWidth={1.15}
                      strokeLinecap="round"
                    />
                    <line
                      x1={x0 - 4}
                      y1={yOff + geom.topRailPosY + 6.5}
                      x2={x1 + 4}
                      y2={yOff + geom.topRailPosY + 6.5}
                      stroke={theme.posStripe}
                      strokeWidth={1.15}
                      strokeLinecap="round"
                    />
                    <line
                      x1={x0 - 4}
                      y1={yOff + geom.botRailNegY - 6.5}
                      x2={x1 + 4}
                      y2={yOff + geom.botRailNegY - 6.5}
                      stroke={theme.negStripe}
                      strokeWidth={1.15}
                      strokeLinecap="round"
                    />
                    <line
                      x1={x0 - 4}
                      y1={yOff + geom.botRailPosY + 6.5}
                      x2={x1 + 4}
                      y2={yOff + geom.botRailPosY + 6.5}
                      stroke={theme.posStripe}
                      strokeWidth={1.15}
                      strokeLinecap="round"
                    />
                  </g>
                ))}
                {[leftLabelX, rightLabelX].map((lx, i) => (
                  <g
                    key={`pm-${i}`}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontSize={8.5}
                    fontWeight={600}
                    fontFamily="Inter, Arial, sans-serif"
                  >
                    <text
                      x={lx}
                      y={yOff + geom.topRailNegY}
                      fill={theme.negStripe}
                      transform={`rotate(-90, ${lx}, ${yOff + geom.topRailNegY})`}
                    >
                      −
                    </text>
                    <text
                      x={lx}
                      y={yOff + geom.topRailPosY}
                      fill={theme.posStripe}
                      transform={`rotate(-90, ${lx}, ${yOff + geom.topRailPosY})`}
                    >
                      +
                    </text>
                    <text
                      x={lx}
                      y={yOff + geom.botRailNegY}
                      fill={theme.negStripe}
                      transform={`rotate(-90, ${lx}, ${yOff + geom.botRailNegY})`}
                    >
                      −
                    </text>
                    <text
                      x={lx}
                      y={yOff + geom.botRailPosY}
                      fill={theme.posStripe}
                      transform={`rotate(-90, ${lx}, ${yOff + geom.botRailPosY})`}
                    >
                      +
                    </text>
                  </g>
                ))}
              </g>
            )}

            {/* Row letters j..f / e..a rotated sideways on left & right */}
            <g
              fill={theme.labelInk}
              fontSize={5.8}
              fontWeight={500}
              fontFamily="Inter, Arial, sans-serif"
              textAnchor="middle"
              dominantBaseline="central"
            >
              {TOP_ROWS.map((row, rIdx) => {
                const ry = yOff + geom.topRowYs[rIdx];
                return (
                  <React.Fragment key={`rl-t-${row}`}>
                    <text x={leftLabelX} y={ry} transform={`rotate(-90, ${leftLabelX}, ${ry})`}>
                      {row}
                    </text>
                    <text x={rightLabelX} y={ry} transform={`rotate(-90, ${rightLabelX}, ${ry})`}>
                      {row}
                    </text>
                  </React.Fragment>
                );
              })}
              {BOT_ROWS.map((row, rIdx) => {
                const ry = yOff + geom.botRowYs[rIdx];
                return (
                  <React.Fragment key={`rl-b-${row}`}>
                    <text x={leftLabelX} y={ry} transform={`rotate(-90, ${leftLabelX}, ${ry})`}>
                      {row}
                    </text>
                    <text x={rightLabelX} y={ry} transform={`rotate(-90, ${rightLabelX}, ${ry})`}>
                      {row}
                    </text>
                  </React.Fragment>
                );
              })}
            </g>

            {/* All column numbers (1..cols) rotated -90° matching physical breadboard */}
            <g
              fill={theme.labelInk}
              fontSize={4.8}
              fontWeight={500}
              fontFamily="Inter, Arial, sans-serif"
              textAnchor="middle"
              dominantBaseline="central"
            >
              {colXs.map((cx, cIdx) => {
                const colNum = cIdx + 1;
                const topNumY = yOff - 65;
                const botNumY = yOff + 65;
                return (
                  <React.Fragment key={`cn-${colNum}`}>
                    <text
                      x={cx}
                      y={topNumY}
                      transform={`rotate(-90, ${cx}, ${topNumY})`}
                    >
                      {colNum}
                    </text>
                    <text
                      x={cx}
                      y={botNumY}
                      transform={`rotate(-90, ${cx}, ${botNumY})`}
                    >
                      {colNum}
                    </text>
                  </React.Fragment>
                );
              })}
            </g>
          </g>
        ))}

        {/* Section divider groove on Large (1660) board */}
        {spec.sections === 2 && (
          <line
            x1={bodyMinX + 4}
            y1={0}
            x2={bodyMaxX - 4}
            y2={0}
            stroke={theme.border}
            strokeWidth={1}
            strokeDasharray="4 3"
          />
        )}

        {/* Integrated MB102 Breadboard Power Supply Module */}
        {hasPowerSupply && supplySettings && (
          <g>
            {/* Copper rail bridge arms for Large dual-board */}
            {spec.sections === 2 && (
              <g stroke="#d4af37" strokeWidth={2.2} strokeLinecap="round" fill="none">
                <path d={`M ${bodyMinX - 8} -95 L ${bodyMinX - 8} -205 L ${bodyMinX + 6} -205`} />
                <path d={`M ${bodyMinX - 14} -85 L ${bodyMinX - 14} -195 L ${bodyMinX + 6} -195`} />
                <path d={`M ${bodyMinX - 8} 95 L ${bodyMinX - 8} 205 L ${bodyMinX + 6} 205`} />
                <path d={`M ${bodyMinX - 14} 85 L ${bodyMinX - 14} 195 L ${bodyMinX + 6} 195`} />
              </g>
            )}

            {/* Matte charcoal MB102 PCB */}
            <rect
              x={modX}
              y={modMinY}
              width={modW}
              height={modH}
              rx={3}
              fill="#181c22"
              stroke={overcurrent ? '#ef4444' : '#323844'}
              strokeWidth={1.1}
            />
            <rect
              x={modX + 2}
              y={modMinY + 2}
              width={modW - 10}
              height={modH - 4}
              rx={2}
              fill="none"
              stroke="#262c36"
              strokeWidth={0.55}
            />

            {/* Gold header pins & solder pads bridging MB102 into breadboard power buses */}
            {spec.hasRails &&
              yOffsets.map((yOff, sIdx) => (
                <g key={`mb-bus-${sIdx}`}>
                  {[
                    { y: yOff + geom.topRailNegY, color: '#94a3b8' },
                    { y: yOff + geom.topRailPosY, color: '#dc2626' },
                    { y: yOff + geom.botRailNegY, color: '#94a3b8' },
                    { y: yOff + geom.botRailPosY, color: '#dc2626' },
                  ].map((bus, bIdx) => (
                    <g key={bIdx}>
                      <line
                        x1={modX + modW - 14}
                        y1={bus.y}
                        x2={bodyMinX + 4}
                        y2={bus.y}
                        stroke="#d4a843"
                        strokeWidth={1.6}
                        strokeLinecap="round"
                      />
                      <circle cx={modX + modW - 14} cy={bus.y} r={2} fill="#d4a843" stroke="#785a1a" strokeWidth={0.4} />
                      <circle cx={modX + modW - 14} cy={bus.y} r={0.85} fill="#0f1216" />
                      <rect
                        x={bodyMinX - 2.5}
                        y={bus.y - 2}
                        width={5}
                        height={4}
                        rx={0.6}
                        fill="#111419"
                        stroke={bus.color}
                        strokeWidth={0.35}
                      />
                    </g>
                  ))}
                </g>
              ))}

            {/* DC Barrel Jack (6.5-12V Input, top-left) */}
            <g>
              <rect
                x={modX - 1.5}
                y={dcY}
                width={23}
                height={18}
                rx={1.5}
                fill="#101318"
                stroke="#38404d"
                strokeWidth={0.65}
              />
              <rect
                x={modX + 1.5}
                y={dcY + 3}
                width={17}
                height={12}
                rx={1}
                fill="#0b0d11"
              />
              <circle
                cx={modX + 5.5}
                cy={dcY + 9}
                r={4.2}
                fill="#272a30"
                stroke="#9aa3b2"
                strokeWidth={0.75}
              />
              <circle cx={modX + 5.5} cy={dcY + 9} r={1.5} fill="#d4a843" />
              <text
                x={modX + 10}
                y={dcY + 22.5}
                textAnchor="middle"
                fontSize={3.2}
                fontWeight={600}
                fill="#7d8590"
                fontFamily="Inter, sans-serif"
              >
                6.5–12V IN
              </text>
            </g>

            {/* Aluminum Electrolytic Filter Capacitor (47uF) */}
            <g>
              <circle
                cx={modX + capXOffset}
                cy={capY}
                r={5.2}
                fill="#cbd5e1"
                stroke="#64748b"
                strokeWidth={0.6}
              />
              <path
                d={`M ${modX + capXOffset - 4.4} ${capY - 2.6} A 5.2 5.2 0 0 1 ${modX + capXOffset + 4.4} ${capY - 2.6} Z`}
                fill="#1e293b"
              />
              <line
                x1={modX + capXOffset - 1.5}
                y1={capY + 1.5}
                x2={modX + capXOffset + 1.5}
                y2={capY + 1.5}
                stroke="#94a3b8"
                strokeWidth={0.5}
              />
            </g>

            {/* AMS1117 SOT-223 Voltage Regulator + gold pads */}
            <g>
              <rect
                x={modX + regXOffset + 2.5}
                y={regY - 3}
                width={9}
                height={3}
                rx={0.5}
                fill="#cbd5e1"
              />
              <rect
                x={modX + regXOffset}
                y={regY}
                width={14}
                height={11}
                rx={1}
                fill="#0d1014"
                stroke="#374151"
                strokeWidth={0.5}
              />
              {[0, 1, 2].map((pinIdx) => (
                <rect
                  key={pinIdx}
                  x={modX + regXOffset + 1.5 + pinIdx * 4.5}
                  y={regY + 11}
                  width={2}
                  height={2.8}
                  fill="#d4a843"
                />
              ))}
              <text
                x={modX + regXOffset + 7}
                y={regY + 6.5}
                textAnchor="middle"
                fontSize={3}
                fontWeight={600}
                fill="#9ca3af"
                fontFamily="JetBrains Mono, monospace"
              >
                1117
              </text>
            </g>

            {/* USB-A 5V Input Connector (bottom-left) */}
            <g>
              <rect
                x={modX - 1.5}
                y={usbY}
                width={23}
                height={22}
                rx={1}
                fill="#cbd5e1"
                stroke="#64748b"
                strokeWidth={0.7}
              />
              <rect
                x={modX + 1.5}
                y={usbY + 2.5}
                width={17.5}
                height={17}
                rx={0.6}
                fill="#9aa5b4"
                stroke="#788496"
                strokeWidth={0.4}
              />
              {/* Dark recessed cavity + tongue */}
              <rect
                x={modX - 1}
                y={usbY + 4.5}
                width={5}
                height={13}
                fill="#0f1217"
              />
              <rect
                x={modX - 0.5}
                y={usbY + 6.5}
                width={3}
                height={9}
                fill="#e2e8f0"
              />
              {/* Two crimp notches on steel shell */}
              <rect x={modX + 8} y={usbY + 5} width={3.5} height={1.8} rx={0.4} fill="#64748b" />
              <rect x={modX + 8} y={usbY + 15.2} width={3.5} height={1.8} rx={0.4} fill="#64748b" />
              <text
                x={modX + 34}
                y={usbY + 12.5}
                textAnchor="middle"
                fontSize={3.6}
                fontWeight={600}
                fill="#8b949e"
                fontFamily="Inter, sans-serif"
              >
                USB 5V
              </text>
            </g>

            {/* Mini output power header plate */}
            {!spec.hasRails && (
              <g>
                <rect
                  x={bodyMinX - 25}
                  y={-26}
                  width={20}
                  height={52}
                  rx={2}
                  fill="#272b33"
                  stroke="#4b5563"
                  strokeWidth={0.6}
                />
                <text x={bodyMinX - 20} y={-28} textAnchor="middle" fontSize={5.5} fontWeight={800} fill="#ef4444" fontFamily="JetBrains Mono, monospace">+</text>
                <text x={bodyMinX - 10} y={-28} textAnchor="middle" fontSize={5.5} fontWeight={800} fill="#60a5fa" fontFamily="JetBrains Mono, monospace">-</text>
              </g>
            )}

            {/* Single SMD 0805 Power Status LED + gold solder pads */}
            <g>
              <rect x={modX + ledXOffset} y={ledY} width={2.2} height={4.5} rx={0.4} fill="#d4a843" />
              <rect x={modX + ledXOffset + 9.8} y={ledY} width={2.2} height={4.5} rx={0.4} fill="#d4a843" />
              <rect
                x={modX + ledXOffset + 2.2}
                y={ledY + 0.2}
                width={7.6}
                height={4.1}
                rx={0.6}
                fill={
                  overcurrent
                    ? '#ef4444'
                    : ledLit
                      ? '#22c55e'
                      : supplyOn && !simActive
                        ? '#15803d'
                        : '#2b3340'
                }
                stroke="#475569"
                strokeWidth={0.4}
              />
              {ledLit && !overcurrent && (
                <circle cx={modX + ledXOffset + 6} cy={ledY + 2.2} r={6.5} fill="#22c55e" fillOpacity={0.28} />
              )}
              {overcurrent && (
                <circle cx={modX + ledXOffset + 6} cy={ledY + 2.2} r={6.5} fill="#ef4444" fillOpacity={0.32} />
              )}
              <text
                x={modX + ledXOffset + 6}
                y={ledY - 3.5}
                textAnchor="middle"
                fontSize={3.6}
                fontWeight={700}
                fill="#8b949e"
                fontFamily="Inter, sans-serif"
              >
                PWR
              </text>
            </g>

            {/* Tactile Latching Power Push-Switch (single clear focal control) */}
            <g
              data-bb-power-switch="true"
              style={{ cursor: interactive ? 'pointer' : 'default' }}
              onMouseDown={(e) => {
                if (interactive) e.stopPropagation();
              }}
              onClick={(e) => {
                if (!ctx.onInteractiveAction) return;
                e.stopPropagation();
                playSfx(supplyOn ? 'psSwitchOff' : 'psSwitchOn');
                ctx.onInteractiveAction('toggleProp', 'powerOn');
              }}
            >
              <title>
                {supplyOn
                  ? 'Integrated Power Supply: ON (click to turn OFF)'
                  : 'Integrated Power Supply: OFF (click to turn ON)'}
              </title>
              <rect
                x={modX + 7}
                y={swY}
                width={18}
                height={18}
                rx={2}
                fill="#b8c2ce"
                stroke="#475569"
                strokeWidth={0.75}
              />
              {/* 4 corner metal rivets */}
              {[
                [modX + 9.4, swY + 2.4],
                [modX + 22.6, swY + 2.4],
                [modX + 9.4, swY + 15.6],
                [modX + 22.6, swY + 15.6],
              ].map(([rx, ry], idx) => (
                <circle key={idx} cx={rx} cy={ry} r={0.9} fill="#475569" />
              ))}
              {/* Recessed circular plunger */}
              <circle
                cx={modX + 16}
                cy={swY + 9}
                r={5.4}
                fill={supplyOn ? '#16a34a' : '#334155'}
                stroke={supplyOn ? '#14532d' : '#1e293b'}
                strokeWidth={0.75}
              />
              <circle
                cx={modX + 16}
                cy={swY + 9}
                r={3.6}
                fill="none"
                stroke={supplyOn ? '#86efac' : '#64748b'}
                strokeWidth={0.55}
                opacity={0.75}
              />
              <text
                x={modX + 16}
                y={swY + 24.5}
                textAnchor="middle"
                fontSize={3.6}
                fontWeight={700}
                fill={supplyOn ? '#86efac' : '#94a3b8'}
                fontFamily="Inter, sans-serif"
                style={{ pointerEvents: 'none' }}
              >
                {supplyOn ? 'POWER ON' : 'POWER OFF'}
              </text>
            </g>

            {/* Silkscreen model marking */}
            <text
              x={modX + (spec.hasRails ? 42.5 : 34)}
              y={spec.hasRails ? 12.5 : 22}
              textAnchor="middle"
              fontSize={4}
              fontWeight={700}
              fill="#6e7681"
              fontFamily="JetBrains Mono, monospace"
            >
              MB102
            </text>

            {/* Top Rail Voltage Jumper Selector (5V / 3.3V / OFF) */}
            {renderMb102VoltageJumper({
              x: modX + 6,
              y: modMinY + 7,
              label: spec.hasRails ? 'TOP' : 'VCC',
              valueStr: topRailStr,
              voltage: supplySettings.topV,
              interactive,
              dataAttr: 'data-bb-top-rail-btn',
              title: 'Click to cycle Top Rail jumper (5V / 3.3V / OFF)',
              onSelect: () => {
                playSfx('slideSwitchOn');
                ctx.onInteractiveAction!('setProp', {
                  key: 'topRailVoltage',
                  value: nextRailVoltageOption(topRailStr),
                  record: true,
                });
              },
            })}

            {/* Bottom Rail Voltage Jumper Selector (when board has rails) */}
            {spec.hasRails &&
              renderMb102VoltageJumper({
                x: modX + 6,
                y: modMaxY - 23,
                label: 'BOT',
                valueStr: botRailStr,
                voltage: supplySettings.botV,
                interactive,
                dataAttr: 'data-bb-bot-rail-btn',
                title: 'Click to cycle Bottom Rail jumper (5V / 3.3V / OFF)',
                onSelect: () => {
                  playSfx('slideSwitchOn');
                  ctx.onInteractiveAction!('setProp', {
                    key: 'bottomRailVoltage',
                    value: nextRailVoltageOption(botRailStr),
                    record: true,
                  });
                },
              })}
          </g>
        )}

        {/* All tie-point holes (drawn as crisp beveled circular sockets) */}
        <g shapeRendering="optimizeSpeed">
          {pins.map((pin) => (
            <circle
              key={pin.id}
              cx={pin.x}
              cy={pin.y}
              r={2.25}
              fill={theme.holeFill}
              stroke={theme.holeStroke}
              strokeWidth={1.15}
            />
          ))}
        </g>
      </g>
    ),
  };
}

function renderRpiPicoArt(ctx: DeviceArtContext): RenderedDeviceArt {
  const usbPowered = getDeviceProp(ctx.device, ctx.part, 'usbPowered', true);
  const sim = ctx.simOutput;
  const powered = Boolean(ctx.isRunning && (sim?.mcuPowered ?? usbPowered));
  const ledDuty = ctx.isRunning ? clamp(sim?.mcuLedBrightness ?? 0, 0, 1) : 0;
  const overcurrent = Boolean(ctx.isRunning && sim?.overcurrent);
  const interactive = Boolean(ctx.onInteractiveAction);

  const leftLabels = [
    'GP0', 'GP1', 'GND', 'GP2', 'GP3', 'GP4', 'GP5', 'GND', 'GP6', 'GP7',
    'GP8', 'GP9', 'GND', 'GP10', 'GP11', 'GP12', 'GP13', 'GND', 'GP14', 'GP15',
  ];
  const rightLabels = [
    'VBUS', 'VSYS', 'GND', '3V3E', '3V3', 'VREF', 'GP28', 'AGND', 'GP27', 'GP26',
    'RUN', 'GP22', 'GND', 'GP21', 'GP20', 'GP19', 'GP18', 'GND', 'GP17', 'GP16',
  ];

  const halfW = 46;
  const halfH = 104;

  return {
    bounds: { minX: -50, minY: -112, maxX: 50, maxY: 108 },
    sparkAnchor: { x: 0, y: 0 },
    selectionOutline: (
      <rect
        x={-halfW}
        y={-halfH}
        width={halfW * 2}
        height={halfH * 2}
        rx={4}
        fill="#3b8ed7"
        stroke="#3b8ed7"
        strokeWidth={3.2}
      />
    ),
    element: (
      <g>
        {/* Raspberry Pi Green PCB */}
        <rect
          x={-halfW}
          y={-halfH}
          width={halfW * 2}
          height={halfH * 2}
          rx={4}
          fill="#065f46"
          stroke={overcurrent ? '#b42318' : '#064e3b'}
          strokeWidth={overcurrent ? 1.8 : 1.1}
        />
        <rect
          x={-halfW + 3}
          y={-halfH + 3}
          width={halfW * 2 - 6}
          height={halfH * 2 - 6}
          rx={3}
          fill="none"
          stroke="#10b981"
          strokeWidth={0.5}
          opacity={0.45}
        />

        {/* Mounting holes */}
        {[
          { cx: -24, cy: -96 },
          { cx: 24, cy: -96 },
          { cx: -24, cy: 96 },
          { cx: 24, cy: 96 },
        ].map((h, i) => (
          <g key={i}>
            <circle cx={h.cx} cy={h.cy} r={3.6} fill="#d4af37" opacity={0.9} />
            <circle cx={h.cx} cy={h.cy} r={2} fill="#f4f4f5" />
          </g>
        ))}

        {/* Micro-USB Port (top center) */}
        <rect
          x={-14}
          y={-110}
          width={28}
          height={20}
          rx={2}
          fill="#cfd5dc"
          stroke="#64748b"
          strokeWidth={0.9}
        />
        <rect x={-10} y={-107} width={20} height={11} rx={1} fill="#94a3b8" />

        {/* Onboard GP25 Green SMD LED (next to USB) */}
        <rect
          x={-26}
          y={-82}
          width={8}
          height={5}
          rx={0.8}
          fill="#e2e8f0"
          stroke="#64748b"
          strokeWidth={0.4}
        />
        <rect
          x={-25}
          y={-81}
          width={6}
          height={3}
          rx={0.5}
          fill={ledDuty > 0.02 ? '#22c55e' : '#94a3b8'}
          fillOpacity={ledDuty > 0.02 ? 0.35 + ledDuty * 0.65 : 1}
        />
        {ledDuty > 0.02 && (
          <circle
            cx={-22}
            cy={-79.5}
            r={6 + ledDuty * 3}
            fill="#22c55e"
            fillOpacity={0.22 + ledDuty * 0.35}
          />
        )}
        <text
          x={-16}
          y={-77.8}
          fontSize={4.2}
          fontWeight={700}
          fill="#d1fae5"
          fontFamily="Inter, sans-serif"
        >
          LED
        </text>

        {/* Power Indicator */}
        {powered && (
          <circle cx={22} cy={-79.5} r={2.2} fill="#4ade80" />
        )}

        {/* BOOTSEL / Reset Tactile Button */}
        <g
          onClick={
            interactive && ctx.isRunning
              ? (e) => {
                  e.stopPropagation();
                  ctx.onInteractiveAction?.(ctx.part!.id, 'resetMcu');
                }
              : undefined
          }
          style={interactive && ctx.isRunning ? { cursor: 'pointer' } : undefined}
        >
          <rect
            x={-11}
            y={-58}
            width={22}
            height={14}
            rx={2}
            fill="#cbd5e1"
            stroke="#64748b"
            strokeWidth={0.7}
          />
          <rect
            x={-6}
            y={-55}
            width={12}
            height={8}
            rx={1.5}
            fill="#f8fafc"
            stroke="#94a3b8"
            strokeWidth={0.6}
          />
          <text
            x={0}
            y={-36}
            textAnchor="middle"
            fontSize={4.4}
            fontWeight={700}
            fill="#ecfdf5"
            fontFamily="Inter, sans-serif"
          >
            BOOTSEL
          </text>
        </g>

        {/* RP2040 QFN Chip (rotated diamond/square silhouette like real Pico) */}
        <g transform="translate(0 8)">
          <rect
            x={-13}
            y={-13}
            width={26}
            height={26}
            rx={2}
            fill="#1e293b"
            stroke="#0f172a"
            strokeWidth={0.9}
          />
          <circle cx={-8.5} cy={-8.5} r={1.3} fill="#94a3b8" />
          <text
            x={0}
            y={-1}
            textAnchor="middle"
            fontSize={4.8}
            fontWeight={700}
            fill="#cbd5e1"
            fontFamily="JetBrains Mono, monospace"
          >
            RP2040
          </text>
          <text
            x={0}
            y={6}
            textAnchor="middle"
            fontSize={3.8}
            fill="#94a3b8"
            fontFamily="JetBrains Mono, monospace"
          >
            125MHz
          </text>
        </g>

        {/* Flash IC */}
        <rect x={-9} y={32} width={18} height={11} rx={1} fill="#1e293b" stroke="#0f172a" strokeWidth={0.6} />

        {/* Title Silkscreen */}
        <text
          x={0}
          y={58}
          textAnchor="middle"
          fontSize={6.2}
          fontWeight={800}
          fill="#ecfdf5"
          fontFamily="Inter, sans-serif"
        >
          Pico
        </text>
        <text
          x={0}
          y={66}
          textAnchor="middle"
          fontSize={4.5}
          fontWeight={600}
          fill="#a7f3d0"
          fontFamily="JetBrains Mono, monospace"
        >
          3.3V · ARM M0+
        </text>

        {/* Bottom 3-pin SWD Debug pads */}
        <g>
          {[-7, 0, 7].map((dx, i) => (
            <circle key={i} cx={dx} cy={88} r={2.2} fill="#d4af37" stroke="#78350f" strokeWidth={0.4} />
          ))}
          <text
            x={0}
            y={97}
            textAnchor="middle"
            fontSize={3.8}
            fill="#d1fae5"
            fontFamily="JetBrains Mono, monospace"
          >
            SWD
          </text>
        </g>

        {/* Dual 20-pin castellated headers */}
        {leftLabels.map((lbl, i) => {
          const py = -95 + i * 10;
          return (
            <g key={`pico-l-${i}`}>
              <circle cx={-40} cy={py} r={3.1} fill="#d4af37" />
              <circle cx={-40} cy={py} r={1.6} fill="#0f172a" />
              <text
                x={-34}
                y={py + 1.5}
                textAnchor="start"
                fontSize={4.1}
                fontWeight={600}
                fill="#ecfdf5"
                fontFamily="JetBrains Mono, monospace"
              >
                {lbl}
              </text>
            </g>
          );
        })}
        {rightLabels.map((lbl, i) => {
          const py = -95 + i * 10;
          return (
            <g key={`pico-r-${i}`}>
              <circle cx={40} cy={py} r={3.1} fill="#d4af37" />
              <circle cx={40} cy={py} r={1.6} fill="#0f172a" />
              <text
                x={34}
                y={py + 1.5}
                textAnchor="end"
                fontSize={4.1}
                fontWeight={600}
                fill="#ecfdf5"
                fontFamily="JetBrains Mono, monospace"
              >
                {lbl}
              </text>
            </g>
          );
        })}
      </g>
    ),
  };
}

const KEYPAD_LAYOUT: readonly (readonly string[])[] = [
  ['1', '2', '3', 'A'],
  ['4', '5', '6', 'B'],
  ['7', '8', '9', 'C'],
  ['*', '0', '#', 'D'],
];

const KEYPAD_HEADER_LABELS = ['R1', 'R2', 'R3', 'R4', 'C1', 'C2', 'C3', 'C4'] as const;
const KEYPAD_HEADER_PITCH = 8;
const keypadHeaderX = (index: number) => -((KEYPAD_HEADER_LABELS.length - 1) * KEYPAD_HEADER_PITCH) / 2 + index * KEYPAD_HEADER_PITCH;

const Keypad4x4View: React.FC<{ ctx: DeviceArtContext }> = ({ ctx }) => {
  const rawPressed = String(getDeviceProp(ctx.device, ctx.part, 'pressedKey', 'none'));
  const pressedKey = rawPressed === 'none' ? '' : rawPressed;
  const latchMode = Boolean(getDeviceProp(ctx.device, ctx.part, 'latch', false));
  const interactive = Boolean(ctx.onInteractiveAction);
  const heldKeyRef = useRef<string | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const onActionRef = useRef(ctx.onInteractiveAction);

  useEffect(() => {
    onActionRef.current = ctx.onInteractiveAction;
  }, [ctx.onInteractiveAction]);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      if (heldKeyRef.current) {
        heldKeyRef.current = null;
        onActionRef.current?.('setProp', {
          key: 'pressedKey',
          value: 'none',
          record: false,
        });
      }
    };
  }, []);

  const handleKeyDown = (e: React.MouseEvent | React.TouchEvent, keyLabel: string) => {
    if (!ctx.onInteractiveAction) return;
    if ('button' in e && e.button !== 0) return;
    e.stopPropagation();

    if (latchMode) {
      const next = pressedKey === keyLabel ? 'none' : keyLabel;
      playSfx(pressedKey === keyLabel ? 'pushRelease' : 'pushButton');
      ctx.onInteractiveAction('setProp', {
        key: 'pressedKey',
        value: next,
        record: true,
      });
      return;
    }

    if (heldKeyRef.current === keyLabel) return;
    heldKeyRef.current = keyLabel;
    playSfx('pushButton');
    ctx.onInteractiveAction('setProp', {
      key: 'pressedKey',
      value: keyLabel,
      record: false,
    });

    const releaseKey = () => {
      if (!heldKeyRef.current) return;
      heldKeyRef.current = null;
      cleanupRef.current?.();
      cleanupRef.current = null;
      playSfx('pushRelease');
      onActionRef.current?.('setProp', {
        key: 'pressedKey',
        value: 'none',
        record: false,
      });
    };

    window.addEventListener('mouseup', releaseKey);
    window.addEventListener('pointerup', releaseKey);
    window.addEventListener('pointercancel', releaseKey);
    window.addEventListener('touchend', releaseKey);
    window.addEventListener('blur', releaseKey);

    cleanupRef.current = () => {
      window.removeEventListener('mouseup', releaseKey);
      window.removeEventListener('pointerup', releaseKey);
      window.removeEventListener('pointercancel', releaseKey);
      window.removeEventListener('touchend', releaseKey);
      window.removeEventListener('blur', releaseKey);
    };
  };

  return (
    <g>
      {/* Light membrane ribbon from the keypad panel into its 8-pin tail. */}
      <path d="M-31 41H31V54H-31Z" fill="#e9d9ad" />
      {KEYPAD_HEADER_LABELS.map((lbl, idx) => {
        const px = keypadHeaderX(idx);
        const activeRow = idx < 4 && Boolean(pressedKey) && KEYPAD_LAYOUT[idx]?.includes(pressedKey);
        const activeCol = idx >= 4 && Boolean(pressedKey) && KEYPAD_LAYOUT.some((row) => row[idx - 4] === pressedKey);
        const litPin = Boolean(ctx.isRunning && (activeRow || activeCol));
        return <line key={`trace-${lbl}`} x1={px} y1={42} x2={px} y2={58} stroke={litPin ? '#d8a43b' : '#f5e9c8'} strokeWidth={1.7} />;
      })}

      {/* Compact connector, with the row and column labels kept readable. */}
      <rect x={-33} y={53} width={66} height={9} rx={1.4} fill="#373a3c" />
      {KEYPAD_HEADER_LABELS.map((lbl, idx) => {
        const px = keypadHeaderX(idx);
        const isRow = idx < 4;
        const activeRow =
          idx < 4 && Boolean(pressedKey) && KEYPAD_LAYOUT[idx]?.includes(pressedKey);
        const activeCol =
          idx >= 4 &&
          Boolean(pressedKey) &&
          KEYPAD_LAYOUT.some((row) => row[idx - 4] === pressedKey);
        const litPin = Boolean(ctx.isRunning && (activeRow || activeCol));
        return (
          <g key={lbl}>
            <text
              x={px}
              y={52.4}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={3.1}
              fontWeight={700}
              fill={litPin ? '#f3c764' : isRow ? '#df7377' : '#75b9d2'}
              fontFamily="JetBrains Mono, monospace"
            >
              {lbl}
            </text>
            <rect
              x={px - 3.1}
              y={54}
              width={6.2}
              height={4.2}
              rx={0.5}
              fill="#292c2e"
              stroke={litPin ? '#9bbd7d' : '#54585a'}
              strokeWidth={0.45}
            />
            <rect
              x={px - 1.15}
              y={57.5}
              width={2.3}
              height={6.3}
              rx={0.45}
              fill={litPin ? '#f3c764' : '#c9a653'}
              stroke="#8e7843"
              strokeWidth={0.35}
            />
            <circle cx={px} cy={65} r={1.3} fill="#fafafa" stroke="#77797a" strokeWidth={0.6} />
          </g>
        );
      })}

      {/* Simple molded graphite housing and pale inner rule, matching the reference. */}
      <rect x={-44} y={-56} width={88} height={98} rx={5} fill="#353738" />
      <rect x={-40.5} y={-52.5} width={81} height={91} rx={4} fill="none" stroke="#dedede" strokeWidth={1.35} />

      {/* Broad, flat membrane keys with the reference's blue and coral palette. */}
      {KEYPAD_LAYOUT.map((rowKeys, rIdx) =>
        rowKeys.map((keyLabel, cIdx) => {
          const kx = -28.5 + cIdx * 19;
          const ky = -35.5 + rIdx * 19;
          const isDown = pressedKey === keyLabel;
          const isAlpha = cIdx === 3;
          const isCoral = isAlpha || (rIdx === 3 && (cIdx === 0 || cIdx === 2));
          const capFill = isDown ? (isCoral ? '#d7757d' : '#79b9d2') : (isCoral ? '#e9989d' : '#91c9df');

          return (
            <g
              key={keyLabel}
              data-keypad-key={keyLabel}
              data-pressed={isDown ? 'true' : 'false'}
              style={{ cursor: interactive ? 'pointer' : 'default' }}
              onMouseDown={(e) => handleKeyDown(e, keyLabel)}
              onTouchStart={(e) => handleKeyDown(e, keyLabel)}
            >
              <title>{`Key ${keyLabel} (${latchMode ? 'click to latch/release' : 'press & hold'})`}</title>

              <rect x={kx - 7.5} y={ky - 7.5 + (isDown ? 0.8 : 0)} width={15} height={15} rx={1.8} fill={capFill} stroke="#e4e4e4" strokeWidth={1.05} />

              <text
                x={kx}
                y={ky + (isDown ? 0.8 : 0)}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={8}
                fontWeight={700}
                fill="#ffffff"
                fontFamily="Inter, Arial, sans-serif"
                style={{ pointerEvents: 'none', userSelect: 'none' }}
              >
                {keyLabel}
              </text>
            </g>
          );
        })
      )}
    </g>
  );
};

function renderKeypad4x4Art(ctx: DeviceArtContext): RenderedDeviceArt {
  return {
    bounds: { minX: -48, minY: -58, maxX: 48, maxY: 70 },
    selectionOutline: (
      <rect
        x={-44}
        y={-56}
        width={88}
        height={98}
        rx={4.5}
        fill="#3b8ed7"
        stroke="#3b8ed7"
        strokeWidth={3}
        strokeLinejoin="round"
      />
    ),
    element: <Keypad4x4View ctx={ctx} />,
  };
}

function renderLedMatrix8x8Art(ctx: DeviceArtContext): RenderedDeviceArt {
  const colorName = String(getDeviceProp(ctx.device, ctx.part, 'color', 'red'));
  const palettes: Record<
    string,
    { unlit: string; base: string; glow: string; core: string }
  > = {
    red: { unlit: '#352225', base: '#e11d48', glow: '#ff5268', core: '#ffdce0' },
    green: { unlit: '#1f3326', base: '#16a34a', glow: '#4ade80', core: '#dcfce7' },
    blue: { unlit: '#1f283a', base: '#2563eb', glow: '#60a5fa', core: '#dbeafe' },
    amber: { unlit: '#362d1c', base: '#d97706', glow: '#fbbf24', core: '#fef3c7' },
    white: { unlit: '#2f333a', base: '#cbd5e1', glow: '#f8fafc', core: '#ffffff' },
  };
  const palette = palettes[colorName] ?? palettes.red;
  const overcurrent = Boolean(ctx.isRunning && ctx.simOutput?.overcurrent);
  const leds =
    ctx.isRunning && Array.isArray(ctx.simOutput?.matrixLeds)
      ? ctx.simOutput!.matrixLeds!
      : [];
  const haloId = `mat-halo-${makeSvgUid(ctx)}`;

  return {
    bounds: { minX: -53, minY: -48, maxX: 53, maxY: 48 },
    sparkAnchor: { x: 0, y: 0 },
    selectionOutline: (
      <rect
        x={-44}
        y={-44}
        width={88}
        height={88}
        rx={3}
        fill="#3b8ed7"
        stroke="#3b8ed7"
        strokeWidth={3}
        strokeLinejoin="round"
      />
    ),
    element: (
      <g>
        <defs>
          <radialGradient id={haloId} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={palette.core} stopOpacity={0.95} />
            <stop offset="45%" stopColor={palette.glow} stopOpacity={0.65} />
            <stop offset="100%" stopColor={palette.base} stopOpacity={0} />
          </radialGradient>
        </defs>

        {/* Left Row Anode leads (-50, -35..35) + Right Column Cathode leads (50, -35..35) */}
        {Array.from({ length: 8 }, (_, i) => {
          const py = -35 + i * 10;
          return (
            <g key={`mat-pins-${i}`}>
              <line x1={-50} y1={py} x2={-43} y2={py} stroke="#9aa3b2" strokeWidth={2.2} strokeLinecap="round" />
              <line x1={-49.5} y1={py - 0.35} x2={-43.5} y2={py - 0.35} stroke="#d7dee7" strokeWidth={0.7} strokeLinecap="round" />
              <line x1={43} y1={py} x2={50} y2={py} stroke="#9aa3b2" strokeWidth={2.2} strokeLinecap="round" />
              <line x1={43.5} y1={py - 0.35} x2={49.5} y2={py - 0.35} stroke="#d7dee7" strokeWidth={0.7} strokeLinecap="round" />
            </g>
          );
        })}

        {/* Molded 1088AS obsidian epoxy housing */}
        <rect
          x={-44}
          y={-44}
          width={88}
          height={88}
          rx={3}
          fill="#15181d"
          stroke={overcurrent ? '#dc2626' : '#2d333e'}
          strokeWidth={overcurrent ? 1.7 : 1}
        />
        {/* Recessed optical diffuser face */}
        <rect
          x={-40}
          y={-40}
          width={80}
          height={80}
          rx={1.5}
          fill="#1e2229"
          stroke="#2a303a"
          strokeWidth={0.6}
        />

        {/* Pin-1 orientation bevel dot + micro edge R1..R8 / C1..C8 labels */}
        <circle cx={-41.5} cy={-41.5} r={1.2} fill="#64748b" />
        <g
          fill="#7d8590"
          fontSize={3}
          fontWeight={700}
          fontFamily="JetBrains Mono, monospace"
          dominantBaseline="central"
        >
          {Array.from({ length: 8 }, (_, i) => {
            const py = -35 + i * 10;
            return (
              <React.Fragment key={`mlbl-${i}`}>
                <text x={-42} y={py} textAnchor="middle">
                  {i + 1}
                </text>
                <text x={42} y={py} textAnchor="middle">
                  {i + 1}
                </text>
              </React.Fragment>
            );
          })}
        </g>

        {/* 64 LED emitters (8 rows x 8 cols on -35..35 grid) */}
        {Array.from({ length: 8 }, (_, r) =>
          Array.from({ length: 8 }, (__, c) => {
            const cx = -35 + c * 10;
            const cy = -35 + r * 10;
            const b = clamp(leds[r * 8 + c] ?? 0, 0, 1);
            const lit = b > 0.02;
            return (
              <g key={`px-${r}-${c}`}>
                <circle
                  cx={cx}
                  cy={cy}
                  r={3.5}
                  fill={lit ? palette.base : palette.unlit}
                  stroke="#0d1014"
                  strokeWidth={0.65}
                />
                {lit && (
                  <>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={4.2 + b * 3}
                      fill={`url(#${haloId})`}
                      opacity={b * 0.9}
                      style={{ pointerEvents: 'none' }}
                    />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={1.6 + b * 1.4}
                      fill={palette.core}
                      opacity={0.45 + b * 0.55}
                      style={{ pointerEvents: 'none' }}
                    />
                  </>
                )}
              </g>
            );
          })
        )}
      </g>
    ),
  };
}

function renderI2cLcdArt(ctx: DeviceArtContext): RenderedDeviceArt {
  const simDisplay = ctx.isRunning ? ctx.simOutput : undefined;
  const line1 = String(simDisplay?.lcdLines?.[0] ?? getDeviceProp(ctx.device, ctx.part, 'line1', '')).slice(0, 16).padEnd(16, ' ');
  const line2 = String(simDisplay?.lcdLines?.[1] ?? getDeviceProp(ctx.device, ctx.part, 'line2', '')).slice(0, 16).padEnd(16, ' ');
  const address = String(getDeviceProp(ctx.device, ctx.part, 'address', '0x27'));
  const backlightOn = Boolean(simDisplay?.lcdBacklight ?? getDeviceProp(ctx.device, ctx.part, 'backlight', true));
  const powered = !ctx.isRunning || (ctx.simOutput?.pinVoltages.vcc ?? 0) >= 2.5;
  const lit = backlightOn && powered;
  const interactive = Boolean(ctx.onInteractiveAction);
  const svgScale = 146 / 315;
  const connectorPins = [
    { id: 'gnd', label: 'GND', y: -46 },
    { id: 'vcc', label: 'VCC', y: -36 },
    { id: 'sda', label: 'SDA', y: -26 },
    { id: 'scl', label: 'SCL', y: -16 },
  ];

  return {
    bounds: { minX: -77, minY: -33, maxX: 74, maxY: 33 },
    selectionOutline: (
      <g fill="none" stroke="#3b8ed7" strokeWidth={1.6} strokeLinejoin="round">
        <rect x="-73" y="-32.9" width="146" height="65.8" rx="1.5" />
        {connectorPins.map((pin) => (
          <path key={pin.id} d={`M${-162.5 * svgScale} ${pin.y * svgScale}H${-157.5 * svgScale}`} strokeLinecap="round" />
        ))}
      </g>
    ),
    element: (
      <g>
        {/* LCD drawing follows the supplied 344 × 150 SVG proportions and details. */}
        <rect x={-157.5 * svgScale} y={-70.9 * svgScale} width={315 * svgScale} height={141.8 * svgScale} fill="#1F7A55" />
        <g fill="#FFFFFF">
          <circle cx={-148.5 * svgScale} cy={-62 * svgScale} r={5 * svgScale} />
          <circle cx={-148.5 * svgScale} cy={62 * svgScale} r={5 * svgScale} />
          <circle cx={148.5 * svgScale} cy={-62 * svgScale} r={5 * svgScale} />
          <circle cx={148.5 * svgScale} cy={62 * svgScale} r={5 * svgScale} />
        </g>
        <rect x={-134 * svgScale} y={-50 * svgScale} width={282 * svgScale} height={100 * svgScale} fill="#222831" />
        <g
          role={interactive ? 'switch' : undefined}
          tabIndex={interactive ? 0 : undefined}
          aria-label={interactive ? 'LCD backlight' : undefined}
          aria-checked={interactive ? lit : undefined}
          style={{ cursor: interactive ? 'pointer' : 'default' }}
          onMouseDown={(event) => interactive && event.stopPropagation()}
          onClick={(event) => {
            if (!interactive || !ctx.onInteractiveAction) return;
            event.stopPropagation();
            playSfx(lit ? 'slideSwitchOff' : 'slideSwitchOn');
            ctx.onInteractiveAction('toggleProp', 'backlight');
          }}
          onKeyDown={(event) => {
            if (!interactive || !ctx.onInteractiveAction || !['Enter', ' '].includes(event.key)) return;
            event.preventDefault(); event.stopPropagation();
            playSfx(lit ? 'slideSwitchOff' : 'slideSwitchOn');
            ctx.onInteractiveAction('toggleProp', 'backlight');
          }}
        >
          <rect x={-122 * svgScale} y={-37 * svgScale} width={258 * svgScale} height={74 * svgScale} fill={lit ? '#2457D6' : '#263d50'} />
          {[0, 1].map((row) => (
            <g key={`lcd-row-${row}`} fill={lit ? '#3A6BE0' : '#2d455a'}>
              {Array.from({ length: 16 }, (_, column) => (
                <rect
                  key={`lcd-cell-${row}-${column}`}
                  x={(-113 + column * 15) * svgScale}
                  y={(-29 + row * 31) * svgScale}
                  width={14 * svgScale}
                  height={27 * svgScale}
                />
              ))}
            </g>
          ))}
          <g fill={lit ? '#FFFFFF' : '#718399'} fontFamily="monospace" fontSize={21 * svgScale} style={{ pointerEvents: 'none', userSelect: 'none' }}>
            {Array.from(line1).map((char, index) => <text key={`lcd1-${index}`} x={(-106 + index * 15) * svgScale} y={-9 * svgScale} textAnchor="middle">{char}</text>)}
            {Array.from(line2).map((char, index) => <text key={`lcd2-${index}`} x={(-106 + index * 15) * svgScale} y={22 * svgScale} textAnchor="middle">{char}</text>)}
          </g>
          {interactive && <title>{`Toggle LCD backlight · I²C ${address}`}</title>}
        </g>
        {connectorPins.map((pin) => (
          <g key={pin.id}>
            <path d={`M${-162.5 * svgScale} ${pin.y * svgScale}H${-153 * svgScale}`} stroke="#B8C0C8" strokeWidth={3 * svgScale} />
            <circle cx={-153 * svgScale} cy={pin.y * svgScale} r={3 * svgScale} fill="#E0B040" />
            <text x={-147 * svgScale} y={(pin.y + 2.5) * svgScale} fontFamily="sans-serif" fontSize={6.5 * svgScale} fill="#FFFFFF">{pin.label}</text>
          </g>
        ))}
      </g>
    ),
  };
}

function renderSevenSegmentArt(ctx: DeviceArtContext): RenderedDeviceArt {
  const lit = ctx.isRunning ? ctx.simOutput?.segmentBrightness ?? {} : {};
  const intensity = (pin: string) => {
    const brightness = Math.max(0, Math.min(1, lit[pin] ?? 0));
    return brightness < 0.03 ? 0 : 0.62 + 0.38 * Math.sqrt(brightness);
  };
  const glowId = `seven-segment-glow-${ctx.part?.id ?? 'thumbnail'}`;
  const segmentPaths: Record<string, string> = {
    a: 'M-11 -25H11L13.5 -22.5L11 -20H-11L-13.5 -22.5Z',
    b: 'M12 -19L15 -22V-4L12 -1L9 -4V-16Z',
    c: 'M12 1L15 4V22L12 25L9 22V4Z',
    d: 'M-11 20H8L11 23L8 26H-11L-14 23Z',
    e: 'M-15 4L-12 1L-9 4V19L-12 22L-15 19Z',
    f: 'M-15 -19L-12 -22L-9 -19V-4L-12 -1L-15 -4Z',
    g: 'M-9 -2.5H9L12 0L9 2.5H-9L-12 0Z',
  };
  return {
    bounds: { minX: -25, minY: -37.5, maxX: 25, maxY: 37.5 },
    element: (
      <g pointerEvents="none">
        <defs>
          <filter id={glowId} x="-35%" y="-25%" width="170%" height="150%">
            <feGaussianBlur stdDeviation="1.1" />
          </filter>
        </defs>
        <image href="/art/seven-segment.svg" x="-25" y="-37.5" width="50" height="75" preserveAspectRatio="none" />
        <g transform="translate(-2,0) skewX(-9)">
          {Object.entries(segmentPaths).map(([pin, d]) => (
            <g key={pin}>
              <path d={d} fill="#ff2a18" filter={`url(#${glowId})`} opacity={intensity(pin) * 0.72} />
              <path d={d} fill="#ff4938" opacity={intensity(pin)} />
            </g>
          ))}
        </g>
        <circle cx="16.5" cy="23" r="2.6" fill="#ff2a18" filter={`url(#${glowId})`} opacity={intensity('dp') * 0.72} />
        <circle cx="16.5" cy="23" r="2.6" fill="#ff4938" opacity={intensity('dp')} />
      </g>
    ),
  };
}

function renderEsp32DevKitArt(): RenderedDeviceArt {
  const width = 100;
  const height = 203;
  return {
    bounds: { minX: -width / 2, minY: -height / 2, maxX: width / 2, maxY: height / 2 },
    element: (
      <image
        href="/art/esp32-devkit-v1.svg"
        x={-width / 2}
        y={-height / 2}
        width={width}
        height={height}
        preserveAspectRatio="none"
        pointerEvents="none"
      />
    ),
  };
}

const ART_RENDERERS: Record<string, (ctx: DeviceArtContext) => RenderedDeviceArt> = {
  'art/wire-junction.svg': () => ({
    bounds: { minX: -5, minY: -5, maxX: 5, maxY: 5 },
    element: <g />,
  }),
  'art/resistor.svg': renderResistorArt,
  'art/led-rgb.svg': renderRgbLedArt,
  'art/power-supply.svg': renderPowerSupplyArt,
  'art/battery-9v.svg': renderBattery9vArt,
  'art/battery-pack.svg': renderBatteryPackArt,
  'art/capacitor.svg': renderCapacitorArt,
  'art/diode.svg': () => renderDiodeArt(),
  'art/led.svg': renderSingleLedArt,
  'art/potentiometer.svg': renderPotentiometerArt,
  'art/sensor.svg': renderSensorArt,
  'art/ultrasonic.svg': renderSensorArt,
  'art/tilt.svg': renderSensorArt,
  'art/gas.svg': renderSensorArt,
  'art/soil-moisture-probe.svg': renderSensorArt,
  'art/mq2-gas-sensor.svg': renderSensorArt,
  'art/switch.svg': renderSwitchArt,
  'art/push-button.svg': renderPushButtonArt,
  'art/npn-transistor.svg': () => renderNpnTransistorArt(),
  'art/dc-motor.svg': renderDcMotorArt,
  'art/multimeter.svg': renderMultimeterArt,
  'art/gate-and.svg': (ctx) => renderLogicGateArt('and', ctx),
  'art/gate-or.svg': (ctx) => renderLogicGateArt('or', ctx),
  'art/gate-not.svg': (ctx) => renderLogicGateArt('not', ctx),
  'art/gate-nand.svg': (ctx) => renderLogicGateArt('nand', ctx),
  'art/gate-nor.svg': (ctx) => renderLogicGateArt('nor', ctx),
  'art/gate-xor.svg': (ctx) => renderLogicGateArt('xor', ctx),
  'art/gate-xnor.svg': (ctx) => renderLogicGateArt('xnor', ctx),
  'art/gate-buffer.svg': (ctx) => renderLogicGateArt('buffer', ctx),
  'art/arduino-uno.svg': renderArduinoUnoArt,
  'art/arduino-nano.svg': renderArduinoNanoArt,
  'art/arduino-pro-mini.svg': renderArduinoProMiniArt,
  'art/esp32-devkit-v1.svg': renderEsp32DevKitArt,
  'art/rpi-pico.svg': renderRpiPicoArt,
  'art/breadboard.svg': (ctx) => renderBreadboardArt(ctx, false),
  'art/breadboard-supply.svg': (ctx) => renderBreadboardArt(ctx, true),
  'art/keypad-4x4.svg': renderKeypad4x4Art,
  'art/led-matrix-8x8.svg': renderLedMatrix8x8Art,
  'art/i2c-lcd.svg': renderI2cLcdArt,
  'art/seven-segment.svg': renderSevenSegmentArt,
  'art/light-bulb.svg': renderLightBulbArt,
  'art/servo.svg': renderPositionalServoArt,
};

export function getPreviewArtCost(device: DeviceDefinition | undefined): number {
  // Includes the part wrapper. Reserve extra work for renderers that draw registry pins.
  if (!device) return 4;
  const art = normalizeArtPath(device.art);
  if (!device.customSvg?.trim()) {
    if (art === 'art/breadboard.svg' || art === 'art/breadboard-supply.svg') return 8;
    if (!Object.prototype.hasOwnProperty.call(ART_RENDERERS, art)) return 4 + device.pins.length;
  }
  return 256 + 4 * device.pins.length;
}

export function renderDeviceArt(
  artPath: string,
  ctx: DeviceArtContext
): RenderedDeviceArt {
  if (ctx.device.customSvg && ctx.device.customSvg.trim()) {
    const { bounds } = renderFallbackDevice(ctx);
    const { minX, minY, maxX, maxY } = bounds;
    const width = maxX - minX;
    const height = maxY - minY;
    // Render admin artwork as an isolated image in the component's local coordinates.
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${width} ${height}">${ctx.device.customSvg}</svg>`;
    return {
      bounds,
      element: <image x={minX} y={minY} width={width} height={height}
        href={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`} />,
    };
  }
  const renderer = ART_RENDERERS[normalizeArtPath(artPath)];
  return renderer ? renderer(ctx) : renderFallbackDevice(ctx);
}
