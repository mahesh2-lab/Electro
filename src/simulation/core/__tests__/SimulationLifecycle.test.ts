import { afterEach, expect, it, vi } from 'vitest';
import * as workers from '../../workers/McuWorkerClient';
import { SimulationScheduler } from '../SimulationScheduler';

afterEach(() => { vi.restoreAllMocks(); });

function setup() {
  const onSimulationResult = vi.fn();
  const onMcuTelemetry = vi.fn();
  const onLog = vi.fn();
  const scheduler = new SimulationScheduler({
    getScene: () => ({
      projectName: 'test', wires: [], deviceMap: {},
      parts: [{id:'uno',deviceId:'arduino-uno',x:0,y:0,rotation:0,properties:{}}],
    }),
    getFirmwareHex: () => ({hex: 'firmware',hash:'a'}),
    onSimulationResult, onMcuTelemetry, onLog,
  });
  return { scheduler, onSimulationResult, onMcuTelemetry, onLog };
}

it.each(['init', 'loadFirmware'] as const)('disposes a client while waiting for %s', async stage => {
  const { scheduler, onSimulationResult, onMcuTelemetry, onLog } = setup();
  let resolve!: () => void;
  const wait = new Promise<void>(done => { resolve = done; });
  const client = {
    init: vi.fn(() => stage === 'init' ? wait : Promise.resolve()),
    loadFirmware: vi.fn(() => wait),
    getCapabilities: () => undefined,
    dispose: vi.fn(),
  };
  vi.spyOn(workers,'createMcuExecutionSession').mockReturnValue(client as unknown as ReturnType<typeof workers.createMcuExecutionSession>);
  const start = scheduler.start();
  await Promise.resolve();
  expect(client[stage]).toHaveBeenCalledOnce();
  scheduler.dispose();
  expect(client.dispose).toHaveBeenCalledOnce();
  resolve();
  await start;
  expect(scheduler.isRunning()).toBe(false);
  expect(onSimulationResult).not.toHaveBeenCalled();
  expect(onMcuTelemetry).not.toHaveBeenCalled();
  expect(onLog).not.toHaveBeenCalled();
  if (stage === 'init') expect(client.loadFirmware).not.toHaveBeenCalled();
});

it('leaves the scheduler stopped if runtime construction throws', async () => {
  const { scheduler } = setup();
  vi.spyOn(workers, 'createMcuExecutionSession').mockImplementation(() => { throw new Error('worker unavailable'); });
  await expect(scheduler.start()).rejects.toThrow('worker unavailable');
  expect(scheduler.isRunning()).toBe(false);
});

it('stops and releases resources when the initial result cannot be published', async () => {
  const scheduler = new SimulationScheduler({
    getScene: () => ({ projectName: 'test', parts: [], wires: [], deviceMap: {} }),
    onSimulationResult: () => { throw new Error('publication failed'); },
  });
  await expect(scheduler.start()).rejects.toThrow('publication failed');
  expect(scheduler.isRunning()).toBe(false);
});
