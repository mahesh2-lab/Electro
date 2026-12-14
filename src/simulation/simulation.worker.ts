/// <reference lib="webworker" />

import type {
  DeviceDefinition,
  PlacedPart,
  SimulationResult,
  Wire,
} from "../types/circuit";
import { solveCircuit } from "./mnaSolver";

export interface SimulationWorkerRequest {
  requestId: number;
  projectName: string;
  parts: PlacedPart[];
  wires: Wire[];
  deviceMap: Record<string, DeviceDefinition>;
}

export interface SimulationWorkerResponse {
  requestId: number;
  result: SimulationResult;
  durationMs: number;
}

self.onmessage = (event: MessageEvent<SimulationWorkerRequest>) => {
  const { requestId, projectName, parts, wires, deviceMap } = event.data;
  const start = performance.now();
  const result = solveCircuit(projectName, parts, wires, deviceMap);
  const durationMs = performance.now() - start;
  const response: SimulationWorkerResponse = {
    requestId,
    result,
    durationMs,
  };
  self.postMessage(response);
};
