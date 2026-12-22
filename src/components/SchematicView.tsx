"use client";

import { ErrorNotice } from "./ui/ErrorState";

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FileCode2,
  FileDown,
  Scan,
  Workflow,
} from 'lucide-react';
import { useCircuitStore } from '../store/useCircuitStore';
import { Point } from '../types/circuit';
import { isEditableTarget } from '../utils/dom';
import { routeSchematicCircuit } from '../utils/schematicLayout';
import { downloadSvgAsPdf, downloadSvgFile } from '../utils/pdfExport';
import { CanvasZoomControls } from './CanvasZoomControls';
import { BRAND_NAME } from '../lib/brand';
import {
  CanvasLoadingOverlay,
  LoadingButton,
  ThreeNodeLoader,
} from './ui/CircuitLoader';

const SHEET_W = 980;
const SHEET_H = 680;
const OUTER_PAD = 16;
const MARGIN = 18;
const INNER_X = OUTER_PAD + MARGIN; // 34
const INNER_Y = OUTER_PAD + MARGIN; // 34
const INNER_W = SHEET_W - INNER_X * 2; // 912
const INNER_H = SHEET_H - INNER_Y * 2; // 612

const FRAME_RED = '#dc4a4a';
const WIRE_TEAL = '#0f9d8a';
const LABEL_INK = '#475569';
const COLS = ['1', '2', '3', '4', '5', '6'];
const ROWS = ['A', 'B', 'C', 'D', 'E'];

