import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import devicesJson from "../../../devices.json";
import { validateDevicesRegistry } from "../../registry/deviceLoader";
import type { DeviceDefinition, PlacedPart } from "../../types/circuit";
import {
  cancelPendingSimulation,
  isWorkerModeActive,
  resetSimulationRunner,
  runSimulationAdaptive,
  STUTTER_THRESHOLD_MS,
  WORKER_DEADLINE_MS,
} from "../simulationRunner";

function buildDeviceMap(): Record<string, DeviceDefinition> {
  const validated = validateDevicesRegistry(devicesJson);
  return Object.fromEntries(validated.devices.map((d) => [d.id, d]));
}

describe("adaptive Web Worker simulationRunner", () => {
  beforeEach(() => {
    resetSimulationRunner();
  });

  afterEach(() => {
    resetSimulationRunner();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("runs synchronously for fast circuits without spawning a Worker", () => {
    vi.spyOn(performance, "now").mockReturnValueOnce(0).mockReturnValue(STUTTER_THRESHOLD_MS / 2);
    const workerCtor = vi.fn();
    vi.stubGlobal("Worker", workerCtor);

    const deviceMap = buildDeviceMap();
    const parts: PlacedPart[] = [
      {
        id: "ps1",
        deviceId: "power-supply",
        x: 100,
        y: 100,
        rotation: 0,
        properties: { voltage: 5, currentLimit: 1, on: true },
      },
    ];

    let received = false;
    runSimulationAdaptive(
      { projectName: "Fast Bench", parts, wires: [], deviceMap },
      (result) => {
        received = result.running;
      }
    );

    expect(received).toBe(true);
    expect(workerCtor).not.toHaveBeenCalled();
    expect(isWorkerModeActive()).toBe(false);
  });

  it("promotes to a Web Worker after solve time crosses stutter threshold", () => {
    const posted: unknown[] = [];
    const mockWorker = {
      postMessage: vi.fn((msg: unknown) => posted.push(msg)),
      terminate: vi.fn(),
      onmessage: null as ((ev: MessageEvent) => void) | null,
      onerror: null as ((ev: Event) => void) | null,
    };
    const WorkerMock = vi.fn(function () {
      return mockWorker;
    });
    vi.stubGlobal("Worker", WorkerMock);

    // First call simulates a slow main-thread solve (> STUTTER_THRESHOLD_MS)
    let tick = 0;
    vi.spyOn(performance, "now").mockImplementation(() => {
      tick += STUTTER_THRESHOLD_MS + 5;
      return tick;
    });

    const deviceMap = buildDeviceMap();
    runSimulationAdaptive(
      { projectName: "Slow Bench", parts: [], wires: [], deviceMap },
      () => {}
    );

    expect(isWorkerModeActive()).toBe(true);
    expect(WorkerMock).not.toHaveBeenCalled();

    // Subsequent call now dispatches to the Web Worker
    const onWorkerResult = vi.fn();
    runSimulationAdaptive(
      { projectName: "Slow Bench", parts: [], wires: [], deviceMap },
      onWorkerResult
    );
    expect(WorkerMock).toHaveBeenCalledTimes(1);
    expect(posted).toHaveLength(1);

    const req = posted[0] as { requestId: number };
    mockWorker.onmessage?.({
      data: {
        requestId: req.requestId,
        result: {
          running: true,
          converged: true,
          iterations: 1,
          nodeVoltages: { "0": 0 },
          pinNetMap: {},
          componentOutputs: {},
          warnings: [],
          netlistText: "",
        },
        durationMs: 20,
      },
    } as MessageEvent);

    expect(onWorkerResult).toHaveBeenCalledTimes(1);
  });

  const largeScene = () => ({
    projectName: "Large Bench",
    wires: [],
    deviceMap: buildDeviceMap(),
    parts: Array.from({ length: 48 }, (_, idx): PlacedPart => ({
      id: `r-${idx}`,
      deviceId: "resistor",
      x: idx * 200,
      y: 100,
      rotation: 0,
      properties: { resistance: 1000 },
    })),
  });

  it("dispatches a large first solve to the worker and terminates it at the deadline", () => {
    vi.useFakeTimers();
    const mockWorker = {
      postMessage: vi.fn(),
      terminate: vi.fn(),
      onmessage: null as ((event: MessageEvent) => void) | null,
    };
    vi.stubGlobal("Worker", class { constructor() { return mockWorker; } });
    const onResult = vi.fn();

    expect(runSimulationAdaptive(largeScene(), onResult)).toBe(true);
    expect(mockWorker.postMessage).toHaveBeenCalledOnce();
    expect(onResult).not.toHaveBeenCalled();

    vi.advanceTimersByTime(WORKER_DEADLINE_MS);
    expect(mockWorker.terminate).toHaveBeenCalledOnce();
    expect(onResult).toHaveBeenCalledWith(expect.objectContaining({
      running: false,
      warnings: [expect.objectContaining({ code: "SIMULATION_LIMIT" })],
    }));
    mockWorker.onmessage?.({
      data: { requestId: mockWorker.postMessage.mock.calls[0][0].requestId, result: {} },
    } as MessageEvent);
    expect(onResult).toHaveBeenCalledOnce();
  });

  it("cancels a pending solve without reporting a timeout", () => {
    vi.useFakeTimers();
    const mockWorker = { postMessage: vi.fn(), terminate: vi.fn() };
    vi.stubGlobal("Worker", class { constructor() { return mockWorker; } });
    const onResult = vi.fn();

    runSimulationAdaptive(largeScene(), onResult);
    cancelPendingSimulation();
    vi.advanceTimersByTime(WORKER_DEADLINE_MS);
    expect(mockWorker.terminate).toHaveBeenCalledOnce();
    expect(onResult).not.toHaveBeenCalled();
  });

  it("returns an actionable failure if a large scene cannot use a worker", () => {
    vi.stubGlobal("Worker", undefined);
    const onResult = vi.fn();

    expect(runSimulationAdaptive(largeScene(), onResult)).toBe(false);
    expect(onResult).toHaveBeenCalledWith(expect.objectContaining({
      running: false,
      warnings: [expect.objectContaining({ code: "SIMULATION_UNAVAILABLE" })],
    }));
  });
});
