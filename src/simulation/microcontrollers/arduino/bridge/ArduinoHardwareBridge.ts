import type {
  ComponentSimOutput,
  DeviceDefinition,
  PlacedPart,
  SimulationResult,
  SimulationWarning,
  Wire,
} from '../../../../types/circuit';
import { solveCircuit } from '../../../mnaSolver';
import { pinKey } from '../../../netlist';
import type {
  McuPinElectricalState,
  MicrocontrollerBoardDefinition,
} from '../../core/types';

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
  board: MicrocontrollerBoardDefinition,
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
  board: MicrocontrollerBoardDefinition,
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
  const vGnd = rawVoltages.gnd1 ?? rawVoltages.gnd2 ?? rawVoltages.gnd3 ?? 0;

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

  const vcc =
    pinVoltages['5v'] !== undefined && Number.isFinite(pinVoltages['5v'])
      ? Math.max(0, pinVoltages['5v'])
      : board.vcc;
  const aref = connectedPins.aref ? pinVoltages.aref : undefined;
  const resetLow = Boolean(connectedPins.reset && (pinVoltages.reset ?? vcc) < 1.0);

  return {
    pinVoltages,
    connectedPins,
    vcc: vcc > 0.5 ? vcc : board.vcc,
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
        mapped[pinId] = {
          ...st,
          mode: isHigh ? 'output_high' : 'output_low',
          drivenVoltage: isHigh ? 5.0 : 0.0,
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
 * Solves the CircuitBench MNA network coupled with microcontroller pin states.
 * When active PWM pins exist (0 < duty < 1), decomposes the PWM period into exact
 * piecewise-constant digital intervals so nonlinear loads (LEDs, RGB LEDs, BJTs)
 * and linear loads (motors, multimeters, resistors) respond accurately to PWM duty.
 */
export function solveCircuitWithMcu(
  projectName: string,
  parts: PlacedPart[],
  wires: Wire[],
  deviceMap: Record<string, DeviceDefinition>,
  mcuContext: McuSolveContext
): SimulationResult {
  const duties = collectActivePwmDuties(mcuContext.pinStatesByPart);
  if (duties.length === 0) {
    return solveCircuit(projectName, parts, wires, deviceMap, mcuContext);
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
      }
    );
    slices.push({ weight, result: intervalResult });
  }

  if (slices.length === 0) {
    return solveCircuit(projectName, parts, wires, deviceMap, mcuContext);
  }

  return mergeWeightedSimulationResults(slices, mcuContext);
}
