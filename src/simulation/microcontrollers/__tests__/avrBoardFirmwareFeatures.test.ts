import { afterEach, describe, expect, it } from 'vitest';
import rawDevices from '../../../../devices.json';
import { validateDevicesRegistry } from '../../../registry/deviceLoader';
import type {
  DeviceDefinition,
  PlacedPart,
  SimulationResult,
  Wire,
} from '../../../types/circuit';
import { SimulationScheduler } from '../../core/SimulationScheduler';
import { ArduinoCliCompiler } from '../arduino/compiler/ArduinoCompiler';
import { COMPILED_HASH_PROP, COMPILED_HEX_PROP } from '../arduino/sketch';
import type { BoardDefinition } from '../core/types';
import { ARDUINO_NANO_BOARD } from '../arduino/boards/ArduinoNano';
import {
  ARDUINO_PRO_MINI_BOARD,
  ARDUINO_PRO_MINI_3V3_BOARD,
} from '../arduino/boards/ArduinoProMini';

const devices = validateDevicesRegistry(rawDevices).devices;
const deviceMap: Record<string, DeviceDefinition> = Object.fromEntries(
  devices.map((device) => [device.id, device])
);
const compiler = new ArduinoCliCompiler();

function makePart(
  id: string,
  deviceId: string,
  properties: Record<string, string | number | boolean> = {}
): PlacedPart {
  const device = deviceMap[deviceId];
  const defaults = Object.fromEntries(
    (device?.properties ?? []).map((property) => [property.id, property.default])
  );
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
  fromPartId: string,
  fromPinId: string,
  toPartId: string,
  toPinId: string
): Wire {
  return {
    id,
    from: { partId: fromPartId, pinId: fromPinId },
    to: { partId: toPartId, pinId: toPinId },
    points: [],
    color: '#16a34a',
    style: 'orthogonal',
  };
}

describe('real firmware on Nano and Pro Mini boards', () => {
  const schedulers: SimulationScheduler[] = [];

  afterEach(async () => {
    for (const scheduler of schedulers) {
      await scheduler.stop();
      scheduler.dispose();
    }
    schedulers.length = 0;
  });

  it.each([
    ARDUINO_NANO_BOARD,
    ARDUINO_PRO_MINI_BOARD,
    ARDUINO_PRO_MINI_3V3_BOARD,
  ])(
    '$name compiles real firmware and co-simulates GPIO, ADC, PWM, and Serial',
    async (board: BoardDefinition) => {
      const vccPinId = board.electrical.primaryVccPinId;
      const groundPinIds = board.electrical.groundPinIds;
      if (!vccPinId || !groundPinIds || groundPinIds.length < 2) {
        throw new Error(`${board.name} needs a modeled supply and two ground pins for this test.`);
      }
      const compileResult = await compiler.compile({
        boardId: board.id,
        fqbn: board.toolchains[0].targetId,
        files: [
          {
            name: 'sketch.ino',
            content: `
void setup() {
  pinMode(13, OUTPUT);
  pinMode(9, OUTPUT);
  Serial.begin(9600);
  Serial.println("BOARD_READY");
}
void loop() {
  if (Serial.available() > 0) {
    char command = Serial.read();
    digitalWrite(13, command == 'H' ? HIGH : LOW);
  }
  int sample = analogRead(A0);
  analogWrite(9, sample / 4);
}
`,
          },
        ],
      });
      expect(compileResult.ok, compileResult.stderr).toBe(true);
      expect(compileResult.hex).toContain(':00000001FF');

      const properties = {
        [COMPILED_HEX_PROP]: compileResult.hex!,
        [COMPILED_HASH_PROP]: `real-fw-${board.id}`,
      };
      let latestResult: SimulationResult | null = null;
      let serialOutput = '';
      const scheduler = new SimulationScheduler({
        getScene: () => ({
          projectName: `${board.name} feature check`,
          parts: [
            makePart('u1', board.deviceId, properties),
            makePart('pot1', 'potentiometer', { wiper: 25 }),
            makePart('r1', 'resistor', { resistance: 220 }),
            makePart('d1', 'led', { forwardVoltage: 2, maxCurrent: 0.02 }),
          ],
          wires: [
            makeWire('w1', 'u1', vccPinId, 'pot1', 't1'),
            makeWire('w2', 'pot1', 't3', 'u1', groundPinIds[0]),
            makeWire('w3', 'pot1', 'wiper', 'u1', 'a0'),
            makeWire('w4', 'u1', 'd9', 'r1', '1'),
            makeWire('w5', 'r1', '2', 'd1', 'anode'),
            makeWire('w6', 'd1', 'cathode', 'u1', groundPinIds[1]),
          ],
          deviceMap,
        }),
        onSimulationResult: (result) => {
          latestResult = result;
        },
        onSerialOutput: (_partId, chunk) => {
          serialOutput += chunk;
        },
      });
      schedulers.push(scheduler);

      await scheduler.stepCyclesDeterministic(Math.round(board.clockHz * 0.03), board.clockHz);

      const firstRunResult = latestResult as SimulationResult | null;
      expect(firstRunResult?.converged).toBe(true);
      expect(firstRunResult?.componentOutputs.u1.mcuPowered).toBe(true);
      expect(firstRunResult?.componentOutputs.u1.pinVoltages.a0).toBeCloseTo(
        board.vcc * 0.75,
        1
      );
      expect(firstRunResult?.componentOutputs.u1.pinVoltages.d13).toBeLessThan(0.2);
      expect(firstRunResult?.componentOutputs.d1.ledBrightness).toBeGreaterThan(0.15);
      expect(serialOutput).toContain('BOARD_READY');

      scheduler.enqueueSerialInput('u1', 'H');
      await scheduler.stepCyclesDeterministic(Math.round(board.clockHz * 0.02), board.clockHz);
      const serialResult = latestResult as SimulationResult | null;
      expect(serialResult?.componentOutputs.u1.pinVoltages.d13).toBeGreaterThan(board.vcc * 0.8);

      await scheduler.resetMcu('u1');
      await scheduler.stepCyclesDeterministic(Math.round(board.clockHz * 0.03), board.clockHz);
      const resetResult = latestResult as SimulationResult | null;
      expect(resetResult?.componentOutputs.u1.pinVoltages.d13).toBeLessThan(0.2);
      expect(serialOutput.match(/BOARD_READY/g)).toHaveLength(2);
    },
    105_000
  );
});
