export type McuArchitecture =
  | 'avr'
  | 'arm-cortex-m0plus'
  | 'arm-cortex-m33'
  | 'arm-cortex-m3'
  | 'xtensa-lx6'
  | 'xtensa-lx7'
  | 'riscv32'
  | 'arm'
  | 'xtensa';

/** Backward-compatible alias */
export type MicrocontrollerArchitecture = McuArchitecture;

export type FirmwareFormat = 'intel-hex' | 'elf' | 'bin' | 'uf2';

export type ToolchainId =
  | 'arduino-cli-avr'
  | 'arduino-cli-rp2040'
  | 'pico-sdk'
  | 'esp-idf'
  | 'arduino-cli-esp32'
  | 'stm32-arm-gcc'
  | 'custom';

export type FrameworkId =
  | 'arduino'
  | 'pico-sdk'
  | 'esp-idf'
  | 'stm32-hal'
  | 'cmsis';

export type PeripheralKind =
  | 'gpio'
  | 'adc'
  | 'pwm'
  | 'uart'
  | 'i2c'
  | 'spi'
  | 'timers'
  | 'interrupts'
  | 'wifi'
  | 'ble'
  | 'dac'
  | 'touch'
  | 'eeprom'
  | 'watchdog';

export type PeripheralSupportLevel = 'emulated' | 'partial' | 'unsupported';

export type BoardSupportStatus = 'supported' | 'experimental' | 'planned';

export type ExecutionMode = 'browser-worker' | 'server-sandbox';

export interface FirmwareArtifactMetadata {
  hash?: string;
  entryPoint?: number;
  flashBytesUsed?: number;
  flashBytesMax?: number;
  sramBytesUsed?: number;
  sramBytesMax?: number;
  compiledAt?: string;
}

export interface FirmwareArtifact {
  format: FirmwareFormat;
  boardId: string;
  toolchainId: ToolchainId;
  target?: string;
  /** UTF-8 text (e.g. Intel HEX) or base64 binary image (ELF, BIN, UF2) */
  payload: string;
  encoding: 'utf-8' | 'base64';
  metadata?: FirmwareArtifactMetadata;
}

export interface ToolchainTargetDefinition {
  id: ToolchainId;
  label: string;
  framework: FrameworkId;
  /** Backend build target identifier (e.g. Arduino FQBN 'arduino:avr:uno') */
  targetId: string;
  outputFormat: FirmwareFormat;
  sourceExtensions: readonly string[];
}

export interface RuntimeCapabilities {
  executionMode: ExecutionMode;
  supportedFirmwareFormats: readonly FirmwareFormat[];
  canStepInstruction: boolean;
  canStepCycles: boolean;
  canPauseResume: boolean;
  hasSerialMonitor: boolean;
  supportsPullUp: boolean;
  supportsPullDown: boolean;
  supportedPeripherals: Partial<Record<PeripheralKind, PeripheralSupportLevel>>;
}

export interface SimulationClockDomain {
  boardId: string;
  clockHz: number;
  maxCyclesPerSlice: number;
  timeScale?: number;
}

export interface PeripheralModel {
  readonly id: string;
  readonly kind: PeripheralKind | 'other';
  reset(): void;
  dispose?(): void;
}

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
  | 'input_pulldown'
  | 'output_low'
  | 'output_high'
  | 'analog'
  | 'power'
  | 'ground'
  | 'disconnected';

export type AvrPortName = 'B' | 'C' | 'D';

export interface McuPinDefinition {
  /** Cirkit DevicePin id (e.g. 'd13', 'a0', '5v', 'gnd1') */
  pinId: string;
  /** This physical pad is electrically tied to another package pin on the board. */
  netAliasOf?: string;
  /** Human-readable pin label */
  label: string;
  /** Logical firmware pin number (e.g. 0..19 on Uno, GP0..GP28 on Pico) */
  arduinoPin?: number;
  gpioNumber?: number;
  /** Port name for port-mapped MCU pins (AVR or GPIO banks) */
  port?: AvrPortName;
  portName?: string;
  /** Bit index within port/bank */
  bit?: number;
  /** ADC channel index for analog-capable pins */
  adcChannel?: number;
  /** Hardware PWM timer / slice identifier (e.g. 'OC0A', 'OC1A', 'PWM0_A') */
  pwmTimer?: string;
  /** Supported electrical / peripheral capabilities */
  capabilities: readonly McuPinCapability[];
}

export interface McuPowerRailSpec {
  pinId: string;
  nominalVoltage: number;
  impedanceOhms: number;
  maxCurrentA?: number;
  kind: 'power' | 'ioref' | 'reset';
  pullUpImpedanceOhms?: number;
}

