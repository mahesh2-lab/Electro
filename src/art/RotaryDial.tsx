"use client";

import React, { useEffect, useRef, useState } from 'react';
import { playSfx } from '../utils/sfx';

export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function roundToStep(val: number, step: number, min: number, max: number): number {
  const precision = step < 0.01 ? 3 : step < 0.1 ? 2 : step < 1 ? 1 : 0;
  const snapped = Math.round((val - min) / step) * step + min;
  return clamp(Number(snapped.toFixed(precision)), min, max);
}

function getDialAngle(el: SVGCircleElement | null, clientX: number, clientY: number) {
  const rect = el?.getBoundingClientRect();
  if (!rect) return { dist: 0, deg: 0, dx: 0, dy: 0 };
  const dx = clientX - (rect.left + rect.width / 2);
  const dy = clientY - (rect.top + rect.height / 2);
  return { dist: Math.hypot(dx, dy), deg: (Math.atan2(dx, -dy) * 180) / Math.PI, dx, dy };
}

interface RotaryDialProps {
  cx: number;
  cy: number;
  radius: number;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: string;
  label: string;
  interactive: boolean;
  activeRing?: boolean;
  pillPlacement?: 'top' | 'bottom' | 'right';
  onActiveChange?: (active: boolean) => void;
  onChange: (value: number, recordHistory: boolean) => void;
}

