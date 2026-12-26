import type {
  ComponentSimOutput,
  DeviceDefinition,
  PlacedPart,
  SimulationResult,
  SimulationWarning,
  Wire,
} from '../types/circuit';
import { getDevicePins } from '../registry/deviceLoader';
import { SIMULATION_MODELS } from './models';
import type { McuSolveContext } from './microcontrollers/core/McuHardwareBridge';
import { buildPartLabels, compileNetlist, pinKey } from './netlist';

const MATRIX_BUDGET_BYTES = 4 * 1024 * 1024;

function fitsMatrixBudget(n: number): boolean {
  // Count both Float64 buffers: the n × n conductance matrix and the
  // n × (n + 1) augmented matrix held during elimination.
  return n * (2 * n + 1) * Float64Array.BYTES_PER_ELEMENT <= MATRIX_BUDGET_BYTES;
}

export function simulationFailure(
  code: 'SIMULATION_LIMIT' | 'SIMULATION_UNAVAILABLE',
  message: string
): SimulationResult {
  return {
    running: false,
    converged: false,
    iterations: 0,
    nodeVoltages: {},
    pinNetMap: {},
    componentOutputs: {},
    warnings: [{ id: 'warn-simulation-failed', severity: 'error', code, message }],
    netlistText: '',
  };
}

/** Solve linear system A * x = b via Gaussian elimination with partial pivoting */
export function solveLinearSystem(
  A: ArrayLike<number>[],
  b: number[],
  deadline = Infinity
): number[] | null {
  const n = b.length;
  if (n === 0) return [];

  if (!fitsMatrixBudget(n)) return null;

  const M = Array.from({ length: n }, (_, i) => {
    const row = new Float64Array(n + 1);
    row.set(A[i]);
    row[n] = b[i];
    return row;
  });

  for (let col = 0; col < n; col++) {
    if (deadline !== Infinity && performance.now() >= deadline) return null;
    let pivotRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let r = col + 1; r < n; r++) {
      const val = Math.abs(M[r][col]);
      if (val > maxVal) {
        maxVal = val;
        pivotRow = r;
      }
    }

    if (maxVal < 1e-15) {
      M[col][col] = 1e-12;
    } else if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }

    const diag = M[col][col];
    for (let r = col + 1; r < n; r++) {
      const factor = M[r][col] / diag;
      if (factor === 0) continue;
      for (let c = col; c <= n; c++) {
        M[r][c] -= factor * M[col][c];
      }
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let sum = M[r][n];
    for (let c = r + 1; c < n; c++) {
      sum -= M[r][c] * x[c];
    }
    x[r] = sum / M[r][r];
  }

  return x;
}

