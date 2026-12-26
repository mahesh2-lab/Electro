import type {
  ComponentSimOutput,
  DeviceDefinition,
  PlacedPart,
  SimulationResult,
  SimulationWarning,
  Wire,
} from '../../../types/circuit';
import { solveCircuit } from '../../mnaSolver';
import { pinKey } from '../../netlist';
import type {
  BoardDefinition,
  McuPinElectricalState,
} from './types';

import { resolveGroundPinIds } from './mcuModel';
export { createMicrocontrollerMnaModel } from './mcuModel';

export interface McuVisualIndicators {
  txActive?: boolean;
  rxActive?: boolean;
  builtInLedDuty?: number;
}

export interface McuSolveContext {
  pinStatesByPart: Record<string, Record<string, McuPinElectricalState>>;
  visualByPart?: Record<string, McuVisualIndicators>;
  heldInResetByPart?: Record<string, boolean>;
}

/**
 * Determines which pins on a microcontroller part are wired to at least one
 * external component pin in the compiled netlist.
 */
export function extractPinConnectivity(
  partId: string,
  board: BoardDefinition,
  pinNetMap: Record<string, string>
): Record<string, boolean> {
  const connected: Record<string, boolean> = {};
  const netHasExternalPin = new Map<string, boolean>();
  const prefix = `${partId}:`;

  for (const [k, net] of Object.entries(pinNetMap)) {
    if (!k.startsWith(prefix)) {
      netHasExternalPin.set(net, true);
    }
  }

  for (const pin of board.pins) {
    const net = pinNetMap[pinKey(partId, pin.pinId)];
    connected[pin.pinId] = Boolean(net && netHasExternalPin.get(net));
  }

  return connected;
}

/**
 * Extracts pin voltages relative to the board's GND reference for MCU ADC and GPIO sampling.
 */
export function extractMcuInputVoltages(
  partId: string,
  board: BoardDefinition,
  simResult: SimulationResult
): {
  pinVoltages: Record<string, number>;
  connectedPins: Record<string, boolean>;
  vcc: number;
  aref?: number;
  resetLow: boolean;
} {
  const output = simResult.componentOutputs[partId];
  const rawVoltages = output?.pinVoltages ?? {};
  const groundIds = resolveGroundPinIds(board);
  let vGnd = 0;
  for (const gid of groundIds) {
    if (rawVoltages[gid] !== undefined) {
      vGnd = rawVoltages[gid];
      break;
    }
  }

  const pinVoltages: Record<string, number> = {};
  for (const pin of board.pins) {
    const v = rawVoltages[pin.pinId];
    pinVoltages[pin.pinId] = v !== undefined ? v - vGnd : 0;
  }

  const connectedPins = extractPinConnectivity(
    partId,
    board,
    simResult.pinNetMap
  );

  const primaryVccId = board.electrical.primaryVccPinId;
  const measuredVcc =
    primaryVccId !== undefined ? pinVoltages[primaryVccId] : undefined;
  const vcc =
    measuredVcc !== undefined && Number.isFinite(measuredVcc) && measuredVcc > 0.5
      ? measuredVcc
      : board.vcc;

  const arefPin = board.pins.find((p) => p.capabilities.includes('aref'));
  const aref =
    arefPin && connectedPins[arefPin.pinId]
      ? pinVoltages[arefPin.pinId]
      : undefined;

  const resetPins = board.pins.filter((p) => p.capabilities.includes('reset'));
  const resetThreshold = Math.min(1.0, board.electrical.logicLowMaxV);
  const resetLow = Boolean(
    resetPins.some((pin) =>
      connectedPins[pin.pinId] &&
      (pinVoltages[pin.pinId] ?? vcc) < resetThreshold
    )
  );

  return {
    pinVoltages,
    connectedPins,
    vcc,
    aref,
    resetLow,
  };
}

interface WeightedResult {
  weight: number;
  result: SimulationResult;
}

function quantizeDuty(dutyCycle: number): number {
  return Math.round(dutyCycle * 1000) / 1000;
}

function collectActivePwmDuties(
  pinStatesByPart: Record<string, Record<string, McuPinElectricalState>>
): number[] {
  const duties = new Set<number>();
  for (const partPins of Object.values(pinStatesByPart)) {
    for (const st of Object.values(partPins)) {
      if (
        (st.mode === 'output_high' || st.mode === 'output_low') &&
        st.dutyCycle > 0.005 &&
        st.dutyCycle < 0.995
      ) {
        duties.add(quantizeDuty(st.dutyCycle));
      }
    }
  }
  return Array.from(duties).sort((a, b) => a - b);
}

function resolveNominalHighVoltage(st: McuPinElectricalState): number {
  if (st.driverVoltageNominal !== undefined && st.driverVoltageNominal > 0.5) {
    return st.driverVoltageNominal;
  }
  if (st.dutyCycle > 0.05 && st.drivenVoltage > 0.1) {
    return Math.max(0.5, Math.min(12, st.drivenVoltage / st.dutyCycle));
  }
  return 5.0;
}