export const RotaryDial: React.FC<RotaryDialProps> = ({
  cx,
  cy,
  radius,
  value,
  min,
  max,
  step,
  unit,
  label,
  interactive,
  activeRing = true,
  pillPlacement = 'top',
  onActiveChange,
  onChange,
}) => {
  const dialRef = useRef<SVGGElement>(null);
  const hitRef = useRef<SVGCircleElement>(null);
  const [hovered, setHovered] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [focused, setFocused] = useState(false);

  const clampedVal = clamp(value, min, max);
  const ratio = max > min ? (clampedVal - min) / (max - min) : 0;
  const angle = -135 + ratio * 270;
  const lastEmittedRef = useRef(clampedVal);

  useEffect(() => {
    lastEmittedRef.current = clampedVal;
  }, [clampedVal]);

  const emitChange = (nextVal: number, recordHistory: boolean) => {
    if (nextVal !== lastEmittedRef.current) {
      lastEmittedRef.current = nextVal;
      playSfx('knob');
    }
    onChange(nextVal, recordHistory);
  };

  const valueFromArcDeg = (deg: number) =>
    roundToStep(min + ((clamp(deg, -135, 135) + 135) / 270) * (max - min), step, min, max);

  const handlePointerDown = (e: React.PointerEvent<SVGGElement>) => {
    if (!interactive || e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    dialRef.current?.focus();
    setDragging(true);
    onActiveChange?.(true);

    const startX = e.clientX;
    const startY = e.clientY;
    let lastX = e.clientX;
    let lastY = e.clientY;
    let moved = false;
    let recordedHistory = false;
    let accVal = clampedVal;
    const initial = getDialAngle(hitRef.current, e.clientX, e.clientY);
    let lastAngle: number | null = initial.dist >= 6 ? initial.deg : null;

    const emitDragVal = (nextVal: number) => {
      emitChange(nextVal, !recordedHistory);
      recordedHistory = true;
    };

    const onMove = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 3) moved = true;
      const vx = ev.clientX - lastX;
      const vy = ev.clientY - lastY;
      const stepLen = Math.hypot(vx, vy);
      const curr = getDialAngle(hitRef.current, ev.clientX, ev.clientY);

      if (stepLen > 0) {
        const tangentialPx = curr.dist >= 7 ? (vx * -curr.dy + vy * curr.dx) / curr.dist : 0;
        const isCircular =
          curr.dist >= 7 && lastAngle !== null && Math.abs(tangentialPx) >= 0.35 * stepLen;

        if (isCircular && lastAngle !== null) {
          let dA = curr.deg - lastAngle;
          if (dA > 180) dA -= 360;
          if (dA < -180) dA += 360;
          accVal = clamp(accVal + (dA / 270) * (max - min), min, max);
        } else {
          accVal = clamp(accVal + ((vx - vy) / 120) * (max - min), min, max);
        }
      }

      if (curr.dist >= 6) lastAngle = curr.deg;
      lastX = ev.clientX;
      lastY = ev.clientY;
      emitDragVal(roundToStep(accVal, step, min, max));
    };

    const onUp = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setDragging(false);
      if (!focused) onActiveChange?.(false);

      if (!moved) {
        const end = getDialAngle(hitRef.current, ev.clientX, ev.clientY);
        if (end.dist >= 5) {
          emitChange(valueFromArcDeg(end.deg), !recordedHistory);
          return;
        }
      }
      if (moved) emitDragVal(roundToStep(accVal, step, min, max));
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleWheel = (e: React.WheelEvent<SVGGElement>) => {
    if (!interactive) return;
    e.stopPropagation();
    const mult = e.shiftKey ? 5 : 1;
    const dir = e.deltaY < 0 ? 1 : -1;
    emitChange(roundToStep(clampedVal + dir * step * mult, step, min, max), true);
  };

  const handleKeyDown = (e: React.KeyboardEvent<SVGGElement>) => {
    if (!interactive) return;
    const fineStep = step;
    const coarseStep = Math.max(step, Number(((max - min) / 20).toPrecision(2)));
    const deltaStep = e.shiftKey ? fineStep : coarseStep;

    let next: number | null = null;
    if (e.key === 'ArrowUp' || e.key === 'ArrowRight') {
      next = roundToStep(clampedVal + deltaStep, step, min, max);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') {
      next = roundToStep(clampedVal - deltaStep, step, min, max);
    } else if (e.key === 'PageUp') {
      next = roundToStep(clampedVal + coarseStep * 2, step, min, max);
    } else if (e.key === 'PageDown') {
      next = roundToStep(clampedVal - coarseStep * 2, step, min, max);
    } else if (e.key === 'Home') {
      next = min;
    } else if (e.key === 'End') {
      next = max;
    }

    if (next !== null) {
      e.preventDefault();
      e.stopPropagation();
      emitChange(next, true);
    }
  };

  const showRing = activeRing && interactive && (hovered || dragging || focused);
  const precision = step < 0.1 ? 2 : step < 1 ? 1 : 0;
  const formattedVal = `${clampedVal.toFixed(precision)}${unit ? ' ' + unit : ''}`;
  const pillTransform =
    pillPlacement === 'right'
      ? `translate(${radius + 23}, 0)`
      : `translate(0, ${pillPlacement === 'bottom' ? radius + 12 : -radius - 11})`;

  return (
    <g
      ref={dialRef}
      transform={`translate(${cx}, ${cy})`}
      data-dial-control="true"
      role={interactive ? 'slider' : undefined}
      tabIndex={interactive ? 0 : undefined}
      aria-label={interactive ? label : undefined}
      aria-valuemin={interactive ? min : undefined}
      aria-valuemax={interactive ? max : undefined}
      aria-valuenow={interactive ? clampedVal : undefined}
      aria-valuetext={interactive ? formattedVal : undefined}
      style={{ cursor: interactive ? (dragging ? 'grabbing' : 'grab') : 'default', outline: 'none' }}
      onMouseDown={(e) => interactive && e.stopPropagation()}
      onClick={(e) => interactive && e.stopPropagation()}
      onPointerDown={handlePointerDown}
      onWheel={handleWheel}
      onKeyDown={handleKeyDown}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => {
        setFocused(true);
        onActiveChange?.(true);
      }}
      onBlur={() => {
        setFocused(false);
        if (!dragging) onActiveChange?.(false);
      }}
    >
      <circle ref={hitRef} r={radius + 4} fill="transparent" />
      {showRing && (
        <circle
          r={radius + 2.2}
          fill="none"
          stroke={dragging || focused ? '#1e5a8a' : '#6b9ac4'}
          strokeWidth={1.6}
        />
      )}
      <circle r={radius} fill="#4e5251" />
      <circle
        r={radius - 1.3}
        fill="none"
        stroke="#c4c4c4"
        strokeWidth={1.6}
        strokeDasharray="1.2 1.15"
      />
      <circle r={radius - 2.9} fill="#c4c4c4" />
      <g transform={`rotate(${angle})`}>
        <circle cx={0} cy={-(radius - 5.7)} r={1.4} fill="#4e5251" />
      </g>

      {interactive && (dragging || focused) && (
        <g className="cb-dial-pill" transform={pillTransform} style={{ pointerEvents: 'none' }}>
          <rect x={-18} y={-5.8} width={36} height={11} rx={3} fill="#18181b" />
          <text
            x={0}
            y={1.6}
            textAnchor="middle"
            fontSize={5.5}
            fontWeight={700}
            fill="#fafafa"
            fontFamily="JetBrains Mono, monospace"
          >
            {formattedVal}
          </text>
        </g>
      )}
    </g>
  );
};

