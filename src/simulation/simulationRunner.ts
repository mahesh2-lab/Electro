import type {
  DeviceDefinition,
  PlacedPart,
  SimulationResult,
  Wire,
} from "../types/circuit";
import { getDevicePins } from "../registry/deviceLoader";
import { simulationFailure, solveCircuit } from "./mnaSolver";
import { captureSentryException } from "../lib/sentry";
import type { SimulationWorkerResponse } from "./simulation.worker";

export const STUTTER_THRESHOLD_MS = 12;
const SYNC_TERMINAL_BUDGET = 128;
const SYNC_DEADLINE_MS = 50;
export const WORKER_DEADLINE_MS = 2_000;

export interface SimulationInput {
  projectName: string;
  parts: PlacedPart[];
  wires: Wire[];
  deviceMap: Record<string, DeviceDefinition>;
}

let worker: Worker | null = null;
let preferWorker = false;
let latestRequestId = 0;
let pendingTimer: ReturnType<typeof setTimeout> | undefined;

function stopWorker(): void {
  if (pendingTimer !== undefined) clearTimeout(pendingTimer);
  pendingTimer = undefined;
  worker?.terminate();
  worker = null;
}

function exceedsSyncBudget({ parts, wires, deviceMap }: SimulationInput): boolean {
  // Terminal count bounds the matrix dimension before netlist compilation.
  // Count parts and wires as well to bound synchronous scene processing.
  let size = parts.length + wires.length;
  if (size > SYNC_TERMINAL_BUDGET) return true;
  for (const part of parts) {
    const device = deviceMap[part.deviceId];
    if (device) size += getDevicePins(device, part).length;
    if (size > SYNC_TERMINAL_BUDGET) return true;
  }
  return false;
}

export function isWorkerModeActive(): boolean {
  return preferWorker;
}

export function cancelPendingSimulation(): void {
  latestRequestId++;
  if (pendingTimer !== undefined) stopWorker();
}

export function resetSimulationRunner(): void {
  cancelPendingSimulation();
  stopWorker();
  preferWorker = false;
}

/** Keep small, fast solves synchronous and give larger scenes a worker deadline. */
export function runSimulationAdaptive(
  input: SimulationInput,
  onResult: (result: SimulationResult) => void
): boolean {
  cancelPendingSimulation();
  const requestId = latestRequestId;

  if (exceedsSyncBudget(input) || (preferWorker && typeof Worker !== "undefined")) {
    preferWorker = true;
    const unavailable = () => simulationFailure(
      "SIMULATION_UNAVAILABLE",
      "The simulation worker is unavailable. Try restarting simulation."
    );
    try {
      const activeWorker = worker ??= new Worker(
        new URL("./simulation.worker.ts", import.meta.url),
        { type: "module" }
      );
      const finish = (result: SimulationResult, terminate: boolean) => {
        if (worker !== activeWorker || requestId !== latestRequestId || pendingTimer === undefined) return;
        if (terminate) stopWorker();
        else {
          clearTimeout(pendingTimer);
          pendingTimer = undefined;
        }
        onResult(result);
      };
      activeWorker.onmessage = (event: MessageEvent<SimulationWorkerResponse>) => {
        if (event.data.requestId === requestId) finish(event.data.result, false);
      };
      activeWorker.onerror = activeWorker.onmessageerror = (event: Event) => {
        const message = event instanceof ErrorEvent && event.message
          ? event.message
          : "Circuit simulation worker crashed.";
        captureSentryException(new Error(message), { area: "simulation-worker" });
        if (worker === activeWorker && requestId === latestRequestId) preferWorker = false;
        finish(unavailable(), true);
      };
      pendingTimer = setTimeout(() => finish(simulationFailure(
        "SIMULATION_LIMIT",
        "Simulation took too long. Try simplifying the circuit."
      ), true), WORKER_DEADLINE_MS);
      activeWorker.postMessage({ ...input, requestId });
      return true;
    } catch {
      preferWorker = false;
      stopWorker();
      onResult(unavailable());
      return false;
    }
  }

  const start = performance.now();
  const result = solveCircuit(
    input.projectName,
    input.parts,
    input.wires,
    input.deviceMap,
    undefined,
    start + SYNC_DEADLINE_MS
  );
  if (performance.now() - start >= STUTTER_THRESHOLD_MS) preferWorker = true;
  onResult(result);
  return false;
}
