import { describe, expect, it } from 'vitest';
import '../arduino/boards/ArduinoUno';
import '../arduino/avr/AVRRuntime';
import '../arduino/compiler/ArduinoCompiler';
import { solveCircuitWithMcu, createMicrocontrollerMnaModel } from '../core/McuHardwareBridge';
import {
  firmwareToolchainRegistry,
  validateFirmwareCompilationRequest,
} from '../core/FirmwareToolchainRegistry';
import { microcontrollerRegistry } from '../core/MicrocontrollerRegistry';
import { runtimeBackendRegistry } from '../core/RuntimeBackendRegistry';
import type { BoardDefinition, FirmwareArtifact } from '../core/types';
import { AVRRuntime } from '../arduino/avr/AVRRuntime';
import '../arduino/compiler/ArduinoCompiler';
import { ARDUINO_UNO_BOARD } from '../arduino/boards/ArduinoUno';
import { McuWorkerClient } from '../../workers/McuWorkerClient';
import { parseCompiledArtifactFromPart, serializeFirmwareArtifact } from '../arduino/sketch';
import { validateDevicesRegistry } from '../../../registry/deviceLoader';
import rawRegistry from '../../../../devices.json';
import type { DeviceDefinition, PlacedPart, Wire } from '../../../types/circuit';
import { SIMULATION_MODELS } from '../../models';

const MINIMAL_HEX = [':040000000C94340028', ':00000001FF'].join('\n');

