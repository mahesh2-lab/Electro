import { afterEach, describe, expect, it, vi } from 'vitest';
import rawRegistry from '../../../../devices.json';
import { validateDevicesRegistry } from '../../../registry/deviceLoader';
import type {
  DeviceDefinition,
  PlacedPart,
  SimulationResult,
  Wire,
} from '../../../types/circuit';
import { SimulationScheduler } from '../../core/SimulationScheduler';
import '../../workers/McuExecutionSession';
import { McuWorkerClient } from '../../workers/McuWorkerClient';
import { RemoteSandboxSession } from '../../workers/RemoteSandboxSession';
import { validateRemoteSandboxRequest } from '../../workers/RemoteSandboxProtocol';
import '../arduino/avr/AVRRuntime';
import '../arduino/boards/ArduinoUno';
import {
  ArduinoCliCompiler,
  defaultRp2040ArduinoCompiler,
} from '../arduino/compiler/ArduinoCompiler';
import {
  COMPILED_ARTIFACT_PROP,
  COMPILED_HASH_PROP,
  COMPILED_HEX_PROP,
  serializeFirmwareArtifact,
} from '../arduino/sketch';
import { microcontrollerRegistry } from '../core/MicrocontrollerRegistry';
import type { FirmwareArtifact } from '../core/types';
import { RASPBERRY_PI_PICO_BOARD } from '../rp2040/RaspberryPiPico';
import { RP2040Runtime } from '../rp2040/RP2040Runtime';

const registry = validateDevicesRegistry(rawRegistry);
const deviceMap: Record<string, DeviceDefinition> = Object.fromEntries(
  registry.devices.map((d) => [d.id, d])
);

// Allow time for the CLI deadline plus firmware loading and emulation.
const PICO_INTEGRATION_TIMEOUT_MS = 330_000;
const avrCompiler = new ArduinoCliCompiler();

async function compilePico(code: string): Promise<FirmwareArtifact> {
  const res = await defaultRp2040ArduinoCompiler.compile({
    fqbn: 'rp2040:rp2040:rpipico',
    files: [{ name: 'sketch.ino', content: code }],
  });
  if (!res.ok || !res.artifact) {
    throw new Error(`Pico compile failed in test: ${res.stderr}`);
  }
  return res.artifact;
}

async function compileUno(code: string): Promise<string> {
  const res = await avrCompiler.compile({
    fqbn: 'arduino:avr:uno',
    files: [{ name: 'sketch.ino', content: code }],
  });
  if (!res.ok || !res.hex) {
    throw new Error(`Uno compile failed in test: ${res.stderr}`);
  }
  return res.hex;
}

function makePart(
  id: string,
  deviceId: string,
  properties: Record<string, string | number | boolean> = {}
): PlacedPart {
  const def = deviceMap[deviceId];
  const defaults: Record<string, string | number | boolean> = {};
  for (const p of def?.properties ?? []) {
    defaults[p.id] = p.default;
  }
  return {
    id,
    deviceId,
    x: 0,
    y: 0,
    rotation: 0,
    properties: { ...defaults, ...properties },
  };
}

function makeWire(
  id: string,
  p1: string,
  pin1: string,
  p2: string,
  pin2: string
): Wire {
  return {
    id,
    from: { partId: p1, pinId: pin1 },
    to: { partId: p2, pinId: pin2 },
    points: [],
    color: '#16a34a',
    style: 'orthogonal',
  };
}