export interface McuElectricalCharacteristics {
  logicHighV: number;
  logicLowMaxV: number;
  logicHighMinV: number;
  outputImpedanceOhms: number;
  pullUpImpedanceOhms: number;
  pullDownImpedanceOhms?: number;
  inputHiZImpedanceOhms: number;
  maxPinCurrentA: number;
  maxRailCurrentA?: number;
  builtInLedPinId?: string;
  primaryVccPinId?: string;
  groundPinIds?: readonly string[];
  powerRails?: readonly McuPowerRailSpec[];
}

export interface BoardDefinition {
  id: string;
  deviceId: string;
  name: string;
  mcu: string;
  architecture: McuArchitecture;
  runtimeBackendId: string;
  supportStatus: BoardSupportStatus;
  /** Legacy/default Arduino FQBN or primary toolchain target ID */
  fqbn: string;
  clockHz: number;
  vcc: number;
  flashBytes: number;
  sramBytes: number;
  eepromBytes: number;
  adcResolutionBits: number;
  adcReferenceV?: number;
  defaultSerialBaud?: number;
  supportedFirmwareFormats: readonly FirmwareFormat[];
  toolchains: readonly ToolchainTargetDefinition[];
  availablePeripherals: Partial<Record<PeripheralKind, PeripheralSupportLevel>>;
  electrical: McuElectricalCharacteristics;
  pins: readonly McuPinDefinition[];
  /** Built-in Wi-Fi network exposed by a browser-side board emulator. */
  wifiSimulation?: {
    ssid: string;
    password: string;
    internetAccess: boolean;
    relayUrl?: string;
  };
}

/** Backward-compatible alias */
export type MicrocontrollerBoardDefinition = BoardDefinition;

export interface PinElectricalState {
  pinId: string;
  mode: McuPinMode;
  /** Target output voltage in Volts (e.g. 5.0 or 3.3 for HIGH, 0.0 for LOW) */
  drivenVoltage: number;
  /** Nominal logic HIGH voltage for interval reconstruction during PWM solving */
  driverVoltageNominal?: number;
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

/** Backward-compatible alias */
export type McuPinElectricalState = PinElectricalState;

export interface McuExecutionSliceResult {
  cyclesExecuted: number;
  totalCycles: number;
  simTimeMs: number;
  pinStates: Record<string, McuPinElectricalState>;
  serialTxBytes: number[];
  /** Writes sent to attached I²C slave devices during this execution slice. */
  i2cWriteEvents?: Array<{ address: number; bytes: number[] }>;
  /** SPI bus requests surfaced during this execution slice. */
  spiTransferEvents?: Array<{
    bus: number;
    chipSelectSlot: number;
    write: number[];
    readLength: number;
  }>;
  wifiRelay?: {
    configured: boolean;
    connected: boolean | null;
    unreachable: boolean;
    activeFlows: number;
    refusedFlows: number;
  };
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
  backendId: string;
  initialized: boolean;
  running: boolean;
  paused: boolean;
  firmwareLoaded: boolean;
  firmwareFormat?: FirmwareFormat;
  totalCycles: number;
  simTimeMs: number;
  pc: number;
  baudRate: number;
  pinStates: Record<string, McuPinElectricalState>;
  capabilities?: RuntimeCapabilities;
}

export interface McuRuntimeDiagnostics {
  boardId: string;
  backendId: string;
  mcu: string;
  architecture: McuArchitecture;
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
  readonly backendId: string;
  readonly board: BoardDefinition;
  readonly capabilities: RuntimeCapabilities;
  readonly clockDomain: SimulationClockDomain;
  loadFirmware(firmware: FirmwareArtifact | string): void;
  initialize(): void;
  configureWifiSimulation?(config: NonNullable<BoardDefinition['wifiSimulation']>): void;
  start?(): void;
  executeCycles(maxCycles: number): McuExecutionSliceResult;
  stepInstruction(): McuExecutionSliceResult;
  pause(): void;
  resume(): void;
  reset(): void;
  stop?(): void;
  dispose(): void;
  setPinInputVoltages(
    voltages: Record<string, number>,
    connectedPins?: Record<string, boolean>,
    vcc?: number,
    aref?: number,
    i2cSlaveAddresses?: readonly number[],
    spiLoopback?: boolean
  ): void;
  sendSerialBytes(bytes: readonly number[]): void;
  getState(): McuRuntimeSnapshot;
  getDiagnostics(): McuRuntimeDiagnostics;
}

export interface RuntimeBackend {
  readonly id: string;
  readonly displayName: string;
  readonly executionMode: ExecutionMode;
  readonly supportedArchitectures: readonly McuArchitecture[];
  readonly supportedMcus?: readonly string[];
  readonly capabilities: RuntimeCapabilities;
  supportsBoard(board: BoardDefinition): boolean;
  createRuntime(board: BoardDefinition): MicrocontrollerRuntime;
}
