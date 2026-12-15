import type {
  DeviceDefinition,
  PlacedPart,
  SimulationResult,
  Wire,
} from "../types/circuit";
import { solveCircuit } from "./mnaSolver";
import type { SimulationWorkerResponse } from "./simulation.worker";

export const STUTTER_THRESHOLD_MS = 12;

export interface SimulationInput {
  projectName: string;
  parts: PlacedPart[];
  wires: Wire[];
  deviceMap: Record<string, DeviceDefinition>;
}

let worker: Worker | null = null;
let workerUnavailable = false;
let preferWorker = false;
let latestRequestId = 0;
let pendingCallback: ((result: SimulationResult) => void) | null = null;

function ensureWorker(): Worker | null {
  if (workerUnavailable || typeof Worker === "undefined") {
    return null;
  }
  if (worker) return worker;

  try {
    worker = new Worker(new URL("./simulation.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.onmessage = (event: MessageEvent<SimulationWorkerResponse>) => {
      const { requestId, result } = event.data;
      if (requestId !== latestRequestId || !pendingCallback) return;
      const cb = pendingCallback;
      pendingCallback = null;
      cb(result);
    };
    worker.onerror = () => {
      worker?.terminate();
      worker = null;
      workerUnavailable = true;
      preferWorker = false;
    };
    return worker;
  } catch {
    workerUnavailable = true;
    return null;
  }
}

export function isWorkerModeActive(): boolean {
  return preferWorker;
}

export function cancelPendingSimulation(): void {
  latestRequestId++;
  pendingCallback = null;
}

export function resetSimulationRunner(): void {
  latestRequestId++;
  pendingCallback = null;
  preferWorker = false;
  workerUnavailable = false;
  if (worker) {
    worker.terminate();
    worker = null;
  }
}

/**
 * Runs DC MNA simulation synchronously by default for instant response,
 * promoting to a Web Worker only if solving crosses the frame-stutter threshold
 * or circuit size exceeds the complexity threshold.
 */
export function runSimulationAdaptive(
  input: SimulationInput,
  onResult: (result: SimulationResult) => void
): boolean {
  const requestId = ++latestRequestId;

  if (preferWorker) {
    const activeWorker = ensureWorker();
    if (activeWorker) {
      pendingCallback = onResult;
      activeWorker.postMessage({
        requestId,
        projectName: input.projectName,
        parts: input.parts,
        wires: input.wires,
        deviceMap: input.deviceMap,
      });
      return true;
    }
  }

  const start =
    typeof performance !== "undefined" ? performance.now() : Date.now();
  const result = solveCircuit(
    input.projectName,
    input.parts,
    input.wires,
    input.deviceMap
  );
  const elapsed =
    (typeof performance !== "undefined" ? performance.now() : Date.now()) -
    start;

  if (elapsed >= STUTTER_THRESHOLD_MS) {
    preferWorker = true;
  }

  if (requestId === latestRequestId) {
    onResult(result);
  }
  return false;
}