describe('Raspberry Pi Pico (RP2040) Real Firmware -> rp2040js -> Hardware Bridge -> MNA Integration', () => {
  const schedulers: SimulationScheduler[] = [];

  afterEach(async () => {
    for (const s of schedulers) {
      await s.stop();
      s.dispose();
    }
    schedulers.length = 0;
    vi.restoreAllMocks();
  });

  function createHarness(initialParts: PlacedPart[], initialWires: Wire[]) {
    let parts = initialParts;
    const wires = initialWires;
    let latestResult: SimulationResult | null = null;
    const timeMs = new Map<string, number>();
    const serialByPart: Record<string, string> = {};

    const scheduler = new SimulationScheduler({
      getScene: () => ({
        projectName: 'RP2040 Integration Test',
        parts,
        wires,
        deviceMap,
      }),
      onSimulationResult: (res) => {
        latestResult = res;
      },
      onMcuTelemetry: updates => {
        for (const update of updates) timeMs.set(update.partId, update.simTimeMs);
      },
      onSerialOutput: (partId, chunk) => {
        serialByPart[partId] = (serialByPart[partId] ?? '') + chunk;
      },
    });
    schedulers.push(scheduler);

    return {
      scheduler,
      getResult: () => latestResult!,
      timeMs,
      getSerial: (partId = 'p1') => serialByPart[partId] ?? '',
      updatePartProp: (
        partId: string,
        key: string,
        val: string | number | boolean
      ) => {
        parts = parts.map((p) =>
          p.id === partId
            ? { ...p, properties: { ...p.properties, [key]: val } }
            : p
        );
        scheduler.notifyCircuitChanged();
      },
    };
  }

  it('registers rpi-pico device, board definition, capabilities, and explicit peripheral support status', () => {
    expect(deviceMap['rpi-pico']).toBeDefined();
    expect(deviceMap['rpi-pico'].pins.length).toBe(40);
    expect(microcontrollerRegistry.isMicrocontrollerDevice('rpi-pico')).toBe(true);

    const board = microcontrollerRegistry.getBoard('rpi-pico');
    expect(board?.mcu).toBe('RP2040');
    expect(board?.vcc).toBe(3.3);
    expect(board?.clockHz).toBe(125_000_000);
    expect(board?.availablePeripherals.gpio).toBe('emulated');
    expect(board?.availablePeripherals.adc).toBe('emulated');
    expect(board?.availablePeripherals.pwm).toBe('emulated');
    expect(board?.availablePeripherals.eeprom).toBe('unsupported');
    expect(board?.availablePeripherals.spi).toBe('partial');

    const backend = microcontrollerRegistry.resolveBackend('rpi-pico');
    expect(backend.id).toBe('rp2040js');
  });

  it('compiles a Raspberry Pi Pico Arduino sketch into a real UF2 artifact', async () => {
    const artifact = await compilePico(`
void setup() {
  pinMode(15, OUTPUT);
}
void loop() {
  digitalWrite(15, HIGH);
}
`);
    expect(artifact.format).toBe('uf2');
    expect(artifact.boardId).toBe('rpi-pico');
    expect(artifact.encoding).toBe('base64');
    const raw = Buffer.from(artifact.payload, 'base64');
    // UF2 magic0 'UF2\n' (0x0A324655 LE)
    expect(raw.readUInt32LE(0)).toBe(0x0a324655);
  }, PICO_INTEGRATION_TIMEOUT_MS);

  it('reports syntax diagnostics for an invalid Pico sketch', async () => {
    const bad = await defaultRp2040ArduinoCompiler.compile({
      fqbn: 'rp2040:rp2040:rpipico',
      files: [
        {
          name: 'sketch.ino',
          content: `void setup() {\n  undefinedPicoFn()\n}\nvoid loop() {}\n`,
        },
      ],
    });
    expect(bad.ok).toBe(false);
    expect(bad.artifact).toBeNull();
    expect(bad.diagnostics.length).toBeGreaterThan(0);
    expect(bad.diagnostics[0].severity).toBe('error');
  }, PICO_INTEGRATION_TIMEOUT_MS);

  it('loads UF2 firmware in RP2040Runtime, preserves flash on reset, and rejects Intel HEX explicitly', async () => {
    const artifact = await compilePico(`
void setup() {
  pinMode(25, OUTPUT);
  digitalWrite(25, HIGH);
}
void loop() {}
`);

    const rt = new RP2040Runtime(RASPBERRY_PI_PICO_BOARD);
    rt.loadFirmware(artifact);
    rt.start();
    const res1 = rt.executeCycles(2_500_000);
    expect(res1.cyclesExecuted).toBeGreaterThan(0);
    expect(rt.getState().firmwareFormat).toBe('uf2');
    expect(rt.getDiagnostics().architecture).toBe('arm-cortex-m0plus');

    // Reset must preserve loaded firmware and keep executing from flash start
    rt.reset();
    expect(rt.getState().firmwareLoaded).toBe(true);
    const resAfterReset = rt.executeCycles(1_500_000);
    expect(resAfterReset.cyclesExecuted).toBeGreaterThan(0);

    // Explicitly reject Intel HEX on RP2040Runtime
    expect(() =>
      rt.loadFirmware({
        format: 'intel-hex',
        boardId: 'rpi-pico',
        toolchainId: 'arduino-cli-avr',
        payload: ':00000001FF',
        encoding: 'utf-8',
      })
    ).toThrow(/intel-hex/i);

    rt.dispose();
  }, PICO_INTEGRATION_TIMEOUT_MS);

  it('drives an external red LED from GP15 and onboard LED on GP25 via compiled Blink firmware', async () => {
    const artifact = await compilePico(`
void setup() {
  pinMode(15, OUTPUT);
  pinMode(25, OUTPUT);
  digitalWrite(15, HIGH);
  digitalWrite(25, HIGH);
}
void loop() {
  delay(20);
  digitalWrite(15, LOW);
  digitalWrite(25, LOW);
  delay(20);
  digitalWrite(15, HIGH);
  digitalWrite(25, HIGH);
}
`);

    const h = createHarness(
      [
        makePart('p1', 'rpi-pico', {
          [COMPILED_ARTIFACT_PROP]: serializeFirmwareArtifact(artifact),
          [COMPILED_HASH_PROP]: 'pico-blink-20ms',
        }),
        makePart('r1', 'resistor', { resistance: 100, powerRating: 0.25 }),
        makePart('d1', 'led', { color: 'red', forwardVoltage: 2.0, maxCurrent: 0.02 }),
      ],
      [
        makeWire('w1', 'p1', 'gp15', 'r1', '1'),
        makeWire('w2', 'r1', '2', 'd1', 'anode'),
        makeWire('w3', 'd1', 'cathode', 'p1', 'gnd5'),
      ]
    );

    // Run 8 ms (1,000,000 cycles @ 125 MHz) -> in first HIGH phase (3.3V through 40 + 100 Ohm => ~9.3mA => ~0.47 brightness)
    await h.scheduler.stepCyclesDeterministic(1_000_000, 125_000_000);
    const highRes = h.getResult();
    expect(highRes.converged).toBe(true);
    expect(highRes.componentOutputs.p1.pinVoltages.gp15).toBeGreaterThan(2.9);
    expect(highRes.componentOutputs.d1.ledBrightness).toBeGreaterThan(0.35);
    expect(highRes.componentOutputs.p1.mcuLedBrightness).toBeGreaterThan(0.8);

    // Advance 20 ms across two 10 ms slices -> inside LOW phase
    await h.scheduler.stepCyclesDeterministic(1_250_000, 125_000_000);
    await h.scheduler.stepCyclesDeterministic(1_250_000, 125_000_000);
    const lowRes = h.getResult();
    expect(lowRes.componentOutputs.p1.pinVoltages.gp15).toBeLessThan(0.3);
    expect(lowRes.componentOutputs.d1.ledBrightness).toBe(0);
    expect(lowRes.componentOutputs.p1.mcuLedBrightness).toBe(0);
  }, PICO_INTEGRATION_TIMEOUT_MS);

  it('reads push button state on GP14 (INPUT_PULLUP 3.3V) to control GP15 LED', async () => {
    const artifact = await compilePico(`
void setup() {
  pinMode(14, INPUT_PULLUP);
  pinMode(15, OUTPUT);
}
void loop() {
  int pressed = (digitalRead(14) == LOW) ? 1 : 0;
  digitalWrite(15, pressed ? HIGH : LOW);
}
`);

    const h = createHarness(
      [
        makePart('p1', 'rpi-pico', {
          [COMPILED_ARTIFACT_PROP]: serializeFirmwareArtifact(artifact),
          [COMPILED_HASH_PROP]: 'pico-btn',
        }),
        makePart('btn1', 'push-button', { pressed: false }),
        makePart('r1', 'resistor', { resistance: 100, powerRating: 0.25 }),
        makePart('d1', 'led', { color: 'red', forwardVoltage: 2.0, maxCurrent: 0.02 }),
      ],
      [
        makeWire('wb1', 'p1', 'gp14', 'btn1', '1a'),
        makeWire('wb2', 'btn1', '2a', 'p1', 'gnd5'),
        makeWire('wl1', 'p1', 'gp15', 'r1', '1'),
        makeWire('wl2', 'r1', '2', 'd1', 'anode'),
        makeWire('wl3', 'd1', 'cathode', 'p1', 'gnd6'),
      ]
    );

    // Slice 1 executes setup() (enables INPUT_PULLUP on GP14) -> MNA pulls GP14 to 3.3V;
    // Slice 2 runs loop() with settled GP14 = 3.3V -> GP15 stays LOW (LED OFF)
    await h.scheduler.stepCyclesDeterministic(1_250_000, 125_000_000);
    await h.scheduler.stepCyclesDeterministic(1_250_000, 125_000_000);
    const openRes = h.getResult();
    expect(openRes.componentOutputs.p1.pinVoltages.gp14).toBeGreaterThan(2.5);
    expect(openRes.componentOutputs.d1.ledBrightness).toBe(0);

    // Press button -> GP14 pulled LOW, LED ON
    h.updatePartProp('btn1', 'pressed', true);
    await h.scheduler.stepCyclesDeterministic(1_250_000, 125_000_000);
    await h.scheduler.stepCyclesDeterministic(1_250_000, 125_000_000);
    const closedRes = h.getResult();
    expect(closedRes.componentOutputs.p1.pinVoltages.gp14).toBeLessThan(0.3);
    expect(closedRes.componentOutputs.d1.ledBrightness).toBeGreaterThan(0.35);
  }, PICO_INTEGRATION_TIMEOUT_MS);

  it('samples 3.3V ADC on GP26/A0, drives PWM output on GP2, and emits Serial output', async () => {
    const artifact = await compilePico(`
void setup() {
  Serial.begin(115200);
  Serial1.begin(115200);
  analogReadResolution(10);
  analogWriteFreq(1000);
  analogWriteRange(255);
  pinMode(2, OUTPUT);
}
void loop() {
  int adc = analogRead(A0);
  int pwm = map(adc, 0, 1023, 0, 255);
  analogWrite(2, pwm);
  Serial1.print("ADC=");
  Serial1.println(adc);
  delay(2);
}
`);

    // Potentiometer connected between Pico 3V3 and AGND -> wiper connected to GP26 (A0)
    const h = createHarness(
      [
        makePart('p1', 'rpi-pico', {
          [COMPILED_ARTIFACT_PROP]: serializeFirmwareArtifact(artifact),
          [COMPILED_HASH_PROP]: 'pico-adc-pwm',
        }),
        makePart('pot1', 'potentiometer', { resistance: 10_000, wiper: 25 }),
        makePart('r1', 'resistor', { resistance: 100, powerRating: 0.25 }),
        makePart('d1', 'led', { color: 'red', forwardVoltage: 1.8, maxCurrent: 0.02 }),
      ],
      [
        makeWire('wp1', 'p1', '3v3', 'pot1', 't1'),
        makeWire('wp2', 'pot1', 't3', 'p1', 'agnd'),
        makeWire('wp3', 'pot1', 'wiper', 'p1', 'gp26'),
        makeWire('wl1', 'p1', 'gp2', 'r1', '1'),
        makeWire('wl2', 'r1', '2', 'd1', 'anode'),
        makeWire('wl3', 'd1', 'cathode', 'p1', 'gnd1'),
      ]
    );

    for (let i = 0; i < 4; i++) {
      await h.scheduler.stepCyclesDeterministic(1_250_000, 125_000_000);
    }

    const highRes = h.getResult();
    expect(highRes.converged).toBe(true);
    // wiper=25% => 75% of 3.3V ~= 2.475V -> 10-bit ADC ~= 767
    expect(highRes.componentOutputs.p1.pinVoltages.gp26).toBeCloseTo(2.475, 1);
    const serialText = h.getSerial('p1');
    const match = serialText.match(/ADC=(\d+)/);
    expect(match).not.toBeNull();
    const parsedAdc = Number(match![1]);
    expect(parsedAdc).toBeGreaterThanOrEqual(730);
    expect(parsedAdc).toBeLessThanOrEqual(800);
    const highPwmVoltage = highRes.componentOutputs.p1.pinVoltages.gp2;
    const highBrightness = highRes.componentOutputs.d1.ledBrightness ?? 0;
    expect(highPwmVoltage).toBeGreaterThan(2.0);
    expect(highBrightness).toBeGreaterThan(0.15);

    // Move wiper to 90% => 10% of 3.3V ~= 0.33V -> lower PWM voltage & dimmer LED
    h.updatePartProp('pot1', 'wiper', 90);
    for (let i = 0; i < 4; i++) {
      await h.scheduler.stepCyclesDeterministic(1_250_000, 125_000_000);
    }
    const lowRes = h.getResult();
    expect(lowRes.componentOutputs.p1.pinVoltages.gp2).toBeLessThan(highPwmVoltage - 1.0);
  }, PICO_INTEGRATION_TIMEOUT_MS);

  it('co-simulates Arduino Uno (16 MHz, 5V) and Raspberry Pi Pico (125 MHz, 3.3V) together in one circuit', async () => {
    const [unoHex, picoArtifact] = await Promise.all([
      compileUno(`
void setup() {
  pinMode(13, OUTPUT);
  digitalWrite(13, HIGH);
  Serial.begin(9600);
  Serial.println("UNO_OK");
}
void loop() {}
`),
      compilePico(`
void setup() {
  pinMode(15, OUTPUT);
  digitalWrite(15, HIGH);
  Serial1.begin(115200);
  Serial1.println("PICO_OK");
}
void loop() {}
`),
    ]);

    const h = createHarness(
      [
        makePart('u1', 'arduino-uno', {
          [COMPILED_HEX_PROP]: unoHex,
          [COMPILED_HASH_PROP]: 'uno-co-sim',
        }),
        makePart('p1', 'rpi-pico', {
          [COMPILED_ARTIFACT_PROP]: serializeFirmwareArtifact(picoArtifact),
          [COMPILED_HASH_PROP]: 'pico-co-sim',
        }),
        makePart('r_uno', 'resistor', { resistance: 220, powerRating: 0.25 }),
        makePart('d_uno', 'led', { color: 'red', forwardVoltage: 2.0, maxCurrent: 0.02 }),
        makePart('r_pico', 'resistor', { resistance: 100, powerRating: 0.25 }),
        makePart('d_pico', 'led', { color: 'red', forwardVoltage: 2.0, maxCurrent: 0.02 }),
      ],
      [
        makeWire('wu1', 'u1', 'd13', 'r_uno', '1'),
        makeWire('wu2', 'r_uno', '2', 'd_uno', 'anode'),
        makeWire('wu3', 'd_uno', 'cathode', 'u1', 'gnd1'),
        makeWire('wgnd', 'u1', 'gnd1', 'p1', 'gnd5'),
        makeWire('wp1', 'p1', 'gp15', 'r_pico', '1'),
        makeWire('wp2', 'r_pico', '2', 'd_pico', 'anode'),
        makeWire('wp3', 'd_pico', 'cathode', 'p1', 'gnd5'),
      ]
    );

    // Advance both boards by two 10 ms windows, even when firmware changes clkSys.
    await h.scheduler.stepCyclesDeterministic(160_000, 16_000_000);
    await h.scheduler.stepCyclesDeterministic(160_000, 16_000_000);

    const res = h.getResult();
    expect(res.converged).toBe(true);

    expect(h.timeMs.get('u1')).toBeCloseTo(20, 2);
    expect(h.timeMs.get('p1')).toBeCloseTo(20, 2);

    // Uno drives ~5V logic on D13
    expect(res.componentOutputs.u1.pinVoltages.d13).toBeGreaterThan(4.5);
    expect(res.componentOutputs.d_uno.ledBrightness).toBeGreaterThan(0.5);

    // Pico independently drives ~3.3V logic on GP15
    expect(res.componentOutputs.p1.pinVoltages.gp15).toBeGreaterThan(2.9);
    expect(res.componentOutputs.d_pico.ledBrightness).toBeGreaterThan(0.35);

    // Independent serial outputs preserved per instance
    expect(h.getSerial('u1')).toContain('UNO_OK');
    expect(h.getSerial('p1')).toContain('PICO_OK');
  }, PICO_INTEGRATION_TIMEOUT_MS);

  it('validates RemoteSandboxSession protocol and rejects unconfigured server-sandbox / mismatched worker firmware clearly', async () => {
    const validCreate = validateRemoteSandboxRequest({
      action: 'create',
      boardId: 'rpi-pico',
    });
    expect(validCreate.action).toBe('create');
    expect(validCreate.boardId).toBe('rpi-pico');

    expect(() =>
      validateRemoteSandboxRequest({
        action: 'stepSlice',
        sessionId: 'sess-1',
        boardId: 'rpi-pico',
      })
    ).toThrow(/Invalid/i);

    // Mock unconfigured /api/mcu/session response (501) -> zero fake execution
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            ok: false,
            error: 'Server-sandbox runner not configured (MCU_SANDBOX_RUNNER_URL unset).',
          }),
          { status: 501, headers: { 'Content-Type': 'application/json' } }
        )
      )
    );

    const sandboxSession = new RemoteSandboxSession('rpi-pico', 'rp2040js');
    await expect(sandboxSession.init()).rejects.toThrow(/MCU_SANDBOX_RUNNER_URL/i);
    expect(sandboxSession.isHealthy()).toBe(false);
    sandboxSession.dispose();

    // McuWorkerClient headless error propagation on incompatible format
    const picoWorker = new McuWorkerClient('rpi-pico');
    await picoWorker.init();
    expect(picoWorker.isHealthy()).toBe(true);
    await expect(
      picoWorker.loadFirmware({
        format: 'intel-hex',
        boardId: 'rpi-pico',
        toolchainId: 'arduino-cli-avr',
        payload: ':00000001FF',
        encoding: 'utf-8',
      })
    ).rejects.toThrow(/does not support firmware format "intel-hex"/i);
    // Worker rejects malformed firmware cleanly without crashing the session
    expect(picoWorker.isHealthy()).toBe(true);
    picoWorker.dispose();
  });
});