export function solveCircuit(
  projectName: string,
  parts: PlacedPart[],
  wires: Wire[],
  deviceMap: Record<string, DeviceDefinition>,
  mcuContext?: McuSolveContext,
  deadline = Infinity
): SimulationResult {
  const compiled = compileNetlist(projectName, parts, wires, deviceMap);
  const { pinNetMap, nonGroundNets, netlistText } = compiled;
  const limit = (message: string) => ({
    ...simulationFailure('SIMULATION_LIMIT', message),
    pinNetMap,
    netlistText,
  });
  const timeLimit = () => limit('Simulation took too long. Try simplifying the circuit.');
  const partLabels = buildPartLabels(parts, deviceMap);

  const netIndex = new Map<string, number>();
  nonGroundNets.forEach((n, idx) => netIndex.set(n, idx));

  const warnings: SimulationWarning[] = [];
  const addWarning = (w: SimulationWarning) => warnings.push(w);

  for (const part of parts) {
    const device = deviceMap[part.deviceId];
    if (!device) {
      addWarning({
        id: `warn-unknown-device-${part.id}`,
        severity: 'warning',
        code: 'UNKNOWN_MODEL',
        message: `Unknown device "${part.deviceId}" on part ${part.id}; skipping simulation for this part.`,
        partIds: [part.id],
        componentIds: [part.id],
      });
      continue;
    }
    const modelFn = SIMULATION_MODELS[device.model];
    if (!modelFn) {
      addWarning({
        id: `warn-unknown-model-${part.id}`,
        severity: 'warning',
        code: 'UNKNOWN_MODEL',
        message: `Unknown simulation model "${device.model}" for ${partLabels[part.id]} (${device.name}); skipping simulation for this part.`,
        partIds: [part.id],
        componentIds: [part.id],
      });
    }
  }

  const supplies = parts.filter((p) => {
    const device = deviceMap[p.deviceId];
    return device ? Boolean(SIMULATION_MODELS[device.model]?.isPowerSource) : false;
  });
  const activeSupplies = supplies.filter((s) => {
    const device = deviceMap[s.deviceId];
    if (!device) return false;
    return SIMULATION_MODELS[device.model]?.isActiveSupply?.(s) ?? true;
  });
  const hasAnyActiveSupply = activeSupplies.length > 0;

  if (supplies.length === 0) {
    addWarning({
      id: 'warn-no-supply',
      severity: 'warning',
      code: 'MISSING_POWER',
      message: 'No DC Power Supply in circuit. Add a power supply to energize the circuit.',
    });
  } else if (!hasAnyActiveSupply) {
    addWarning({
      id: 'warn-supply-off',
      severity: 'info',
      code: 'MISSING_POWER',
      message: 'All DC Power Supplies are turned OFF.',
    });
  }

  for (const part of parts) {
    const device = deviceMap[part.deviceId];
    if (!device) continue;
    const modelFn = SIMULATION_MODELS[device.model];
    if (!modelFn?.checkConnections) continue;
    modelFn.checkConnections({
      part,
      device,
      partLabel: partLabels[part.id],
      getNet: (pinId) => pinNetMap[pinKey(part.id, pinId)] ?? '0',
      pinNetMap,
      hasAnyActiveSupply,
      totalParts: parts.length,
      addWarning,
    });
  }

  let nodeV: Record<string, number> = { '0': 0 };
  for (const n of nonGroundNets) nodeV[n] = 0;

  const stateMap = new Map<string, unknown>();
  let converged = false;
  let totalIters = 0;
  const MAX_OUTER = 32;
  const MAX_NR = 160;

  for (let outer = 0; outer < MAX_OUTER; outer++) {
    let nrConverged = false;

    for (let nr = 0; nr < MAX_NR; nr++) {
      if (deadline !== Infinity && performance.now() >= deadline) return timeLimit();
      totalIters++;
      const activeNets: string[] = [];
      const activeIndex = new Map<string, number>();
      const ensureActive = (net: string): number | undefined => {
        if (net === '0' || !netIndex.has(net)) return undefined;
        let idx = activeIndex.get(net);
        if (idx === undefined) {
          idx = activeNets.length;
          activeIndex.set(net, idx);
          activeNets.push(net);
        }
        return idx;
      };

      const condStamps: [number | undefined, number | undefined, number][] = [];
      const currStamps: [number | undefined, number | undefined, number][] = [];
      const vccsStamps: [
        number | undefined,
        number | undefined,
        number | undefined,
        number | undefined,
        number,
      ][] = [];

      let maxDiodeErr = 0;

      const addConductance = (n1: string, n2: string, g: number) => {
        condStamps.push([ensureActive(n1), ensureActive(n2), g]);
      };

      const addCurrentSource = (fromNet: string, toNet: string, amps: number) => {
        currStamps.push([ensureActive(fromNet), ensureActive(toNet), amps]);
      };

      const addVccs = (
        outFromNet: string,
        outToNet: string,
        ctrlPosNet: string,
        ctrlNegNet: string,
        gm: number
      ) => {
        vccsStamps.push([
          ensureActive(outFromNet),
          ensureActive(outToNet),
          ensureActive(ctrlPosNet),
          ensureActive(ctrlNegNet),
          gm,
        ]);
      };

      for (const part of parts) {
        const device = deviceMap[part.deviceId];
        if (!device) continue;
        const modelFn = SIMULATION_MODELS[device.model];
        if (!modelFn) continue;
        modelFn.stamp({
          part,
          device,
          nrIter: nr,
          outerIter: outer,
          hasAnyActiveSupply,
          nodeV,
          getNet: (pinId) => pinNetMap[pinKey(part.id, pinId)] ?? '0',
          addConductance,
          addCurrentSource,
          addVccs,
          recordDiodeError: (err) => {
            maxDiodeErr = Math.max(maxDiodeErr, err);
          },
          stateMap,
          mcuContext,
        });
      }

      const K = activeNets.length;
      if (!fitsMatrixBudget(K)) {
        return limit('Circuit has too many active electrical nodes to simulate. Try simplifying the circuit.');
      }
      const G = Array.from({ length: K }, () => new Float64Array(K));
      const I = new Array<number>(K).fill(0);
      for (let i = 0; i < K; i++) {
        G[i][i] = 1e-9;
      }
      for (const [i1, i2, g] of condStamps) {
        if (i1 !== undefined) G[i1][i1] += g;
        if (i2 !== undefined) G[i2][i2] += g;
        if (i1 !== undefined && i2 !== undefined) {
          G[i1][i2] -= g;
          G[i2][i1] -= g;
        }
      }
      for (const [iFrom, iTo, amps] of currStamps) {
        if (iFrom !== undefined) I[iFrom] -= amps;
        if (iTo !== undefined) I[iTo] += amps;
      }
      for (const [iOutFrom, iOutTo, iCtrlP, iCtrlN, gm] of vccsStamps) {
        if (iOutFrom !== undefined) {
          if (iCtrlP !== undefined) G[iOutFrom][iCtrlP] += gm;
          if (iCtrlN !== undefined) G[iOutFrom][iCtrlN] -= gm;
        }
        if (iOutTo !== undefined) {
          if (iCtrlP !== undefined) G[iOutTo][iCtrlP] -= gm;
          if (iCtrlN !== undefined) G[iOutTo][iCtrlN] += gm;
        }
      }

      const sol = solveLinearSystem(G, I, deadline);
      if (!sol) return timeLimit();

      let maxDiff = 0;
      const nextV: Record<string, number> = { '0': 0 };
      for (const n of nonGroundNets) {
        const aIdx = activeIndex.get(n);
        const v = aIdx !== undefined && Number.isFinite(sol[aIdx]) ? sol[aIdx] : 0;
        maxDiff = Math.max(maxDiff, Math.abs(v - (nodeV[n] ?? 0)));
        nextV[n] = v;
      }
      nodeV = nextV;

      if (maxDiff < 1e-4 && maxDiodeErr < 1e-3 && nr > 0) {
        nrConverged = true;
        break;
      }
    }

    let outerChanged = false;
    for (const part of parts) {
      const device = deviceMap[part.deviceId];
      if (!device) continue;
      const modelFn = SIMULATION_MODELS[device.model];
      if (!modelFn?.updateBehavioralState) continue;
      const changed = modelFn.updateBehavioralState({
        part,
        device,
        hasAnyActiveSupply,
        nodeV,
        getNet: (pinId) => pinNetMap[pinKey(part.id, pinId)] ?? '0',
        stateMap,
        mcuContext,
      });
      if (changed) outerChanged = true;
    }

    if (!outerChanged && nrConverged) {
      converged = true;
      break;
    }
    if (!outerChanged && outer > 2) {
      converged = nrConverged;
      break;
    }
  }

  const componentOutputs: Record<string, ComponentSimOutput> = {};
  for (const part of parts) {
    const device = deviceMap[part.deviceId];
    if (!device) continue;
    const pinVoltages: Record<string, number> = {};
    for (const pin of getDevicePins(device, part)) {
      pinVoltages[pin.id] = nodeV[pinNetMap[pinKey(part.id, pin.id)] ?? '0'] ?? 0;
    }
    const modelFn = SIMULATION_MODELS[device.model];
    const extra =
      modelFn?.finalizeOutput?.({
        part,
        device,
        partLabel: partLabels[part.id],
        nodeV,
        pinVoltages,
        hasAnyActiveSupply,
        getNet: (pinId) => pinNetMap[pinKey(part.id, pinId)] ?? '0',
        pinNetMap,
        stateMap,
        addWarning,
        mcuContext,
      }) ?? {};

    componentOutputs[part.id] = {
      pinVoltages,
      currents: extra.currents ?? {},
      ...extra,
    };
  }

  return {
    running: true,
    converged,
    iterations: totalIters,
    nodeVoltages: nodeV,
    pinNetMap,
    componentOutputs,
    warnings,
    netlistText,
  };
}
