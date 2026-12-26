import type { ComponentSimOutput, DeviceDefinition, PlacedPart } from '../types/circuit';

export interface ArtBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface DeviceArtContext {
  device: DeviceDefinition;
  part?: PlacedPart;
  preview?: boolean;
  simOutput?: ComponentSimOutput;
  isRunning?: boolean;
  onInteractiveAction?: (action: string, payload?: unknown) => void;
}

export interface RenderedDeviceArt {
  element: React.ReactNode;
  bounds: ArtBounds;
  selectionOutline?: React.ReactNode;
  sparkAnchor?: { x: number; y: number };
}

export function makeSvgUid(ctx: DeviceArtContext): string {
  return (ctx.part?.id ?? `pv-${ctx.device.id}`).replace(/[^a-zA-Z0-9_-]/g, '_');
}
