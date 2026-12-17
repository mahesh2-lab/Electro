import { afterEach, describe, expect, it } from 'vitest';
import rawRegistry from '../../../../devices.json';
import { validateDevicesRegistry } from '../../../registry/deviceLoader';
import type {
  DeviceDefinition,
  PlacedPart,
  SimulationResult,
  Wire,
} from '../../../types/circuit';
import { SimulationScheduler } from '../../core/SimulationScheduler';
import { ArduinoCliCompiler } from '../arduino/compiler/ArduinoCompiler';
import { ARDUINO_SKETCH_EXAMPLES, COMPILED_HASH_PROP, COMPILED_HEX_PROP } from '../arduino/sketch';

const registry = validateDevicesRegistry(rawRegistry);
const deviceMap: Record<string, DeviceDefinition> = Object.fromEntries(
  registry.devices.map((d) => [d.id, d])
);

const compiler = new ArduinoCliCompiler();

async function compileUno(code: string): Promise<string> {
  const res = await compiler.compile({
    fqbn: 'arduino:avr:uno',
    files: [{ name: 'sketch.ino', content: code }],
  });
  if (!res.ok || !res.hex) {
    throw new Error(`Compile failed in test: ${res.stderr}`);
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

describe('Arduino Firmware -> avr8js -> Hardware Bridge -> MNA Integration', () => {
  const schedulers: SimulationScheduler[] = [];

  afterEach(async () => {
    for (const s of schedulers) {
      await s.stop();
      s.dispose();
    }
    schedulers.length = 0;
  });

  function createHarness(initialParts: PlacedPart[], initialWires: Wire[]) {
    let parts = initialParts;
    const wires = initialWires;
    let latestResult: SimulationResult | null = null;
    let serialOut = '';

    const scheduler = new SimulationScheduler({
      getScene: () => ({
        projectName: 'Arduino Test',
        parts,
        wires,
        deviceMap,
      }),
      onSimulationResult: (res) => {
        latestResult = res;
      },
      onSerialOutput: (_partId, chunk) => {
        serialOut += chunk;
      },
    });
    schedulers.push(scheduler);

    return {
      scheduler,
      getResult: () => latestResult!,
      getSerial: () => serialOut,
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

  it('Example 1: executes real Blink firmware to toggle an external LED via D13 -> R -> LED -> GND', async () => {
    const hex = await compileUno(`
void setup() {
  pinMode(13, OUTPUT);
}
void loop() {
  digitalWrite(13, HIGH);
  delay(20);
  digitalWrite(13, LOW);
  delay(20);
}
`);

    const h = createHarness(
      [
        makePart('u1', 'arduino-uno', {
          [COMPILED_HEX_PROP]: hex,
          [COMPILED_HASH_PROP]: 'blink-20ms',
        }),
        makePart('r1', 'resistor', { resistance: 220, powerRating: 0.25 }),
        makePart('d1', 'led', { color: 'red', forwardVoltage: 2.0, maxCurrent: 0.02 }),
      ],
      [
        makeWire('w1', 'u1', 'd13', 'r1', '1'),
        makeWire('w2', 'r1', '2', 'd1', 'anode'),
        makeWire('w3', 'd1', 'cathode', 'u1', 'gnd1'),
      ]
    );

    // Run 5ms (80,000 cycles) -> inside first HIGH phase of 20ms
    await h.scheduler.stepCyclesDeterministic(80_000);
    const highRes = h.getResult();
    expect(highRes.converged).toBe(true);
    expect(highRes.componentOutputs.u1.pinVoltages.d13).toBeGreaterThan(4.5);
    expect(highRes.componentOutputs.d1.ledBrightness).toBeGreaterThan(0.5);
    expect(highRes.componentOutputs.u1.mcuLedBrightness).toBeGreaterThan(0.8);

    // Advance another 22ms (352,000 cycles) -> inside LOW phase
    await h.scheduler.stepCyclesDeterministic(352_000);
    const lowRes = h.getResult();
    expect(lowRes.componentOutputs.u1.pinVoltages.d13).toBeLessThan(0.5);
    expect(lowRes.componentOutputs.d1.ledBrightness).toBe(0);
    expect(lowRes.componentOutputs.u1.mcuLedBrightness).toBe(0);
  }, 105_000);

  it('runs TMP36 analog and PIR digital sensor changes through firmware in simulation', async () => {
    const hex = await compileUno(`
void setup() {
  pinMode(2, INPUT);
  pinMode(13, OUTPUT);
}
void loop() {
  float volts = analogRead(A0) * (5.0 / 1023.0);
  float tempC = (volts - 0.5) * 100.0;
  digitalWrite(13, tempC > 20.0 && digitalRead(2) ? HIGH : LOW);
  delay(10);
}
`);
    const h = createHarness(
      [
        makePart('u1', 'arduino-uno', { [COMPILED_HEX_PROP]: hex, [COMPILED_HASH_PROP]: 'sensor-engine' }),
        makePart('temp', 'tmp36', { temperatureC: 30 }),
        makePart('pir', 'pir-motion-sensor', { motionDetected: true }),
      ],
      [
        makeWire('temp-vcc', 'u1', '5v', 'temp', 'vcc'),
        makeWire('temp-gnd', 'u1', 'gnd1', 'temp', 'gnd'),
        makeWire('temp-out', 'u1', 'a0', 'temp', 'out'),
        makeWire('pir-vcc', 'u1', '5v', 'pir', 'vcc'),
        makeWire('pir-gnd', 'u1', 'gnd2', 'pir', 'gnd'),
        makeWire('pir-out', 'u1', 'd2', 'pir', 'out'),
      ]
    );

    await h.scheduler.stepCyclesDeterministic(300_000);
    expect(h.getResult().componentOutputs.u1.pinVoltages.d13).toBeGreaterThan(4.5);

    h.updatePartProp('pir', 'motionDetected', false);
    await h.scheduler.stepCyclesDeterministic(300_000);
    expect(h.getResult().componentOutputs.u1.pinVoltages.d13).toBeLessThan(0.2);

    h.updatePartProp('pir', 'motionDetected', true);
    h.updatePartProp('temp', 'temperatureC', 10);
    await h.scheduler.stepCyclesDeterministic(300_000);
    expect(h.getResult().componentOutputs.u1.pinVoltages.d13).toBeLessThan(0.2);
  }, 105_000);

  it('runs Wire transactions to a connected PCF8574 I²C LCD and updates its display', async () => {
    const lcdSketch = ARDUINO_SKETCH_EXAMPLES.find((example) => example.id === 'i2c-lcd-16x2');
    expect(lcdSketch).toBeDefined();
    const hex = await compileUno(lcdSketch!.files[0].content);
    const h = createHarness(
      [
        makePart('u1', 'arduino-uno', {
          [COMPILED_HEX_PROP]: hex,
          [COMPILED_HASH_PROP]: 'i2c-lcd-wire',
        }),
        makePart('lcd1', 'i2c-lcd-16x2', { address: '0x27' }),
      ],
      [
        makeWire('lcd-sda', 'u1', 'a4', 'lcd1', 'sda'),
        makeWire('lcd-scl', 'u1', 'a5', 'lcd1', 'scl'),
        makeWire('lcd-vcc', 'u1', '5v', 'lcd1', 'vcc'),
        makeWire('lcd-gnd', 'u1', 'gnd1', 'lcd1', 'gnd'),
      ]
    );

    // Allow 125 ms for LCD initialization and both rows of I2C writes.
    await h.scheduler.stepCyclesDeterministic(2_000_000);
    const output = h.getResult().componentOutputs.lcd1;
    expect(output.lcdLines?.[0]).toBe('Hello, Cirkit!  ');
    expect(output.lcdLines?.[1]).toBe('I2C LCD ready   ');
    expect(output.lcdBacklight).toBe(true);
  }, 105_000);

  it('reads the photoresistor divider on A0 and shows live values on the I²C LCD', async () => {
    const ldrSketch = ARDUINO_SKETCH_EXAMPLES.find((example) => example.id === 'ldr-i2c-lcd');
    expect(ldrSketch).toBeDefined();
    const hex = await compileUno(ldrSketch!.files[0].content);
    const h = createHarness(
      [
        makePart('u1', 'arduino-uno', {
          [COMPILED_HEX_PROP]: hex,
          [COMPILED_HASH_PROP]: 'ldr-i2c-lcd',
        }),
        makePart('ldr', 'photoresistor', { lightLevel: 50 }),
        makePart('r1', 'resistor', { resistance: 10_000 }),
        makePart('lcd1', 'i2c-lcd-16x2', { address: '0x27' }),
      ],
      [
        makeWire('ldr-vcc', 'u1', '5v', 'ldr', '1'),
        makeWire('ldr-a0', 'ldr', '2', 'u1', 'a0'),
        makeWire('ldr-pulldown', 'u1', 'a0', 'r1', '1'),
        makeWire('ldr-gnd', 'r1', '2', 'u1', 'gnd1'),
        makeWire('lcd-sda', 'u1', 'a4', 'lcd1', 'sda'),
        makeWire('lcd-scl', 'u1', 'a5', 'lcd1', 'scl'),
        makeWire('lcd-vcc', 'u1', '5v', 'lcd1', 'vcc'),
        makeWire('lcd-gnd', 'u1', 'gnd2', 'lcd1', 'gnd'),
      ]
    );

    await h.scheduler.stepCyclesDeterministic(6_000_000);
    const initialLcd = h.getResult().componentOutputs.lcd1;
    expect(initialLcd.lcdLines?.[0]).toContain('Raw:');
    const initialPercent = Number(initialLcd.lcdLines?.[1].match(/Light: (\d+)%/)?.[1]);
    expect(initialPercent).toBeGreaterThanOrEqual(49);
    expect(initialPercent).toBeLessThanOrEqual(50);

    h.updatePartProp('ldr', 'lightLevel', 100);
    await h.scheduler.stepCyclesDeterministic(6_000_000);
    const brightLcd = h.getResult().componentOutputs.lcd1;
    const brightPercent = Number(brightLcd.lcdLines?.[1].match(/Light: (\d+)%/)?.[1]);
    expect(brightPercent).toBeGreaterThan(85);
  }, 105_000);

  it('reads a soil moisture module on A0 and updates the I²C LCD as moisture changes', async () => {
    const sketch = `
#include <Wire.h>
const uint8_t LCD = 0x27, BL = 0x08, EN = 0x04;
void nibble(uint8_t n, bool data) {
  uint8_t v = (n & 0xF0) | BL | (data ? 1 : 0);
  Wire.beginTransmission(LCD); Wire.write(v | EN); Wire.write(v); Wire.endTransmission();
}
void lcdByte(uint8_t v, bool data) { nibble(v & 0xF0, data); nibble(v << 4, data); }
void command(uint8_t v) { lcdByte(v, false); delay(2); }
void printText(const char *s) { while (*s) lcdByte(*s++, true); }
void printNumber(unsigned int n) {
  char digits[5]; uint8_t count = 0;
  do { digits[count++] = '0' + n % 10; n /= 10; } while (n && count < sizeof(digits));
  while (count) lcdByte(digits[--count], true);
}
void setup() {
  Wire.begin(); delay(50);
  nibble(0x30, false); delay(5); nibble(0x30, false); delay(5);
  nibble(0x30, false); nibble(0x20, false);
  command(0x28); command(0x0C); command(0x06); command(0x01);
}
void loop() {
  int raw = analogRead(A0);
  command(0x80); printText("Moisture ADC: "); printNumber(raw); printText("   ");
  command(0xC0); printText("Moisture: "); printNumber(map(raw, 0, 1023, 0, 100)); printText("%     ");
  delay(250);
}
`;
    const hex = await compileUno(sketch);
    const h = createHarness(
      [
        makePart('u1', 'arduino-uno', {
          [COMPILED_HEX_PROP]: hex,
          [COMPILED_HASH_PROP]: 'soil-moisture-i2c-lcd',
        }),
        makePart('soil', 'soil-moisture-sensor', { moisture: 0 }),
        makePart('lcd1', 'i2c-lcd-16x2', { address: '0x27' }),
      ],
      [
        makeWire('soil-vcc', 'u1', '5v', 'soil', 'vcc'),
        makeWire('soil-gnd', 'u1', 'gnd1', 'soil', 'gnd'),
        makeWire('soil-sig', 'soil', 'sig', 'u1', 'a0'),
        makeWire('lcd-sda', 'u1', 'a4', 'lcd1', 'sda'),
        makeWire('lcd-scl', 'u1', 'a5', 'lcd1', 'scl'),
        makeWire('lcd-vcc', 'u1', '5v', 'lcd1', 'vcc'),
        makeWire('lcd-gnd', 'u1', 'gnd2', 'lcd1', 'gnd'),
      ]
    );

    // The sketch's startup delays alone exceed 1M cycles (62.5 ms).
    await h.scheduler.stepCyclesDeterministic(2_000_000);
    const dry = h.getResult();
    const dryAdc = dry.componentOutputs.u1.pinVoltages.a0;
    expect(dryAdc).toBeGreaterThan(2.5);
    expect(dry.componentOutputs.lcd1.lcdLines?.[0]).toContain('Moisture ADC:');
    expect(dry.warnings.some((warning) => /regulator current/.test(warning.message))).toBe(false);

    h.updatePartProp('soil', 'moisture', 100);
    // Wait through the 250 ms loop delay and the next display update.
    await h.scheduler.stepCyclesDeterministic(6_000_000);
    const wet = h.getResult();
    expect(wet.componentOutputs.u1.pinVoltages.a0).toBeLessThan(dryAdc);
    expect(wet.componentOutputs.u1.pinVoltages.a0).toBeGreaterThan(0.5);
    expect(wet.componentOutputs.lcd1.lcdLines?.[0]).toContain('Moisture ADC:');
    expect(wet.componentOutputs.lcd1.lcdLines?.[0]).not.toBe(dry.componentOutputs.lcd1.lcdLines?.[0]);
    expect(wet.warnings.some((warning) => /regulator current/.test(warning.message))).toBe(false);
  }, 105_000);

  it('Example 2: reads push button on D2 (INPUT_PULLUP) and controls LED on D13 + detects floating inputs', async () => {
    const hex = await compileUno(`
void setup() {
  pinMode(2, INPUT_PULLUP);
  pinMode(4, INPUT); // Left disconnected intentionally to test floating detection
  pinMode(13, OUTPUT);
}
void loop() {
  if (digitalRead(2) == LOW) {
    digitalWrite(13, HIGH);
  } else {
    digitalWrite(13, LOW);
  }
}
`);

    const h = createHarness(
      [
        makePart('u1', 'arduino-uno', {
          [COMPILED_HEX_PROP]: hex,
          [COMPILED_HASH_PROP]: 'btn-led',
        }),
        makePart('pb1', 'push-button', { pressed: false }),
        makePart('r1', 'resistor', { resistance: 220, powerRating: 0.25 }),
        makePart('d1', 'led', { color: 'green', forwardVoltage: 2.0, maxCurrent: 0.02 }),
      ],
      [
        makeWire('w1', 'u1', 'd2', 'pb1', '1a'),
        makeWire('w2', 'pb1', '2a', 'u1', 'gnd1'),
        makeWire('w3', 'u1', 'd13', 'r1', '1'),
        makeWire('w4', 'r1', '2', 'd1', 'anode'),
        makeWire('w5', 'd1', 'cathode', 'u1', 'gnd2'),
      ]
    );

    // Slice 1 executes setup() (enables INPUT_PULLUP on D2) -> MNA pulls D2 to 5V;
    // Slice 2 runs loop() with settled D2=5V -> D13 stays LOW
    await h.scheduler.stepCyclesDeterministic(60_000);
    await h.scheduler.stepCyclesDeterministic(60_000);
    const unpressedRes = h.getResult();
    expect(unpressedRes.componentOutputs.u1.pinVoltages.d2).toBeGreaterThan(4.5);
    expect(unpressedRes.componentOutputs.d1.ledBrightness).toBe(0);

    // Press button -> D2 pulled to GND -> firmware sets D13 HIGH -> LED lights up
    h.updatePartProp('pb1', 'pressed', true);
    await h.scheduler.stepCyclesDeterministic(120_000);
    const pressedRes = h.getResult();
    expect(pressedRes.componentOutputs.u1.pinVoltages.d2).toBeLessThan(0.2);
    expect(pressedRes.componentOutputs.d1.ledBrightness).toBeGreaterThan(0.5);

    // Check D4 floating input diagnostic
    const diag = await h.scheduler['mcus'].get('u1')!.client.getDiagnostics();
    expect(diag?.diagnostics.floatingInputPins).toContain('d4');
  }, 105_000);

  it('Example 3: reads Potentiometer voltage on A0 (10-bit ADC) and controls LED brightness via D9 PWM', async () => {
    const hex = await compileUno(`
void setup() {
  pinMode(9, OUTPUT);
}
void loop() {
  int val = analogRead(A0);
  analogWrite(9, val / 4);
}
`);

    const h = createHarness(
      [
        makePart('u1', 'arduino-uno', {
          [COMPILED_HEX_PROP]: hex,
          [COMPILED_HASH_PROP]: 'pot-pwm',
        }),
        makePart('pot1', 'potentiometer', { resistance: 10000, wiper: 25 }),
        makePart('r1', 'resistor', { resistance: 220, powerRating: 0.25 }),
        makePart('d1', 'led', { color: 'red', forwardVoltage: 2.0, maxCurrent: 0.02 }),
      ],
      [
        makeWire('w1', 'u1', '5v', 'pot1', 't1'),
        makeWire('w2', 'pot1', 't3', 'u1', 'gnd1'),
        makeWire('w3', 'pot1', 'wiper', 'u1', 'a0'),
        makeWire('w4', 'u1', 'd9', 'r1', '1'),
        makeWire('w5', 'r1', '2', 'd1', 'anode'),
        makeWire('w6', 'd1', 'cathode', 'u1', 'gnd2'),
      ]
    );

    // Initial ADC setup + PWM settling at 25% wiper (t1=5V, t3=0V -> wiper = 75% of 5V = 3.75V;
    // wait: let's check potentiometerModel: r1(t1->wiper)=totalR*wiperPct, r2(wiper->t3)=totalR*(1-wiperPct).
    // At wiper=25%, r1=2.5k, r2=7.5k -> V(wiper) = 3.75V (~75% duty)! At wiper=75%, V(wiper)=1.25V (~25% duty)!)
    await h.scheduler.stepCyclesDeterministic(256_000);
    await h.scheduler.stepCyclesDeterministic(256_000);
    const highDutyRes = h.getResult();
    const highBrightness = highDutyRes.componentOutputs.d1.ledBrightness ?? 0;
    expect(highDutyRes.componentOutputs.u1.pinVoltages.a0).toBeCloseTo(3.75, 1);
    expect(highBrightness).toBeGreaterThan(0.35);

    // Now move potentiometer to 75% -> V(A0) ≈ 1.25V -> ~25% PWM duty -> dimmer LED!
    h.updatePartProp('pot1', 'wiper', 75);
    await h.scheduler.stepCyclesDeterministic(256_000);
    await h.scheduler.stepCyclesDeterministic(256_000);
    const lowDutyRes = h.getResult();
    const lowBrightness = lowDutyRes.componentOutputs.d1.ledBrightness ?? 0;
    expect(lowDutyRes.componentOutputs.u1.pinVoltages.a0).toBeCloseTo(1.25, 1);
    expect(lowBrightness).toBeGreaterThan(0.05);
    expect(lowBrightness).toBeLessThan(highBrightness * 0.6);
  }, 105_000);

  it('Example 4: streams bidirectional Serial Monitor TX/RX and supports pause, step, reset, and overcurrent warning', async () => {
    const hex = await compileUno(`
void setup() {
  pinMode(13, OUTPUT);
  Serial.begin(9600);
  Serial.println("READY");
}
void loop() {
  if (Serial.available() > 0) {
    char c = Serial.read();
    if (c == '1') {
      digitalWrite(13, HIGH);
      Serial.println("ON");
    } else if (c == '0') {
      digitalWrite(13, LOW);
      Serial.println("OFF");
    }
  }
}
`);

    const h = createHarness(
      [
        makePart('u1', 'arduino-uno', {
          [COMPILED_HEX_PROP]: hex,
          [COMPILED_HASH_PROP]: 'serial-ctrl',
        }),
      ],
      []
    );

    await h.scheduler.stepCyclesDeterministic(250_000);
    expect(h.getSerial()).toContain('READY');

    // Send '1' to Serial RX -> D13 goes HIGH and Serial prints "ON"
    h.scheduler.enqueueSerialInput('u1', '1');
    await h.scheduler.stepCyclesDeterministic(250_000);
    expect(h.getSerial()).toContain('ON');
    expect(h.getResult().componentOutputs.u1.pinVoltages.d13).toBeGreaterThan(4.5);

    // Pause, single-step, and reset restores initial pin state
    await h.scheduler.pause();
    expect(h.scheduler.isPaused()).toBe(true);
    await h.scheduler.stepOnce('u1');
    await h.scheduler.resetMcu('u1');
    expect(h.getResult().componentOutputs.u1.pinVoltages.d13).toBeLessThan(0.5);
  }, 105_000);

  it('flags GPIO overcurrent when an output pin is shorted directly to GND and runs deterministically', async () => {
    const hex = await compileUno(`
void setup() {
  pinMode(13, OUTPUT);
  digitalWrite(13, HIGH);
}
void loop() {}
`);

    const runOnce = async () => {
      const h = createHarness(
        [
          makePart('u1', 'arduino-uno', {
            [COMPILED_HEX_PROP]: hex,
            [COMPILED_HASH_PROP]: 'short-d13',
          }),
        ],
        [makeWire('w1', 'u1', 'd13', 'u1', 'gnd1')]
      );
      await h.scheduler.stepCyclesDeterministic(80_000);
      return h.getResult();
    };

    const resA = await runOnce();
    const resB = await runOnce();

    expect(resA.componentOutputs.u1.overcurrent).toBe(true);
    expect(resA.warnings.some((w) => w.code === 'OVERCURRENT')).toBe(true);
    expect(resA.componentOutputs.u1.pinVoltages).toEqual(
      resB.componentOutputs.u1.pinVoltages
    );
    expect(resA.componentOutputs.u1.currents).toEqual(
      resB.componentOutputs.u1.currents
    );
  }, 105_000);
});
