export type MicrocontrollerArchitecture = 'avr' | 'xtensa' | 'arm';

export type McuPinCapability =
  | 'digital'
  | 'analog'
  | 'pwm'
  | 'uart_rx'
  | 'uart_tx'
  | 'spi'
  | 'i2c'
  | 'power'
  | 'ground'
  | 'reset'
  | 'aref'
  | 'ioref';

export type McuPinMode =
  | 'input'
  | 'input_pullup'
  | 'output_low'
  | 'output_high'
  | 'analog'
  | 'power'
  | 'ground'
  | 'disconnected';

export type AvrPortName = 'B' | 'C' | 'D';

export interface McuPinDefinition {
  /** CircuitBench DevicePin id (e.g. 'd13', 'a0', '5v', 'gnd1') */
  pinId: string;
  /** Human-readable pin label */
  label: string;
  /** Schematic/board pin number if applicable (e.g. 0..13 for digital, 14..19 for A0..A5) */
  arduinoPin?: number;
  /** Port name for GPIO-backed pins */
  port?: AvrPortName;
  /** Bit index (0..7) within port */
  bit?: number;
  /** ADC channel index (0..7) for analog-capable pins */
  adcChannel?: number;
  /** Hardware PWM timer identifier (e.g. 'OC0A', 'OC1A', 'OC2B') */
  pwmTimer?: string;
  /** Supported capabilities */
  capabilities: readonly McuPinCapability[];
}

export interface MicrocontrollerBoardDefinition {
  id: string;
  deviceId: string;
  name: string;
  mcu: string;
  architecture: MicrocontrollerArchitecture;
  fqbn: string;
  clockHz: number;
  vcc: number;
  flashBytes: number;
  sramBytes: number;
  eepromBytes: number;
  adcResolutionBits: number;
  pins: readonly McuPinDefinition[];
}

export interface McuPinElectricalState {
  pinId: string;
  mode: McuPinMode;
  /** Target output voltage in Volts (e.g. 5.0 for HIGH, 0.0 for LOW) */
  drivenVoltage: number;
  /** Duty cycle 0..1 measured over the execution slice (1 = steady HIGH, 0 = steady LOW) */
  dutyCycle: number;
  /** Estimated PWM frequency in Hz when 0 < dutyCycle < 1 */
  pwmFrequencyHz?: number;
  /** Driver/input impedance in Ohms */
  impedanceOhms: number;
  /** True when input pin has no external circuit connection */
  floating?: boolean;
  /** Logic read value currently sampled by the MCU (for diagnostics) */
  sampledHigh?: boolean;
}

export interface McuExecutionSliceResult {
  cyclesExecuted: number;
  totalCycles: number;
  simTimeMs: number;
  pinStates: Record<string, McuPinElectricalState>;
  serialTxBytes: number[];
  txActive: boolean;
  rxActive: boolean;
  baudRate: number;
  builtInLedHigh: boolean;
  builtInLedDuty: number;
  pc: number;
  haltReason?: string;
  runtimeError?: string;
}

export interface McuRuntimeSnapshot {
  boardId: string;
  initialized: boolean;
  running: boolean;
  paused: boolean;
  firmwareLoaded: boolean;
  totalCycles: number;
  simTimeMs: number;
  pc: number;
  baudRate: number;
  pinStates: Record<string, McuPinElectricalState>;
}

export interface McuRuntimeDiagnostics {
  boardId: string;
  mcu: string;
  clockHz: number;
  totalCycles: number;
  simTimeMs: number;
  pc: number;
  sp: number;
  sreg: number;
  baudRate: number;
  floatingInputPins: string[];
  adcVoltages: Record<string, number>;
  lastError: string | null;
}

export interface MicrocontrollerRuntime {
  readonly boardId: string;
  readonly board: MicrocontrollerBoardDefinition;
  loadFirmware(intelHex: string): void;
  initialize(): void;
  executeCycles(maxCycles: number): McuExecutionSliceResult;
  stepInstruction(): McuExecutionSliceResult;
  pause(): void;
  resume(): void;
  reset(): void;
  dispose(): void;
  setPinInputVoltages(
    voltages: Record<string, number>,
    connectedPins?: Record<string, boolean>,
    vcc?: number,
    aref?: number
  ): void;
  sendSerialBytes(bytes: readonly number[]): void;
  getState(): McuRuntimeSnapshot;
  getDiagnostics(): McuRuntimeDiagnostics;
}