export const SchematicView: React.FC = () => {
  const stageRef = useRef<HTMLDivElement>(null);
  const sheetSvgRef = useRef<SVGSVGElement>(null);

  const projectName = useCircuitStore((s) => s.projectName);
  const parts = useCircuitStore((s) => s.parts);
  const wires = useCircuitStore((s) => s.wires);
  const deviceMap = useCircuitStore((s) => s.deviceMap);
  const devicesLoading = useCircuitStore((s) => s.devicesLoading);
  const projectLoading = useCircuitStore((s) => s.projectLoading);
  const isSimulating = useCircuitStore((s) => s.isSimulating);
  const simulationResult = useCircuitStore((s) => s.simulationResult);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [dragging, setDragging] = useState<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const fitSheet = () => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width < 100 || rect.height < 100) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    const pad = 28;
    const scale = Math.min(
      (rect.width - pad * 2) / SHEET_W,
      (rect.height - pad * 2) / SHEET_H,
      1.15
    );
    setZoom(Math.max(0.35, Math.round(scale * 100) / 100));
    setPan({ x: 0, y: 0 });
  };

  useEffect(() => {
    fitSheet();
    const onResize = () => fitSheet();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;
      if (e.key === 'f' || e.key === 'F' || e.key === '0') {
        e.preventDefault();
        fitSheet();
      } else if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setZoom((z) => Math.min(10, +(z * 1.15).toFixed(3)));
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        setZoom((z) => Math.max(0.35, +(z / 1.15).toFixed(3)));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const scene = useMemo(
    () =>
      routeSchematicCircuit(
        parts,
        wires,
        deviceMap,
        simulationResult,
        isSimulating
      ),
    [parts, wires, deviceMap, simulationResult, isSimulating]
  );

  // Center and nicely scale the routed schematic inside the engineering sheet frame
  const contentTransform = useMemo(() => {
    if (scene.nodes.length === 0) {
      return { scale: 1, tx: SHEET_W / 2, ty: SHEET_H / 2 };
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const node of scene.nodes) {
      minX = Math.min(minX, node.bounds.minX - 24);
      minY = Math.min(minY, node.bounds.minY - 24);
      maxX = Math.max(maxX, node.bounds.maxX + 24);
      maxY = Math.max(maxY, node.bounds.maxY + 24);
    }

    for (const rw of scene.wires) {
      for (const pt of rw.points) {
        minX = Math.min(minX, pt.x - 14);
        minY = Math.min(minY, pt.y - 14);
        maxX = Math.max(maxX, pt.x + 14);
        maxY = Math.max(maxY, pt.y + 14);
      }
    }

    for (const flag of scene.powerFlags) {
      minX = Math.min(minX, flag.x - 20);
      maxX = Math.max(maxX, flag.x + 20);
      minY = Math.min(minY, flag.direction === 'up' ? flag.y - 34 : flag.y - 10);
      maxY = Math.max(maxY, flag.direction === 'down' ? flag.y + 34 : flag.y + 10);
    }

    const contentW = Math.max(80, maxX - minX);
    const contentH = Math.max(80, maxY - minY);
    const availW = INNER_W - 100;
    const availH = INNER_H - 120;
    const scale = Math.min(1.45, availW / contentW, availH / contentH);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    const targetCx = INNER_X + INNER_W / 2;
    const targetCy = INNER_Y + (INNER_H - 44) / 2;

    return {
      scale,
      tx: targetCx - cx * scale,
      ty: targetCy - cy * scale,
    };
  }, [scene]);

  const [dateStr, setDateStr] = useState('');

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDateStr(
        new Date().toLocaleString([], {
          year: 'numeric',
          month: 'numeric',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          second: '2-digit',
        })
      );
    }, 0);
    return () => window.clearTimeout(t);
  }, [projectName, parts.length, wires.length]);

  const safeFileSlug =
    (projectName || 'circuit')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'circuit';

  const handleDownloadPdf = async () => {
    if (!sheetSvgRef.current || exportingPdf) return;
    setExportError(null);
    setExportingPdf(true);
    try {
      await downloadSvgAsPdf(sheetSvgRef.current, `${safeFileSlug}-schematic.pdf`);
    } catch {
      setExportError("PDF export failed. Try again or download the SVG instead.");
    } finally {
      setExportingPdf(false);
    }
  };

  const handleDownloadSvg = () => {
    if (!sheetSvgRef.current) return;
    setExportError(null);
    try { downloadSvgFile(sheetSvgRef.current, `${safeFileSlug}-schematic.svg`); }
    catch { setExportError("SVG export failed. Try again."); }
  };

  return (
    <section className="cb-schematic-view" aria-label="Schematic View">
      {exportError && <ErrorNotice title="Export failed" message={exportError} onDismiss={() => setExportError(null)} />}
      <div className="cb-schematic-bar">
        <div className="cb-schematic-bar-left">
          <Workflow size={15} strokeWidth={1.75} className="cb-schematic-bar-icon" />
          <h1 className="cb-schematic-title">Schematic View</h1>
          <span className="cb-schematic-meta">
            {parts.length} {parts.length === 1 ? 'component' : 'components'} · {wires.length}{' '}
            {wires.length === 1 ? 'net' : 'nets'}
          </span>
          {isSimulating && (
            <span
              className="cb-status-pill cb-status-pill--sim"
              role="status"
              aria-live="polite"
            >
              <ThreeNodeLoader decorative variant="sim" />
              <span>Simulation running.</span>
            </span>
          )}
        </div>
        <div className="cb-schematic-bar-actions">
          <button
            type="button"
            className="cb-file-btn"
            onClick={handleDownloadSvg}
            title="Download schematic as vector SVG"
          >
            <FileCode2 size={14} strokeWidth={1.75} />
            <span>Download .SVG</span>
          </button>
          <LoadingButton
            className="cb-file-btn cb-schematic-pdf-btn"
            onClick={handleDownloadPdf}
            loading={exportingPdf}
            loadingLabel="Exporting schematic PDF…"
            loaderVariant="ink"
            title="Download schematic sheet as PDF"
          >
            <FileDown size={14} strokeWidth={1.75} aria-hidden="true" />
            <span>Download .PDF</span>
          </LoadingButton>
        </div>
      </div>

      <div
        ref={stageRef}
        className="cb-schematic-stage"
        style={{ cursor: dragging ? 'grabbing' : 'grab' }}
        onWheel={(e) => {
          e.preventDefault();
          const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
          setZoom((z) => Math.min(10, Math.max(0.35, +(z * factor).toFixed(3))));
        }}
        onMouseDown={(e) => {
          if (e.button !== 0) return;
          setDragging({
            startX: e.clientX,
            startY: e.clientY,
            origX: pan.x,
            origY: pan.y,
          });
        }}
        onMouseMove={(e) => {
          if (!dragging) return;
          setPan({
            x: dragging.origX + (e.clientX - dragging.startX),
            y: dragging.origY + (e.clientY - dragging.startY),
          });
        }}
        onMouseUp={() => setDragging(null)}
        onMouseLeave={() => setDragging(null)}
      >
        <button
          type="button"
          className="cb-schematic-fit-circle"
          title="Fit schematic to window (F)"
          aria-label="Fit schematic to window"
          onMouseDown={(e) => e.stopPropagation()}
          onClick={fitSheet}
        >
          <Scan size={16} strokeWidth={1.75} />
        </button>

        <div
          className="cb-schematic-paper"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          }}
        >
          <svg
            ref={sheetSvgRef}
            className="cb-schematic-sheet-svg"
            viewBox={`0 0 ${SHEET_W} ${SHEET_H}`}
            width={SHEET_W}
            height={SHEET_H}
          >
            <rect width={SHEET_W} height={SHEET_H} fill="#ffffff" />

            {/* Outer & Inner Engineering Sheet Border */}
            <rect
              x={OUTER_PAD}
              y={OUTER_PAD}
              width={SHEET_W - OUTER_PAD * 2}
              height={SHEET_H - OUTER_PAD * 2}
              fill="none"
              stroke={FRAME_RED}
              strokeWidth={0.9}
            />
            <rect
              x={INNER_X}
              y={INNER_Y}
              width={INNER_W}
              height={INNER_H}
              fill="none"
              stroke={FRAME_RED}
              strokeWidth={0.9}
            />

            {/* Column grid zone labels (1..6) */}
            {COLS.map((col, idx) => {
              const colW = INNER_W / COLS.length;
              const cx = INNER_X + colW * (idx + 0.5);
              const dividerX = INNER_X + colW * idx;
              return (
                <g key={`col-${col}`}>
                  {idx > 0 && (
                    <>
                      <line
                        x1={dividerX}
                        y1={OUTER_PAD}
                        x2={dividerX}
                        y2={INNER_Y}
                        stroke={FRAME_RED}
                        strokeWidth={0.8}
                      />
                      <line
                        x1={dividerX}
                        y1={INNER_Y + INNER_H}
                        x2={dividerX}
                        y2={SHEET_H - OUTER_PAD}
                        stroke={FRAME_RED}
                        strokeWidth={0.8}
                      />
                    </>
                  )}
                  <text
                    x={cx}
                    y={OUTER_PAD + 12.5}
                    textAnchor="middle"
                    fontSize={9}
                    fontFamily="Inter, sans-serif"
                    fill={FRAME_RED}
                  >
                    {col}
                  </text>
                  <text
                    x={cx}
                    y={INNER_Y + INNER_H + 12.5}
                    textAnchor="middle"
                    fontSize={9}
                    fontFamily="Inter, sans-serif"
                    fill={FRAME_RED}
                  >
                    {col}
                  </text>
                </g>
              );
            })}

            {/* Row grid zone labels (A..E) */}
            {ROWS.map((row, idx) => {
              const rowH = INNER_H / ROWS.length;
              const cy = INNER_Y + rowH * (idx + 0.5) + 3;
              const dividerY = INNER_Y + rowH * idx;
              return (
                <g key={`row-${row}`}>
                  {idx > 0 && (
                    <>
                      <line
                        x1={OUTER_PAD}
                        y1={dividerY}
                        x2={INNER_X}
                        y2={dividerY}
                        stroke={FRAME_RED}
                        strokeWidth={0.8}
                      />
                      <line
                        x1={INNER_X + INNER_W}
                        y1={dividerY}
                        x2={SHEET_W - OUTER_PAD}
                        y2={dividerY}
                        stroke={FRAME_RED}
                        strokeWidth={0.8}
                      />
                    </>
                  )}
                  <text
                    x={OUTER_PAD + 9}
                    y={cy}
                    textAnchor="middle"
                    fontSize={9}
                    fontFamily="Inter, sans-serif"
                    fill={FRAME_RED}
                  >
                    {row}
                  </text>
                  <text
                    x={INNER_X + INNER_W + 9}
                    y={cy}
                    textAnchor="middle"
                    fontSize={9}
                    fontFamily="Inter, sans-serif"
                    fill={FRAME_RED}
                  >
                    {row}
                  </text>
                </g>
              );
            })}

            {/* Centered Standard IEEE/IEC Schematic Diagram */}
            {scene.nodes.length === 0 ? (
              <text
                x={SHEET_W / 2}
                y={SHEET_H / 2}
                textAnchor="middle"
                fontSize={13}
                fill="#94a3b8"
                fontFamily="Inter, sans-serif"
              >
                No components in circuit yet. Switch to Circuit tab to add parts.
              </text>
            ) : (
              <g
                transform={`translate(${contentTransform.tx}, ${contentTransform.ty}) scale(${contentTransform.scale})`}
              >
                {/* Obstacle-avoiding orthogonal schematic wires in teal */}
                {scene.wires.map((rw) => (
                  <path
                    key={rw.wire.id}
                    data-schematic-wire={rw.wire.id}
                    d={rw.d}
                    fill="none"
                    stroke={WIRE_TEAL}
                    strokeWidth={1.5}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ))}

                {/* Solder junction dots */}
                {scene.junctions.map((j, idx) => (
                  <circle
                    key={`j-${idx}`}
                    cx={j.x}
                    cy={j.y}
                    r={2.2}
                    fill={WIRE_TEAL}
                  />
                ))}

                {/* Power rail & return net port flags (e.g. PS1+, PS1-) */}
                {scene.powerFlags.map((flag, idx) => {
                  const isUp = flag.direction === 'up';
                  const tipY = isUp ? flag.y - 16 : flag.y + 16;
                  const wingY = isUp ? tipY + 5 : tipY - 5;
                  const textY = isUp ? tipY - 5 : tipY + 12;
                  return (
                    <g key={`flag-${idx}`} data-schematic-flag={flag.label}>
                      <line
                        x1={flag.x}
                        y1={flag.y}
                        x2={flag.x}
                        y2={tipY}
                        stroke={FRAME_RED}
                        strokeWidth={1.3}
                      />
                      <polyline
                        points={`${flag.x - 4},${wingY} ${flag.x},${tipY} ${flag.x + 4},${wingY}`}
                        fill="none"
                        stroke={FRAME_RED}
                        strokeWidth={1.3}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                      <text
                        x={flag.x}
                        y={textY}
                        textAnchor="middle"
                        fontSize={8}
                        fontWeight={600}
                        fill={LABEL_INK}
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {flag.label}
                      </text>
                    </g>
                  );
                })}

                {/* Standard IEEE/IEC component symbols */}
                {scene.nodes.map(({ part, x, y, symbol, bounds, label }) => {
                  const isVerticalShape =
                    bounds.maxY - bounds.minY > bounds.maxX - bounds.minX;
                  return (
                    <g key={part.id} data-schematic-part={part.id}>
                      <g transform={`translate(${x}, ${y}) rotate(${part.rotation})`}>
                        {symbol.element}
                      </g>
                      {isVerticalShape ? (
                        <>
                          <text
                            x={bounds.maxX + 6}
                            y={(bounds.minY + bounds.maxY) / 2 - 2}
                            textAnchor="start"
                            fontSize={8.5}
                            fontWeight={600}
                            fill={LABEL_INK}
                            stroke="#ffffff"
                            strokeWidth={2.5}
                            paintOrder="stroke"
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {label}
                          </text>
                          {symbol.valueLabel && (
                            <text
                              x={bounds.maxX + 6}
                              y={(bounds.minY + bounds.maxY) / 2 + 8}
                              textAnchor="start"
                              fontSize={7.5}
                              fill="#64748b"
                              stroke="#ffffff"
                              strokeWidth={2.5}
                              paintOrder="stroke"
                              fontFamily="JetBrains Mono, monospace"
                            >
                              {symbol.valueLabel}
                            </text>
                          )}
                        </>
                      ) : (
                        <>
                          <text
                            x={(bounds.minX + bounds.maxX) / 2}
                            y={bounds.minY - 5}
                            textAnchor="middle"
                            fontSize={8.5}
                            fontWeight={600}
                            fill={LABEL_INK}
                            stroke="#ffffff"
                            strokeWidth={2.5}
                            paintOrder="stroke"
                            fontFamily="JetBrains Mono, monospace"
                          >
                            {label}
                          </text>
                          {symbol.valueLabel && (
                            <text
                              x={(bounds.minX + bounds.maxX) / 2}
                              y={bounds.maxY + 10}
                              textAnchor="middle"
                              fontSize={7.5}
                              fill="#64748b"
                              stroke="#ffffff"
                              strokeWidth={2.5}
                              paintOrder="stroke"
                              fontFamily="JetBrains Mono, monospace"
                            >
                              {symbol.valueLabel}
                            </text>
                          )}
                        </>
                      )}
                    </g>
                  );
                })}
              </g>
            )}

            {/* Bottom-left Credit */}
            <text
              x={INNER_X + 10}
              y={INNER_Y + INNER_H - 12}
              fontSize={9.5}
              fontFamily="Inter, sans-serif"
              fill={FRAME_RED}
            >
              {`Made with ${BRAND_NAME}`}
            </text>

            {/* Bottom-right Engineering Title Block */}
            <g>
              <rect
                x={576}
                y={INNER_Y + INNER_H - 58}
                width={INNER_X + INNER_W - 576}
                height={58}
                fill="#ffffff"
                stroke={FRAME_RED}
                strokeWidth={0.9}
              />
              <line
                x1={576}
                y1={INNER_Y + INNER_H - 29}
                x2={INNER_X + INNER_W}
                y2={INNER_Y + INNER_H - 29}
                stroke={FRAME_RED}
                strokeWidth={0.8}
              />
              <text
                x={588}
                y={INNER_Y + INNER_H - 40}
                fontSize={10}
                fontFamily="Inter, sans-serif"
                fill={FRAME_RED}
              >
                Title:   {projectName.slice(0, 42)}
              </text>
              <text
                x={588}
                y={INNER_Y + INNER_H - 11}
                fontSize={10}
                fontFamily="Inter, sans-serif"
                fill={FRAME_RED}
              >
                Date:   {dateStr}
              </text>
              <text
                x={INNER_X + INNER_W - 12}
                y={INNER_Y + INNER_H - 11}
                textAnchor="end"
                fontSize={10}
                fontFamily="Inter, sans-serif"
                fill={FRAME_RED}
              >
                Sheet:   1/1
              </text>
            </g>
          </svg>
        </div>

        <CanvasZoomControls
          zoom={zoom}
          stopMouseDown
          onZoomOut={() => setZoom((z) => Math.max(0.35, +(z / 1.15).toFixed(3)))}
          onZoomIn={() => setZoom((z) => Math.min(10, +(z * 1.15).toFixed(3)))}
          onFit={fitSheet}
        />

        {devicesLoading && !projectLoading && (
          <CanvasLoadingOverlay label="Generating schematic…" />
        )}
      </div>
    </section>
  );
};