describe('Milestone A: Generalized Multi-MCU Architecture', () => {
  it('resolves AVRRuntimeBackend by chip & architecture compatibility, rejecting mismatches', () => {
    const backend = microcontrollerRegistry.resolveBackend('arduino-uno');
    expect(backend.id).toBe('avr8js');
    expect(backend.capabilities.supportedFirmwareFormats).toContain('intel-hex');
    expect(backend.capabilities.canStepInstruction).toBe(true);

    const incompatibleBoard: BoardDefinition = {
      ...ARDUINO_UNO_BOARD,
      id: 'mock-pico',
      deviceId: 'mock-pico',
      name: 'Mock Pico',
      mcu: 'RP2040',
      architecture: 'arm-cortex-m0plus',
      runtimeBackendId: 'avr8js',
    };

    expect(() => runtimeBackendRegistry.resolveForBoard(incompatibleBoard)).toThrow(
      /incompatible/i
    );
  });

  it('loads typed FirmwareArtifact in AVRRuntime and rejects unsupported formats explicitly', () => {
    const rt = new AVRRuntime(ARDUINO_UNO_BOARD);
    expect(rt.backendId).toBe('avr8js');
    expect(rt.clockDomain.clockHz).toBe(16_000_000);
    expect(rt.capabilities.executionMode).toBe('browser-worker');

    const hexArtifact: FirmwareArtifact = {
      format: 'intel-hex',
      boardId: 'arduino-uno',
      toolchainId: 'arduino-cli-avr',
      target: 'arduino:avr:uno',
      payload: MINIMAL_HEX,
      encoding: 'utf-8',
      metadata: { hash: 'deadbeef' },
    };

    rt.loadFirmware(hexArtifact);
    rt.start();
    const snap = rt.getState();
    expect(snap.firmwareLoaded).toBe(true);
    expect(snap.firmwareFormat).toBe('intel-hex');
    expect(snap.backendId).toBe('avr8js');

    const diag = rt.getDiagnostics();
    expect(diag.architecture).toBe('avr');
    expect(diag.backendId).toBe('avr8js');

    const uf2Artifact: FirmwareArtifact = {
      format: 'uf2',
      boardId: 'arduino-uno',
      toolchainId: 'pico-sdk',
      payload: 'AAA=',
      encoding: 'base64',
    };
    expect(() => rt.loadFirmware(uf2Artifact)).toThrow(/does not support firmware format "uf2"/i);
    rt.stop();
    rt.dispose();
  });

  it('initializes McuWorkerClient cleanly via headless backend fallback without static AVR bundle coupling', async () => {
    const client = new McuWorkerClient('arduino-uno');
    const initSnap = await client.init();
    expect(initSnap?.boardId).toBe('arduino-uno');
    expect(client.getCapabilities()?.canStepInstruction).toBe(true);

    const loaded = await client.loadFirmware({
      format: 'intel-hex',
      boardId: 'arduino-uno',
      toolchainId: 'arduino-cli-avr',
      payload: MINIMAL_HEX,
      encoding: 'utf-8',
    });
    expect(loaded?.firmwareLoaded).toBe(true);
    client.dispose();
  });

  it('validates toolchain targets through FirmwareToolchainRegistry and rejects unregistered boards/toolchains', () => {
    const resolved = firmwareToolchainRegistry.resolveForBoard(
      'arduino-uno',
      'arduino-cli-avr'
    );
    expect(resolved.toolchain.id).toBe('arduino-cli-avr');
    expect(resolved.target.targetId).toBe('arduino:avr:uno');

    expect(() =>
      firmwareToolchainRegistry.resolveForBoard('arduino-uno', 'esp-idf')
    ).toThrow(/not enabled for board/i);

    expect(() =>
      firmwareToolchainRegistry.resolveForBoard('unknown-board')
    ).toThrow(/Unsupported microcontroller board/i);

    expect(() =>
      validateFirmwareCompilationRequest({
        boardId: 'arduino-uno',
        files: [{ name: 'sketch.py', content: 'print(1)' }],
      })
    ).toThrow(/Invalid source filename/i);
  });

  it('round-trips typed FirmwareArtifact on PlacedPart properties alongside legacy compiledHex', () => {
    const artifact: FirmwareArtifact = {
      format: 'intel-hex',
      boardId: 'arduino-uno',
      toolchainId: 'arduino-cli-avr',
      payload: MINIMAL_HEX,
      encoding: 'utf-8',
      metadata: { hash: '12345678' },
    };
    const part: PlacedPart = {
      id: 'u1',
      deviceId: 'arduino-uno',
      x: 0,
      y: 0,
      rotation: 0,
      properties: { compiledArtifact: serializeFirmwareArtifact(artifact) },
    };
    expect(parseCompiledArtifactFromPart(part, ARDUINO_UNO_BOARD)).toEqual(artifact);

    const legacyPart: PlacedPart = {
      id: 'u2',
      deviceId: 'arduino-uno',
      x: 0,
      y: 0,
      rotation: 0,
      properties: { compiledHex: MINIMAL_HEX, compiledHash: 'abcd1234' },
    };
    const parsedLegacy = parseCompiledArtifactFromPart(legacyPart, ARDUINO_UNO_BOARD);
    expect(parsedLegacy?.format).toBe('intel-hex');
    expect(parsedLegacy?.payload).toBe(MINIMAL_HEX);
    expect(parsedLegacy?.metadata?.hash).toBe('abcd1234');
  });

  it('stamps arbitrary 3.3V MCU boards generically in MNA with pull-up, pull-down, and PWM intervals', () => {
    const mockArmBoard: BoardDefinition = {
      id: 'mock-arm-3v3',
      deviceId: 'mock-arm-3v3',
      name: 'Mock ARM 3.3V',
      mcu: 'RP2040',
      architecture: 'arm-cortex-m0plus',
      runtimeBackendId: 'rp2040js',
      supportStatus: 'planned',
      fqbn: '',
      clockHz: 125_000_000,
      vcc: 3.3,
      flashBytes: 2_097_152,
      sramBytes: 264_000,
      eepromBytes: 0,
      adcResolutionBits: 12,
      adcReferenceV: 3.3,
      supportedFirmwareFormats: ['uf2', 'elf'],
      toolchains: [],
      availablePeripherals: { gpio: 'emulated', pwm: 'emulated' },
      electrical: {
        logicHighV: 3.3,
        logicLowMaxV: 0.8,
        logicHighMinV: 2.0,
        outputImpedanceOhms: 40,
        pullUpImpedanceOhms: 50_000,
        pullDownImpedanceOhms: 50_000,
        inputHiZImpedanceOhms: 1e8,
        maxPinCurrentA: 0.012,
        maxRailCurrentA: 0.3,
        builtInLedPinId: 'gp25',
        primaryVccPinId: '3v3',
        groundPinIds: ['gnd1'],
        powerRails: [
          { pinId: '3v3', nominalVoltage: 3.3, impedanceOhms: 0.1, maxCurrentA: 0.3, kind: 'power' },
        ],
      },
      pins: [
        { pinId: 'gp2', label: 'GP2', gpioNumber: 2, capabilities: ['digital', 'pwm'] },
        { pinId: 'gp3', label: 'GP3', gpioNumber: 3, capabilities: ['digital'] },
        { pinId: 'gp25', label: 'GP25', gpioNumber: 25, capabilities: ['digital'] },
        { pinId: '3v3', label: '3V3', capabilities: ['power'] },
        { pinId: 'gnd1', label: 'GND', capabilities: ['ground'] },
      ],
    };

    const registry = validateDevicesRegistry(rawRegistry);
    const deviceMap: Record<string, DeviceDefinition> = {
      ...Object.fromEntries(registry.devices.map((d) => [d.id, d])),
      'mock-arm-3v3': {
        id: 'mock-arm-3v3',
        name: 'Mock ARM 3.3V',
        category: 'Microcontrollers',
        refPrefix: 'U',
        model: 'mockArm3v3',
        art: 'resistor',
        pins: mockArmBoard.pins.map((p, idx) => ({ id: p.pinId, name: p.label, x: idx * 10, y: 0 })),
        properties: [],
      },
    };

    SIMULATION_MODELS.mockArm3v3 = createMicrocontrollerMnaModel(mockArmBoard);
    try {
      const parts: PlacedPart[] = [
        { id: 'm1', deviceId: 'mock-arm-3v3', x: 0, y: 0, rotation: 0, properties: { usbPowered: true } },
        { id: 'r1', deviceId: 'resistor', x: 100, y: 0, rotation: 0, properties: { resistance: 1000, powerRating: 0.25 } },
      ];
      const wires: Wire[] = [
        { id: 'w1', from: { partId: 'm1', pinId: 'gp2' }, to: { partId: 'r1', pinId: '1' }, points: [], color: '#000', style: 'orthogonal' },
        { id: 'w2', from: { partId: 'r1', pinId: '2' }, to: { partId: 'm1', pinId: 'gnd1' }, points: [], color: '#000', style: 'orthogonal' },
      ];

      const res = solveCircuitWithMcu('3V3 Test', parts, wires, deviceMap, {
        pinStatesByPart: {
          m1: {
            gp2: {
              pinId: 'gp2',
              mode: 'output_high',
              drivenVoltage: 1.65,
              driverVoltageNominal: 3.3,
              dutyCycle: 0.5,
              impedanceOhms: 40,
            },
            gp3: {
              pinId: 'gp3',
              mode: 'input_pulldown',
              drivenVoltage: 0,
              dutyCycle: 0,
              impedanceOhms: 50_000,
            },
          },
        },
      });

      expect(res.converged).toBe(true);
      // 3.3V * 50% duty into 1k (with 40 ohm driver) => ~1.586V average
      expect(res.componentOutputs.m1.pinVoltages.gp2).toBeGreaterThan(1.5);
      expect(res.componentOutputs.m1.pinVoltages.gp2).toBeLessThan(1.7);
      expect(res.componentOutputs.m1.pinVoltages.gp3).toBeCloseTo(0, 3);
      expect(res.componentOutputs.m1.supplyVoltage).toBeCloseTo(3.3, 2);
    } finally {
      delete SIMULATION_MODELS.mockArm3v3;
    }
  });
});