function buildIntervalPinStates(
  pinStatesByPart: Record<string, Record<string, McuPinElectricalState>>,
  intervalEnd: number
): Record<string, Record<string, McuPinElectricalState>> {
  const next: Record<string, Record<string, McuPinElectricalState>> = {};
  for (const [partId, partPins] of Object.entries(pinStatesByPart)) {
    const mapped: Record<string, McuPinElectricalState> = {};
    for (const [pinId, st] of Object.entries(partPins)) {
      if (
        (st.mode === 'output_high' || st.mode === 'output_low') &&
        st.dutyCycle > 0.005 &&
        st.dutyCycle < 0.995
      ) {
        const isHigh = quantizeDuty(st.dutyCycle) >= intervalEnd - 1e-6;
        const highV = resolveNominalHighVoltage(st);
        mapped[pinId] = {
          ...st,
          mode: isHigh ? 'output_high' : 'output_low',
          drivenVoltage: isHigh ? highV : 0.0,
        };
      } else {
        mapped[pinId] = st;
      }
    }
    next[partId] = mapped;
  }
  return next;
}

function addWeightedRecord(
  target: Record<string, number>,
  source: Record<string, number> | undefined,
  weight: number
): void {
  if (!source) return;
  for (const [k, v] of Object.entries(source)) {
    if (Number.isFinite(v)) {
      target[k] = (target[k] ?? 0) + v * weight;
    }
  }
}

function mergeWeightedSimulationResults(
  slices: WeightedResult[],
  mcuContext: McuSolveContext
): SimulationResult {
  if (slices.length === 1) {
    return slices[0].result;
  }

  const base = slices[0].result;
  const nodeVoltages: Record<string, number> = {};
  const componentOutputs: Record<string, ComponentSimOutput> = {};
  const warningMap = new Map<string, SimulationWarning>();

  let totalIters = 0;
  let allConverged = true;

  for (const { weight, result } of slices) {
    totalIters += result.iterations;
    if (!result.converged) allConverged = false;
    addWeightedRecord(nodeVoltages, result.nodeVoltages, weight);

    for (const w of result.warnings) {
      if (!warningMap.has(w.id)) warningMap.set(w.id, w);
    }

    for (const [partId, out] of Object.entries(result.componentOutputs)) {
      let acc = componentOutputs[partId];
      if (!acc) {
        acc = {
          pinVoltages: {},
          currents: {},
          ...(out.powerWatts !== undefined ? { powerWatts: 0 } : {}),
          ...(out.supplyVoltage !== undefined ? { supplyVoltage: 0 } : {}),
          ...(out.supplyCurrent !== undefined ? { supplyCurrent: 0 } : {}),
          ...(out.supplyMode !== undefined ? { supplyMode: out.supplyMode } : {}),
          ...(out.ledBrightness !== undefined ? { ledBrightness: 0 } : {}),
          ...(out.rgbBrightness !== undefined
            ? { rgbBrightness: { r: 0, g: 0, b: 0 } }
            : {}),
          ...(out.motorRpm !== undefined ? { motorRpm: 0 } : {}),
          ...(out.meterValue !== undefined ? { meterValue: 0 } : {}),
          ...(out.meterUnit !== undefined ? { meterUnit: out.meterUnit } : {}),
          ...(out.logicInputs !== undefined ? { logicInputs: out.logicInputs } : {}),
          ...(out.logicOutput !== undefined ? { logicOutput: out.logicOutput } : {}),
          ...(out.mcuPowered !== undefined ? { mcuPowered: out.mcuPowered } : {}),
          ...(out.mcuLedBrightness !== undefined ? { mcuLedBrightness: 0 } : {}),
          ...(out.mcuTxActive !== undefined ? { mcuTxActive: out.mcuTxActive } : {}),
          ...(out.mcuRxActive !== undefined ? { mcuRxActive: out.mcuRxActive } : {}),
          ...(out.mcuPinModes !== undefined ? { mcuPinModes: out.mcuPinModes } : {}),
          ...(out.overcurrent !== undefined ? { overcurrent: false } : {}),
        };
        componentOutputs[partId] = acc;
      }

      addWeightedRecord(acc.pinVoltages, out.pinVoltages, weight);
      addWeightedRecord(acc.currents, out.currents, weight);

      if (out.powerWatts !== undefined) {
        acc.powerWatts = (acc.powerWatts ?? 0) + out.powerWatts * weight;
      }
      if (out.supplyVoltage !== undefined) {
        acc.supplyVoltage = (acc.supplyVoltage ?? 0) + out.supplyVoltage * weight;
      }
      if (out.supplyCurrent !== undefined) {
        acc.supplyCurrent = (acc.supplyCurrent ?? 0) + out.supplyCurrent * weight;
      }
      if (out.ledBrightness !== undefined) {
        acc.ledBrightness = (acc.ledBrightness ?? 0) + out.ledBrightness * weight;
      }
      if (out.rgbBrightness && acc.rgbBrightness) {
        acc.rgbBrightness.r += out.rgbBrightness.r * weight;
        acc.rgbBrightness.g += out.rgbBrightness.g * weight;
        acc.rgbBrightness.b += out.rgbBrightness.b * weight;
      }
      if (out.motorRpm !== undefined) {
        acc.motorRpm = (acc.motorRpm ?? 0) + out.motorRpm * weight;
      }
      if (out.meterValue !== undefined) {
        acc.meterValue = (acc.meterValue ?? 0) + out.meterValue * weight;
      }
      if (out.overcurrent) {
        acc.overcurrent = true;
      }
    }
  }

  // Restore exact duty-cycle LED indicator from MCU slice
  for (const [partId, visual] of Object.entries(mcuContext.visualByPart ?? {})) {
    const out = componentOutputs[partId];
    if (out && visual.builtInLedDuty !== undefined) {
      out.mcuLedBrightness = visual.builtInLedDuty;
    }
  }

  return {
    running: true,
    converged: allConverged,
    iterations: totalIters,
    nodeVoltages,
    pinNetMap: base.pinNetMap,
    componentOutputs,
    warnings: Array.from(warningMap.values()),
    netlistText: base.netlistText,
  };
}

