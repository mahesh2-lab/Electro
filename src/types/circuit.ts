export type ViewMode = 'circuit' | 'schematic' | 'components' | 'admin';

export type WireStyle = 'orthogonal' | 'straight' | 'curved';

export type PropertyValue = number | boolean | string;

export interface DevicePin {
  id: string;
  name: string;
  /** Local coordinates relative to device origin (0, 0) */
  x: number;
  y: number;
}

export interface DeviceProperty {
  id: string;
  label: string;
  type: 'number' | 'boolean' | 'select' | 'string';
  unit?: string;
  default: number | boolean | string;
  min?: number;
  max?: number;
  step?: number;
  options?: { label: string; value: string }[];
}

export interface DeviceDefinition {
  id: string;
  name: string;
  category: string;
  refPrefix: string;
  model: string;
  art: string;
  pins: DevicePin[];
  properties: DeviceProperty[];
  /** Optional custom SVG inner markup for user-created Admin components */
  customSvg?: string;
}

export interface DevicesRegistryFile {
  version: number;
  devices: DeviceDefinition[];
}

export interface PlacedPart {
  id: string;
  deviceId: string;
  /** Optional user-defined component name / reference shown in info card, BOM, and schematic */
  name?: string;
  x: number;
  y: number;
  /** Rotation in degrees: 0, 90, 180, 270 */
  rotation: number;
  properties: Record<string, number | boolean | string>;
}

export interface Point {
  x: number;
  y: number;
}

export interface WireEndpoint {
  partId: string;
  pinId: string;
}

export interface Wire {
  id: string;
  from: WireEndpoint;
  to: WireEndpoint;
  points: Point[];
  color: string;
  style: WireStyle;
}

export interface StickyNote {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  width: number;
  height: number;
}

export interface ViewportState {
  panX: number;
  panY: number;
  zoom: number;
}

export type WarningSeverity = 'error' | 'warning' | 'info';

export interface SimulationWarning {
  id: string;
  severity: WarningSeverity;
  code:
    | 'SHORT_CIRCUIT'
    | 'MISSING_POWER'
    | 'MISSING_GROUND'
    | 'OVERCURRENT'
    | 'OVERPOWER'
    | 'FLOATING_PIN'
    | 'UNKNOWN_MODEL';
  message: string;
  partIds?: string[];
  componentIds?: string[];
}

export interface ComponentSimOutput {
  pinVoltages: Record<string, number>;
  /** Keyed by pinId or branch name */
  currents: Record<string, number>;
  /** Power dissipation in Watts */
  powerWatts?: number;
  /** Supply metrics */
  supplyVoltage?: number;
  supplyCurrent?: number;
  supplyMode?: 'CV' | 'CC' | 'OFF';
  /** Single-channel LED brightness 0..1 */
  ledBrightness?: number;
  /** RGB LED per-channel brightness 0..1 */
  rgbBrightness?: { r: number; g: number; b: number };
  /** DC motor speed in RPM */
  motorRpm?: number;
  /** Multimeter readout */
  meterValue?: number;
  meterUnit?: string;
  /** Digital logic gate pin states when simulating */
  logicInputs?: Record<string, boolean>;
  logicOutput?: boolean;
  /** Microcontroller board visual indicators */
  mcuPowered?: boolean;
  mcuLedBrightness?: number;
  mcuTxActive?: boolean;
  mcuRxActive?: boolean;
  mcuPinModes?: Record<string, string>;
  /** General fault/overcurrent flag */
  overcurrent?: boolean;
}

export interface SimulationResult {
  running: boolean;
  converged: boolean;
  iterations: number;
  nodeVoltages: Record<string, number>;
  /** Map from `${partId}:${pinId}` -> netId */
  pinNetMap: Record<string, string>;
  componentOutputs: Record<string, ComponentSimOutput>;
  warnings: SimulationWarning[];
  netlistText: string;
}

export interface ProjectSnapshot {
  projectName: string;
  parts: PlacedPart[];
  wires: Wire[];
  notes: StickyNote[];
}

export interface SavedProject {
  version: 1;
  name: string;
  updatedAt: string;
  parts: PlacedPart[];
  wires: Wire[];
  notes: StickyNote[];
  viewport?: ViewportState;
}