export type MultimeterMode = 'V' | 'Ω' | 'A';
const MULTIMETER_MODES: MultimeterMode[] = ['V', 'Ω', 'A'];
const MULTIMETER_MODE_LABELS: Record<MultimeterMode, string> = {
  V: 'DC Voltage (V)',
  Ω: 'Resistance (Ω)',
  A: 'DC Current (A)',
};
const MULTIMETER_MODE_ANGLES: Record<MultimeterMode, number> = { V: -50, Ω: 0, A: 50 };
const MODE_STOPS: { id: MultimeterMode; x: number; y: number }[] = [
  { id: 'V', x: -16, y: -4 },
  { id: 'Ω', x: 0, y: -8 },
  { id: 'A', x: 16, y: -4 },
];

export const MultimeterModeDial: React.FC<{
  mode: MultimeterMode;
  interactive: boolean;
  onChange: (nextMode: MultimeterMode) => void;
}> = ({ mode, interactive, onChange }) => {
  const [dragging, setDragging] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const hitRef = useRef<SVGCircleElement | null>(null);
  const dialRef = useRef<SVGGElement | null>(null);

  const activeMode: MultimeterMode = MULTIMETER_MODES.includes(mode) ? mode : 'V';
  const modeIndex = MULTIMETER_MODES.indexOf(activeMode);
  const dialRot = MULTIMETER_MODE_ANGLES[activeMode];

  const modeFromClient = (clientX: number, clientY: number): MultimeterMode | null => {
    const { dist, deg } = getDialAngle(hitRef.current, clientX, clientY);
    if (dist < 4) return null;
    if (deg <= -25) return 'V';
    if (deg >= 25) return 'A';
    return 'Ω';
  };

  const handlePointerDown = (e: React.PointerEvent<SVGGElement>) => {
    if (!interactive || e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    dialRef.current?.focus();
    setDragging(true);

    const startX = e.clientX;
    const startY = e.clientY;
    let moved = false;
    let lastEmitted: MultimeterMode = activeMode;

    const onMove = (ev: PointerEvent) => {
      if (Math.hypot(ev.clientX - startX, ev.clientY - startY) > 3) moved = true;
      const next = modeFromClient(ev.clientX, ev.clientY);
      if (next && next !== lastEmitted) {
        lastEmitted = next;
        playSfx('multimeter');
        onChange(next);
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      setDragging(false);
      if (!moved) {
        playSfx('multimeter');
        onChange(MULTIMETER_MODES[(modeIndex + 1) % MULTIMETER_MODES.length]);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const handleKeyDown = (e: React.KeyboardEvent<SVGGElement>) => {
    if (!interactive) return;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') nextIdx = Math.max(0, modeIndex - 1);
    else if (e.key === 'ArrowRight' || e.key === 'ArrowDown')
      nextIdx = Math.min(MULTIMETER_MODES.length - 1, modeIndex + 1);
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = MULTIMETER_MODES.length - 1;
    else if (e.key === ' ' || e.key === 'Enter') nextIdx = (modeIndex + 1) % MULTIMETER_MODES.length;

    if (nextIdx !== null) {
      e.preventDefault();
      e.stopPropagation();
      const nextMode = MULTIMETER_MODES[nextIdx];
      if (nextMode !== activeMode) {
        playSfx('multimeter');
        onChange(nextMode);
      }
    }
  };

  const showRing = interactive && (hovered || dragging || focused);

  return (
    <g>
      {MODE_STOPS.map((stop) => (
        <g
          key={stop.id}
          style={{ cursor: interactive ? 'pointer' : 'default' }}
          onMouseDown={(e) => interactive && e.stopPropagation()}
          onPointerDown={(e) => interactive && e.stopPropagation()}
          onClick={(e) => {
            if (!interactive) return;
            e.stopPropagation();
            if (activeMode !== stop.id) {
              playSfx('multimeter');
              onChange(stop.id);
            }
          }}
        >
          {interactive && <circle cx={stop.x} cy={stop.y - 1.8} r={6} fill="transparent" />}
          <text
            x={stop.x}
            y={stop.y}
            textAnchor="middle"
            fontSize={5.4}
            fontWeight={700}
            fill={activeMode === stop.id ? '#f5c142' : '#9aa3ae'}
            fontFamily="Inter, sans-serif"
          >
            {stop.id}
          </text>
        </g>
      ))}

      <g
        ref={dialRef}
        transform="translate(0, 4)"
        tabIndex={interactive ? 0 : undefined}
        role={interactive ? 'slider' : undefined}
        aria-label={interactive ? 'Multimeter Mode' : undefined}
        aria-valuemin={interactive ? 0 : undefined}
        aria-valuemax={interactive ? 2 : undefined}
        aria-valuenow={interactive ? modeIndex : undefined}
        aria-valuetext={interactive ? MULTIMETER_MODE_LABELS[activeMode] : undefined}
        style={{
          cursor: interactive ? (dragging ? 'grabbing' : 'pointer') : 'default',
          outline: 'none',
        }}
        onPointerDown={handlePointerDown}
        onMouseDown={(e) => interactive && e.stopPropagation()}
        onClick={(e) => interactive && e.stopPropagation()}
        onKeyDown={handleKeyDown}
        onPointerEnter={() => setHovered(true)}
        onPointerLeave={() => setHovered(false)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      >
        <circle ref={hitRef} r={14} fill="transparent" />
        {showRing && (
          <circle
            r={12.4}
            fill="none"
            stroke={dragging || focused ? '#1e5a8a' : '#6b9ac4'}
            strokeWidth={1.5}
          />
        )}
        <circle r={10.5} fill="#434952" stroke="#5b626d" strokeWidth={0.8} />
        <g
          style={{
            transform: `rotate(${dialRot}deg)`,
            transition: dragging ? 'none' : 'transform var(--dur-fast) var(--ease-out)',
          }}
        >
          <rect x={-2} y={-9.2} width={4} height={18.4} rx={1.5} fill="#5c636e" />
          <polygon points="-1.4,-8.6 1.4,-8.6 0,-10.2" fill="#e4a91a" />
          <line x1={0} y1={-8} x2={0} y2={-2} stroke="#e4a91a" strokeWidth={1.6} strokeLinecap="round" />
        </g>

        {interactive && (dragging || focused) && (
          <g className="cb-dial-pill" transform="translate(0, -19.5)" style={{ pointerEvents: 'none' }}>
            <rect x={-11} y={-6} width={22} height={9.5} rx={2.5} fill="#18181b" />
            <text
              x={0}
              y={0.8}
              textAnchor="middle"
              fontSize={5.2}
              fontWeight={700}
              fill="#fafafa"
              fontFamily="JetBrains Mono, monospace"
            >
              {activeMode}
            </text>
          </g>
        )}
      </g>
    </g>
  );
};