/**
 * Solves the Cirkit MNA network coupled with one or more microcontroller boards.
 * When active PWM pins exist (0 < duty < 1), decomposes the PWM period into
 * piecewise-constant digital intervals so nonlinear and linear loads respond
 * accurately across multiple boards and voltage domains.
 */
export function solveCircuitWithMcu(
  projectName: string,
  parts: PlacedPart[],
  wires: Wire[],
  deviceMap: Record<string, DeviceDefinition>,
  mcuContext: McuSolveContext
): SimulationResult {
  // A single editor time budget covers all PWM slices in this solve.
  const deadline = performance.now() + 50;
  const solveWithServoOutputs = (result: SimulationResult): SimulationResult => {
    if (!result.running) return result;
    const componentOutputs = { ...result.componentOutputs };
    for (const part of parts) {
      if (part.deviceId !== 'positional-micro-servo') continue;
      const signalNet = result.pinNetMap[pinKey(part.id, 'signal')];
      let angle = 90;
      if (signalNet) {
        for (const [key, net] of Object.entries(result.pinNetMap)) {
          if (net !== signalNet) continue;
          const separator = key.indexOf(':');
          if (separator < 1) continue;
          const mcuPartId = key.slice(0, separator);
          const pinId = key.slice(separator + 1);
          const state = mcuContext.pinStatesByPart[mcuPartId]?.[pinId];
          const frequency = state?.pwmFrequencyHz ?? 50;
          const duty = state?.dutyCycle ?? 0;
          if (!state || (state.mode !== 'output_high' && state.mode !== 'output_low') || duty <= 0 || duty >= 0.2 || frequency < 40 || frequency > 70) continue;
          const pulseMicros = duty * (1_000_000 / frequency);
          angle = Math.max(0, Math.min(180, Math.round(((pulseMicros - 544) / (2400 - 544)) * 180)));
          break;
        }
      }
      componentOutputs[part.id] = {
        ...(componentOutputs[part.id] ?? { pinVoltages: {}, currents: {} }),
        servoAngle: angle,
      };
    }
    return { ...result, componentOutputs };
  };

  const duties = collectActivePwmDuties(mcuContext.pinStatesByPart);
  if (duties.length === 0) {
    return solveWithServoOutputs(solveCircuit(projectName, parts, wires, deviceMap, mcuContext, deadline));
  }

  const boundaries = [0, ...duties, 1];
  const slices: WeightedResult[] = [];

  for (let i = 0; i < boundaries.length - 1; i++) {
    const t0 = boundaries[i];
    const t1 = boundaries[i + 1];
    const weight = t1 - t0;
    if (weight <= 1e-6) continue;

    const intervalPinStates = buildIntervalPinStates(
      mcuContext.pinStatesByPart,
      t1
    );
    const intervalResult = solveCircuit(
      projectName,
      parts,
      wires,
      deviceMap,
      {
        ...mcuContext,
        pinStatesByPart: intervalPinStates,
      },
      deadline
    );
    if (!intervalResult.running) return intervalResult;
    slices.push({ weight, result: intervalResult });
  }

  if (slices.length === 0) {
    return solveWithServoOutputs(solveCircuit(projectName, parts, wires, deviceMap, mcuContext, deadline));
  }

  return solveWithServoOutputs(mergeWeightedSimulationResults(slices, mcuContext));
}
