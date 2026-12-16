import type {
  ComponentSimOutput,
  DeviceDefinition,
  PlacedPart,
  SimulationWarning,
} from '../types/circuit';
import {
  getBreadboardInternalShorts,
  getBreadboardSupplyAnchors,
  parseBreadboardSize,
  readBreadboardSupplySettings,
} from '../utils/breadboard';
import { formatValueWithUnit } from '../utils/units';
import { ARDUINO_UNO_GPIO_PINS } from './microcontrollers/arduino/boards/ArduinoPinMap';
import type { McuSolveContext } from './microcontrollers/arduino/bridge/ArduinoHardwareBridge';

export interface CheckConnectionsContext {
  part: PlacedPart;
  device: DeviceDefinition;
  partLabel: string;
  getNet: (pinId: string) => string;
  pinNetMap: Record<string, string>;
  hasAnyActiveSupply: boolean;
  totalParts: number;
  addWarning: (warning: SimulationWarning) => void;
}

export interface MnaStampContext {
  part: PlacedPart;
  device: DeviceDefinition;
  nrIter: number;
  outerIter: number;
  hasAnyActiveSupply: boolean;
  nodeV: Record<string, number>;
  getNet: (pinId: string) => string;
  addConductance: (n1: string, n2: string, g: number) => void;
  addCurrentSource: (fromNet: string, toNet: string, amps: number) => void;
  /** Stamp voltage-controlled current source: current gm * (V_ctrlPos - V_ctrlNeg) flows outFromNet -> outToNet */
  addVccs: (
    outFromNet: string,
    outToNet: string,
    ctrlPosNet: string,
    ctrlNegNet: string,
    gm: number
  ) => void;
  recordDiodeError: (err: number) => void;
  stateMap: Map<string, unknown>;
  mcuContext?: McuSolveContext;
}

export interface BehavioralContext {
  part: PlacedPart;
  device: DeviceDefinition;
  hasAnyActiveSupply: boolean;
  nodeV: Record<string, number>;
  getNet: (pinId: string) => string;
  stateMap: Map<string, unknown>;
  mcuContext?: McuSolveContext;
}

export interface FinalizeContext {
  part: PlacedPart;
  device: DeviceDefinition;
  partLabel: string;
  nodeV: Record<string, number>;
  pinVoltages: Record<string, number>;
  hasAnyActiveSupply: boolean;
  getNet: (pinId: string) => string;
  pinNetMap: Record<string, string>;
  stateMap: Map<string, unknown>;
  addWarning: (warning: SimulationWarning) => void;
  mcuContext?: McuSolveContext;
}

export type DeviceSimulationModel = {
  isPowerSource?: boolean;
  groundPriority?: number;
  getGroundPinId?: (part: PlacedPart) => string | null;
  isActiveSupply?: (part: PlacedPart) => boolean;
  getInternalShorts?: (part: PlacedPart) => [string, string][];
  checkConnections?: (ctx: CheckConnectionsContext) => void;
  stamp: (ctx: MnaStampContext) => void;
  updateBehavioralState?: (ctx: BehavioralContext) => boolean;
  finalizeOutput?: (ctx: FinalizeContext) => Partial<ComponentSimOutput>;
};

/** Shockley diode equation with series resistance clamping for numerical stability */
export function diodeModel(
  vd: number,
  vf: number,
  rs: number,
  iNom = 0.015
): { id: number; geq: number } {
  const nVt = 0.052;
  const is = iNom * Math.exp(-vf / nVt);
  const vClamped = Math.min(vd, vf + 0.65);
  const expTerm = Math.exp(Math.max(-40, vClamped / nVt));
  const rawId = is * (expTerm - 1);
  const rawG = (is / nVt) * expTerm;
  const maxG = 1 / rs;
  if (rawG > maxG) {
    const vKnee = nVt * Math.log((maxG * nVt) / is);
    const idAtKnee = is * (Math.exp(vKnee / nVt) - 1);
    const id = idAtKnee + (vd - vKnee) * maxG;
    return { id, geq: maxG };
  }
  return { id: rawId, geq: Math.max(1e-9, rawG) };
}

/** Damped Newton-Raphson step limiter for diode junctions */
export function clampDiodeStep(
  rawVd: number,
  prevVd: number | undefined
): { vd: number; err: number } {
  if (prevVd === undefined) {
    return { vd: 0, err: Math.abs(rawVd) };
  }
  const vd =
    rawVd <= 0
      ? rawVd
      : Math.max(prevVd - 0.25, Math.min(prevVd + 0.35, rawVd));
  return { vd, err: Math.abs(rawVd - vd) };
}

const RGB_CHANNELS = [
  { pinId: 'r', propId: 'vfRed', defaultVf: 2.0, label: 'Red' },
  { pinId: 'g', propId: 'vfGreen', defaultVf: 3.0, label: 'Green' },
  { pinId: 'b', propId: 'vfBlue', defaultVf: 3.0, label: 'Blue' },
] as const;

const SUPPLY_R_INT = 0.01; // 10 mΩ internal source impedance in CV mode
const SUPPLY_G_INT = 1 / SUPPLY_R_INT;

function clampNum(raw: unknown, fallback: number, min: number, max = Infinity): number {
  const n = Number(raw ?? fallback);
  return Math.max(min, Math.min(max, Number.isFinite(n) ? n : fallback));
}

function partWarning(
  part: PlacedPart,
  id: string,
  severity: SimulationWarning['severity'],
  code: SimulationWarning['code'],
  message: string
): SimulationWarning {
  return { id, severity, code, message, partIds: [part.id], componentIds: [part.id] };
}

function checkPowerSourceConnections(
  ctx: CheckConnectionsContext,
  isOn: boolean
) {
  if (!isOn) return;
  const { part, partLabel, getNet, pinNetMap, totalParts, addWarning } = ctx;
  const posNet = getNet('pos');
  const negNet = getNet('neg');
  const isExternalPin = ([k, net]: [string, string], targetNet: string) =>
    !k.startsWith(part.id + ':') && net === targetNet;
  const entries = Object.entries(pinNetMap);
  const posConnected = entries.some((e) => isExternalPin(e, posNet));
  const negConnected = entries.some((e) => isExternalPin(e, negNet));

  if (posNet === negNet) {
    addWarning(
      partWarning(
        part,
        `warn-short-${part.id}`,
        'error',
        'SHORT_CIRCUIT',
        `Short circuit detected across ${partLabel} (+) and (-) terminals!`
      )
    );
  } else if (!posConnected) {
    addWarning(
      partWarning(
        part,
        `warn-open-pos-${part.id}`,
        'warning',
        'MISSING_POWER',
        `${partLabel} positive (+) terminal is not connected.`
      )
    );
  }

  if (!negConnected && totalParts > 1) {
    addWarning(
      partWarning(
        part,
        `warn-open-neg-${part.id}`,
        'warning',
        'MISSING_GROUND',
        `${partLabel} negative (-) / ground return is not connected to any component.`
      )
    );
  }
}

function stampDiodeJunction(
  ctx: Pick<MnaStampContext, 'nodeV' | 'addConductance' | 'addCurrentSource' | 'recordDiodeError' | 'stateMap'>,
  key: string,
  aNet: string,
  cNet: string,
  vf: number,
  rs: number,
  iNom = 0.015
) {
  const rawVd = (ctx.nodeV[aNet] ?? 0) - (ctx.nodeV[cNet] ?? 0);
  const { vd, err } = clampDiodeStep(rawVd, ctx.stateMap.get(key) as number | undefined);
  ctx.recordDiodeError(err);
  ctx.stateMap.set(key, vd);

  const { id: iDiode, geq } = diodeModel(vd, vf, rs, iNom);
  ctx.addConductance(aNet, cNet, geq);
  ctx.addCurrentSource(aNet, cNet, iDiode - geq * vd);
  return { vd, iDiode, geq };
}

function readSupplySettings(part: PlacedPart) {
  return {
    on: Boolean(part.properties.on ?? true),
    vSet: clampNum(part.properties.voltage, 5, 0, 30),
    iLim: clampNum(part.properties.currentLimit, 1, 0, 5),
  };
}

const resistorModel: DeviceSimulationModel = {
  stamp: ({ part, device, getNet, addConductance }) => {
    const p1 = device.pins[0]?.id ?? '1';
    const p2 = device.pins[1]?.id ?? '2';
    const r = clampNum(part.properties.resistance, 1000, 1e-4);
    addConductance(getNet(p1), getNet(p2), 1 / r);
  },
  finalizeOutput: ({ part, device, partLabel, pinVoltages, addWarning }) => {
    const p1 = device.pins[0]?.id ?? '1';
    const p2 = device.pins[1]?.id ?? '2';
    const r = clampNum(part.properties.resistance, 1000, 1e-4);
    const rating = clampNum(part.properties.powerRating, 0.25, 1e-4);

    const vDiff = (pinVoltages[p1] ?? 0) - (pinVoltages[p2] ?? 0);
    const current = vDiff / r;
    const powerWatts = (vDiff * vDiff) / r;
    const overPower = powerWatts > rating;

    if (overPower) {
      addWarning(
        partWarning(
          part,
          `warn-power-${part.id}`,
          'warning',
          'OVERPOWER',
          `${partLabel} is dissipating ${formatValueWithUnit(powerWatts, 'W')} (exceeds ${formatValueWithUnit(rating, 'W')} rating).`
        )
      );
    }

    return {
      currents: { [p1]: current, [p2]: -current },
      powerWatts,
      overcurrent: overPower,
    };
  },
};

const rgbLedCommonCathodeModel: DeviceSimulationModel = {
  stamp: (ctx) => {
    const { part, getNet } = ctx;
    const kNet = getNet('k');
    for (const ch of RGB_CHANNELS) {
      const vf = clampNum(part.properties[ch.propId], ch.defaultVf, 0.2);
      stampDiodeJunction(ctx, `rgb:${part.id}:${ch.pinId}`, getNet(ch.pinId), kNet, vf, 4);
    }
  },
  finalizeOutput: ({ part, partLabel, pinVoltages, addWarning }) => {
    const maxCurrent = clampNum(part.properties.maxCurrent, 0.02, 1e-4);

    const currents: Record<string, number> = {};
    const rgbBrightness = { r: 0, g: 0, b: 0 };
    const overChannels: string[] = [];
    let totalCathodeCurrent = 0;
    let totalPower = 0;

    for (const ch of RGB_CHANNELS) {
      const vf = clampNum(part.properties[ch.propId], ch.defaultVf, 0.2);
      const vd = (pinVoltages[ch.pinId] ?? 0) - (pinVoltages.k ?? 0);
      const iCh = diodeModel(vd, vf, 4).id;
      currents[ch.pinId] = iCh;
      totalCathodeCurrent += iCh;
      if (vd > 0 && iCh > 0) totalPower += vd * iCh;

      const brightness = iCh > 0.0002 ? Math.min(1, iCh / maxCurrent) : 0;
      rgbBrightness[ch.pinId] = brightness;

      if (iCh > maxCurrent * 1.15) {
        overChannels.push(`${ch.label} (${formatValueWithUnit(iCh, 'A')})`);
      }
    }
    currents.k = -totalCathodeCurrent;

    const over = overChannels.length > 0;
    if (over) {
      addWarning(
        partWarning(
          part,
          `warn-rgb-oc-${part.id}`,
          'warning',
          'OVERCURRENT',
          `${partLabel} overcurrent on ${overChannels.join(', ')} (exceeds ${formatValueWithUnit(maxCurrent, 'A')} rating).`
        )
      );
    }

    return {
      currents,
      rgbBrightness,
      ledBrightness: Math.max(rgbBrightness.r, rgbBrightness.g, rgbBrightness.b),
      overcurrent: over,
      powerWatts: totalPower,
    };
  },
};

const benchSupplyModel: DeviceSimulationModel = {
  isPowerSource: true,
  groundPriority: 1,
  getGroundPinId: () => 'neg',
  isActiveSupply: (part) => Boolean(part.properties.on ?? true),
  checkConnections: (ctx) => checkPowerSourceConnections(ctx, readSupplySettings(ctx.part).on),
  stamp: ({ part, getNet, addConductance, addCurrentSource, stateMap }) => {
    const pos = getNet('pos');
    const neg = getNet('neg');
    const { on, vSet, iLim } = readSupplySettings(part);

    if (!on) {
      addConductance(pos, neg, 1e-6);
      return;
    }

    const modeKey = `supplyMode:${part.id}`;
    const mode = (stateMap.get(modeKey) as 'CV' | 'CC' | undefined) ?? 'CV';

    if (mode === 'CV') {
      addConductance(pos, neg, SUPPLY_G_INT);
      addCurrentSource(neg, pos, vSet * SUPPLY_G_INT);
    } else if (iLim === 0) {
      // Zero current limit clamp: 0 A output with 0 V across terminals
      addConductance(pos, neg, 1e-6);
    } else {
      addConductance(pos, neg, 1e-8);
      addCurrentSource(neg, pos, iLim);
    }
  },
  updateBehavioralState: ({ part, nodeV, getNet, stateMap }) => {
    const { on, vSet, iLim } = readSupplySettings(part);
    if (!on) return false;

    const posNet = getNet('pos');
    const negNet = getNet('neg');
    const vOut = (nodeV[posNet] ?? 0) - (nodeV[negNet] ?? 0);
    const modeKey = `supplyMode:${part.id}`;
    const mode = (stateMap.get(modeKey) as 'CV' | 'CC' | undefined) ?? 'CV';

    if (mode === 'CV') {
      const iOut = (vSet - vOut) * SUPPLY_G_INT;
      const tripThreshold = iLim === 0 ? 1e-7 : iLim + 0.002;
      if (vSet > 0 && iOut > tripThreshold) {
        stateMap.set(modeKey, 'CC');
        return true;
      }
    } else {
      if (vSet === 0 || (iLim > 0 && vOut > vSet + 0.02)) {
        stateMap.set(modeKey, 'CV');
        return true;
      }
    }
    return false;
  },
  finalizeOutput: ({ part, partLabel, pinVoltages, getNet, stateMap, addWarning }) => {
    const { on, vSet, iLim } = readSupplySettings(part);
    const vDiff = (pinVoltages.pos ?? 0) - (pinVoltages.neg ?? 0);
    const modeKey = `supplyMode:${part.id}`;
    const mode: 'CV' | 'CC' | 'OFF' = !on
      ? 'OFF'
      : (stateMap.get(modeKey) as 'CV' | 'CC' | undefined) ?? 'CV';

    const iOut = !on
      ? 0
      : mode === 'CC'
      ? iLim
      : Math.max(0, (vSet - vDiff) * SUPPLY_G_INT);

    const posNet = getNet('pos');
    const negNet = getNet('neg');
    const isDeadShort = Boolean(on && mode === 'CC' && posNet !== negNet && iLim > 0 && vDiff < 0.25 && vSet > 0.5);
    if (on && mode === 'CC' && posNet !== negNet) {
      addWarning({
        id: `warn-cc-${part.id}`,
        severity: 'error',
        code: isDeadShort ? 'SHORT_CIRCUIT' : 'OVERCURRENT',
        message: isDeadShort
          ? `${partLabel} is in short-circuit protection (CC mode at ${iLim.toFixed(2)} A).`
          : `${partLabel} hit current limit (${iLim.toFixed(2)} A) and entered CC mode (${Math.max(0, vDiff).toFixed(2)} V).`,
        partIds: [part.id],
        componentIds: [part.id],  
      });
    }

    return {
      supplyVoltage: on ? Math.max(0, vDiff) : 0,
      supplyCurrent: iOut,
      supplyMode: mode,
      overcurrent: isDeadShort,
      currents: { pos: iOut, neg: -iOut },
    };
  },
};

const capacitorModel: DeviceSimulationModel = {
  stamp: ({ device, getNet, addConductance }) => {
    const p1 = device.pins[0]?.id ?? 'pos';
    const p2 = device.pins[1]?.id ?? 'neg';
    addConductance(getNet(p1), getNet(p2), 1e-9);
  },
  finalizeOutput: ({ part, device, partLabel, pinVoltages, addWarning }) => {
    const p1 = device.pins[0]?.id ?? 'pos';
    const p2 = device.pins[1]?.id ?? 'neg';
    const vDiff = (pinVoltages[p1] ?? 0) - (pinVoltages[p2] ?? 0);
    const reversePolarized = vDiff < -1.0;
    const overVoltage = vDiff > 25;
    if (reversePolarized || overVoltage) {
      addWarning({
        id: `warn-cap-ov-${part.id}`,
        severity: 'warning',
        code: 'OVERCURRENT',
        message: reversePolarized
          ? `${partLabel} electrolytic capacitor is reverse-biased (${vDiff.toFixed(2)} V).`
          : `${partLabel} voltage (${vDiff.toFixed(2)} V) exceeds 25 V rating.`,
        partIds: [part.id],
        componentIds: [part.id],
      });
    }
    return {
      overcurrent: reversePolarized || overVoltage,
    };
  },
};

function createDiodeLikeModel(opts: {
  keyPrefix: string;
  defaultVf: number;
  rs: number;
  defaultMaxI: number;
  minMaxI: number;
  overFactor: number;
  withBrightness?: boolean;
}): DeviceSimulationModel {
  return {
    stamp: (ctx) => {
      const aPin = ctx.device.pins[0]?.id ?? 'anode';
      const cPin = ctx.device.pins[1]?.id ?? 'cathode';
      const vf = clampNum(ctx.part.properties.forwardVoltage, opts.defaultVf, 0.2);
      stampDiodeJunction(
        ctx,
        `${opts.keyPrefix}:${ctx.part.id}`,
        ctx.getNet(aPin),
        ctx.getNet(cPin),
        vf,
        opts.rs
      );
    },
    finalizeOutput: ({ part, device, partLabel, pinVoltages, addWarning }) => {
      const aPin = device.pins[0]?.id ?? 'anode';
      const cPin = device.pins[1]?.id ?? 'cathode';
      const vf = clampNum(part.properties.forwardVoltage, opts.defaultVf, 0.2);
      const maxI = clampNum(part.properties.maxCurrent, opts.defaultMaxI, opts.minMaxI);
      const vd = (pinVoltages[aPin] ?? 0) - (pinVoltages[cPin] ?? 0);
      const iDiode = diodeModel(vd, vf, opts.rs).id;
      const over = iDiode > maxI * opts.overFactor;
      if (over) {
        addWarning(
          partWarning(
            part,
            `warn-${opts.keyPrefix}-oc-${part.id}`,
            'warning',
            'OVERCURRENT',
            `${partLabel} ${opts.withBrightness ? 'current' : 'forward current'} is ${formatValueWithUnit(iDiode, 'A')} (exceeds ${formatValueWithUnit(maxI, 'A')}${opts.withBrightness ? ' rating' : ''}).`
          )
        );
      }
      return {
        currents: { [aPin]: iDiode, [cPin]: -iDiode },
        ...(opts.withBrightness
          ? { ledBrightness: iDiode > 0.0002 ? Math.min(1, iDiode / maxI) : 0 }
          : {}),
        powerWatts: vd > 0 && iDiode > 0 ? vd * iDiode : 0,
        overcurrent: over,
      };
    },
  };
}

const diodeModelDef = createDiodeLikeModel({
  keyPrefix: 'diode',
  defaultVf: 0.7,
  rs: 1,
  defaultMaxI: 1.0,
  minMaxI: 0.01,
  overFactor: 1,
});

const ledModel = createDiodeLikeModel({
  keyPrefix: 'led',
  defaultVf: 2.0,
  rs: 4,
  defaultMaxI: 0.02,
  minMaxI: 0.001,
  overFactor: 1.15,
  withBrightness: true,
});

const potentiometerModel: DeviceSimulationModel = {
  stamp: ({ part, device, getNet, addConductance }) => {
    const t1 = device.pins[0]?.id ?? 't1';
    const wiper = device.pins[1]?.id ?? 'wiper';
    const t3 = device.pins[2]?.id ?? 't3';
    const totalR = Math.max(1, Number(part.properties.resistance ?? 10000));
    const wiperPct = Math.max(0, Math.min(100, Number(part.properties.wiper ?? 50))) / 100;
    const r1 = Math.max(0.1, totalR * wiperPct);
    const r2 = Math.max(0.1, totalR * (1 - wiperPct));
    addConductance(getNet(t1), getNet(wiper), 1 / r1);
    addConductance(getNet(wiper), getNet(t3), 1 / r2);
  },
};

const switchModel: DeviceSimulationModel = {
  stamp: ({ part, device, getNet, addConductance }) => {
    const p1 = device.pins[0]?.id ?? '1';
    const p2 = device.pins[1]?.id ?? '2';
    const closed = Boolean(part.properties.closed ?? false);
    addConductance(getNet(p1), getNet(p2), closed ? 20 : 1e-9);
  },
  finalizeOutput: ({ part, device, pinVoltages }) => {
    const p1 = device.pins[0]?.id ?? '1';
    const p2 = device.pins[1]?.id ?? '2';
    const closed = Boolean(part.properties.closed ?? false);
    const vDiff = (pinVoltages[p1] ?? 0) - (pinVoltages[p2] ?? 0);
    const i = closed ? vDiff * 20 : vDiff * 1e-9;
    return { currents: { [p1]: i, [p2]: -i } };
  },
};

const pushButtonModel: DeviceSimulationModel = {
  getInternalShorts: () => [
    ['1a', '1b'],
    ['2a', '2b'],
  ],
  stamp: ({ part, getNet, addConductance }) => {
    const pressed = Boolean(part.properties.pressed ?? false);
    addConductance(getNet('1a'), getNet('2a'), pressed ? 20 : 1e-9);
  },
};

const npnBjtModel: DeviceSimulationModel = {
  stamp: (ctx) => {
    const { part, getNet, addCurrentSource, addVccs } = ctx;
    const bNet = getNet('b');
    const cNet = getNet('c');
    const eNet = getNet('e');
    const beta = clampNum(part.properties.beta, 100, 10);
    const vbeOn = clampNum(part.properties.vbe, 0.7, 0.3);
    const betaR = 1.0;

    const be = stampDiodeJunction(ctx, `npn:be:${part.id}`, bNet, eNet, vbeOn, 5, 0.0005);
    const bc = stampDiodeJunction(
      ctx,
      `npn:bc:${part.id}`,
      bNet,
      cNet,
      Math.max(0.25, vbeOn - 0.15),
      2,
      0.0005
    );

    const gmF = beta * be.geq;
    const gmR = betaR * bc.geq;
    const iCeEq = beta * be.iDiode - betaR * bc.iDiode - gmF * be.vd + gmR * bc.vd;

    addVccs(cNet, eNet, bNet, eNet, gmF);
    addVccs(cNet, eNet, cNet, bNet, gmR);
    addCurrentSource(cNet, eNet, iCeEq);
  },
  finalizeOutput: ({ part, partLabel, pinVoltages, addWarning }) => {
    const beta = Math.max(10, Number(part.properties.beta ?? 100));
    const vbeOn = Math.max(0.3, Number(part.properties.vbe ?? 0.7));
    const vbe = (pinVoltages.b ?? 0) - (pinVoltages.e ?? 0);
    const vbc = (pinVoltages.b ?? 0) - (pinVoltages.c ?? 0);
    const iBe = diodeModel(vbe, vbeOn, 5, 0.0005).id;
    const iBc = diodeModel(vbc, Math.max(0.25, vbeOn - 0.15), 2, 0.0005).id;
    const ib = iBe + iBc;
    const ic = beta * iBe - iBc - 1.0 * iBc;
    const over = Math.abs(ic) > 0.8 || Math.abs(ib) > 0.15;
    if (over) {
      addWarning({
        id: `warn-npn-oc-${part.id}`,
        severity: 'warning',
        code: 'OVERCURRENT',
        message: `${partLabel} collector/base current (${formatValueWithUnit(Math.max(Math.abs(ic), Math.abs(ib)), 'A')}) exceeds safe limits.`,
        partIds: [part.id],
        componentIds: [part.id],
      });
    }
    return {
      currents: { b: ib, c: ic, e: -(ib + ic) },
      overcurrent: over,
    };
  },
};

const dcMotorModel: DeviceSimulationModel = {
  stamp: ({ part, device, getNet, addConductance }) => {
    const p1 = device.pins[0]?.id ?? 'pos';
    const p2 = device.pins[1]?.id ?? 'neg';
    const rm = Math.max(0.5, Number(part.properties.resistance ?? 12));
    addConductance(getNet(p1), getNet(p2), 1 / rm);
  },
  finalizeOutput: ({ part, device, partLabel, pinVoltages, addWarning }) => {
    const p1 = device.pins[0]?.id ?? 'pos';
    const p2 = device.pins[1]?.id ?? 'neg';
    const rm = Math.max(0.5, Number(part.properties.resistance ?? 12));
    const kv = Number(part.properties.kv ?? 1200);
    const vMotor = (pinVoltages[p1] ?? 0) - (pinVoltages[p2] ?? 0);
    const current = vMotor / rm;
    const powerWatts = vMotor * current;
    const over = Math.abs(current) > 2.0 || powerWatts > 24;
    if (over) {
      addWarning({
        id: `warn-motor-oc-${part.id}`,
        severity: 'warning',
        code: 'OVERCURRENT',
        message: `${partLabel} current is ${formatValueWithUnit(Math.abs(current), 'A')} (motor overloaded).`,
        partIds: [part.id],
        componentIds: [part.id],
      });
    }
    return {
      currents: { [p1]: current, [p2]: -current },
      motorRpm: Math.abs(vMotor) > 0.15 ? vMotor * kv : 0,
      powerWatts,
      overcurrent: over,
    };
  },
};

const multimeterModel: DeviceSimulationModel = {
  stamp: ({ part, device, hasAnyActiveSupply, getNet, addConductance, addCurrentSource }) => {
    const p1 = device.pins[0]?.id ?? 'pos';
    const p2 = device.pins[1]?.id ?? 'com';
    const mode = String(part.properties.mode ?? 'V');
    const pNet = getNet(p1);
    const cNet = getNet(p2);
    if (mode === 'A') {
      addConductance(pNet, cNet, 20);
    } else if (mode === 'Ω') {
      addConductance(pNet, cNet, 1e-7);
      if (!hasAnyActiveSupply) {
        addCurrentSource(cNet, pNet, 0.001);
      }
    } else {
      addConductance(pNet, cNet, 1e-7);
    }
  },
  finalizeOutput: ({ part, device, pinVoltages, hasAnyActiveSupply }) => {
    const p1 = device.pins[0]?.id ?? 'pos';
    const p2 = device.pins[1]?.id ?? 'com';
    const mode = String(part.properties.mode ?? 'V');
    const vDiff = (pinVoltages[p1] ?? 0) - (pinVoltages[p2] ?? 0);
    if (mode === 'A') {
      const amps = vDiff / 0.05;
      return { meterValue: amps, meterUnit: 'A', currents: { [p1]: amps } };
    }
    if (mode === 'Ω') {
      const ohms = hasAnyActiveSupply ? 0 : Math.max(0, Math.min(999999, vDiff / 0.001));
      return { meterValue: ohms, meterUnit: 'Ω' };
    }
    return { meterValue: vDiff, meterUnit: 'V' };
  },
};

interface BatterySpec {
  voltage: number;
  rInt: number;
  on: boolean;
  overCurrentLimit: number;
}

function createBatteryModel(readSpec: (part: PlacedPart) => BatterySpec): DeviceSimulationModel {
  return {
    isPowerSource: true,
    groundPriority: 2,
    getGroundPinId: () => 'neg',
    isActiveSupply: (part) => readSpec(part).on,
    checkConnections: (ctx) => checkPowerSourceConnections(ctx, readSpec(ctx.part).on),
    stamp: ({ part, getNet, addConductance, addCurrentSource }) => {
      const pos = getNet('pos');
      const neg = getNet('neg');
      const { on, voltage, rInt } = readSpec(part);
      if (!on) {
        addConductance(pos, neg, 1e-6);
        return;
      }
      const gInt = 1 / Math.max(0.01, rInt);
      addConductance(pos, neg, gInt);
      addCurrentSource(neg, pos, voltage * gInt);
    },
    finalizeOutput: ({ part, partLabel, pinVoltages, getNet, addWarning }) => {
      const { on, voltage, rInt, overCurrentLimit } = readSpec(part);
      const vDiff = (pinVoltages.pos ?? 0) - (pinVoltages.neg ?? 0);
      const gInt = 1 / Math.max(0.01, rInt);
      const iOut = on ? Math.max(0, (voltage - vDiff) * gInt) : 0;
      const posNet = getNet('pos');
      const negNet = getNet('neg');
      const isOvercurrent = Boolean(on && posNet !== negNet && iOut > overCurrentLimit);

      if (isOvercurrent) {
        addWarning({
          id: `warn-bat-oc-${part.id}`,
          severity: 'warning',
          code: 'OVERCURRENT',
          message: `${partLabel} output current is ${formatValueWithUnit(iOut, 'A')} (heavy load / near short).`,
          partIds: [part.id],
          componentIds: [part.id],
        });
      }

      return {
        supplyVoltage: on ? Math.max(0, vDiff) : 0,
        supplyCurrent: iOut,
        supplyMode: on ? 'CV' : 'OFF',
        overcurrent: isOvercurrent,
        currents: { pos: iOut, neg: -iOut },
      };
    },
  };
}

const battery9vModel = createBatteryModel((part) => {
  const rawV = Number(part.properties.voltage ?? 9);
  const rawR = Number(part.properties.internalResistance ?? 1.5);
  return {
    voltage: Math.max(0, Math.min(12, Number.isFinite(rawV) ? rawV : 9)),
    rInt: Math.max(0.05, Math.min(50, Number.isFinite(rawR) ? rawR : 1.5)),
    on: true,
    overCurrentLimit: 2.0,
  };
});

const batteryPackModel = createBatteryModel((part) => {
  const rawCount = Number(part.properties.count ?? 1);
  const count = Math.max(1, Math.min(4, Number.isFinite(rawCount) ? Math.round(rawCount) : 1));
  const cellType = String(part.properties.cellType ?? 'AA') === 'AAA' ? 'AAA' : 'AA';
  const hasSwitch = String(part.properties.builtInSwitch ?? 'no') === 'yes';
  const on = hasSwitch ? Boolean(part.properties.switchOn ?? true) : true;
  return {
    voltage: count * 1.5,
    rInt: count * (cellType === 'AAA' ? 0.25 : 0.15),
    on,
    overCurrentLimit: cellType === 'AAA' ? 2.0 : 3.5,
  };
});

const LOGIC_G_IN = 1e-6; // 1 MΩ input pull-down keeps open/switch-disconnected inputs cleanly LOW
const LOGIC_R_OUT = 25; // 25 Ω CMOS output driver impedance
const LOGIC_G_OUT = 1 / LOGIC_R_OUT;
const LOGIC_MAX_OUTPUT_CURRENT = 0.05; // 50 mA output source/sink limit

function readLogicGateSettings(part: PlacedPart) {
  return {
    vHigh: clampNum(part.properties.highVoltage, 5, 1.2, 15),
    threshold: clampNum(part.properties.threshold, 2.5, 0.5, 10),
  };
}

function createLogicGateModel(
  inputPins: readonly string[],
  evaluate: (inputs: boolean[]) => boolean
): DeviceSimulationModel {
  return {
    stamp: ({ part, hasAnyActiveSupply, getNet, addConductance, addCurrentSource, stateMap }) => {
      for (const pinId of inputPins) {
        addConductance(getNet(pinId), '0', LOGIC_G_IN);
      }

      const yNet = getNet('y');
      if (!hasAnyActiveSupply) {
        addConductance(yNet, '0', LOGIC_G_IN);
        return;
      }

      const { vHigh } = readLogicGateSettings(part);
      const outHigh = Boolean(stateMap.get(`logicOut:${part.id}`) ?? false);
      const vTarget = outHigh ? vHigh : 0;
      addConductance(yNet, '0', LOGIC_G_OUT);
      if (vTarget !== 0) {
        addCurrentSource('0', yNet, vTarget * LOGIC_G_OUT);
      }
    },
    updateBehavioralState: ({ part, hasAnyActiveSupply, nodeV, getNet, stateMap }) => {
      const stateKey = `logicOut:${part.id}`;
      const prev = Boolean(stateMap.get(stateKey) ?? false);
      const { threshold } = readLogicGateSettings(part);
      const next = hasAnyActiveSupply
        ? evaluate(inputPins.map((pid) => (nodeV[getNet(pid)] ?? 0) >= threshold))
        : false;
      if (next !== prev) {
        stateMap.set(stateKey, next);
        return true;
      }
      return false;
    },
    finalizeOutput: ({ part, partLabel, pinVoltages, hasAnyActiveSupply, addWarning }) => {
      const { vHigh, threshold } = readLogicGateSettings(part);
      const logicInputs: Record<string, boolean> = {};
      const currents: Record<string, number> = {};

      for (const pid of inputPins) {
        const vIn = pinVoltages[pid] ?? 0;
        logicInputs[pid] = Boolean(hasAnyActiveSupply && vIn >= threshold);
        currents[pid] = vIn * LOGIC_G_IN;
      }

      const logicOutput = hasAnyActiveSupply
        ? evaluate(inputPins.map((pid) => logicInputs[pid]))
        : false;

      if (!hasAnyActiveSupply) {
        currents.y = (pinVoltages.y ?? 0) * LOGIC_G_IN;
        return {
          currents,
          logicInputs,
          logicOutput: false,
          powerWatts: 0,
          overcurrent: false,
        };
      }

      const vTarget = logicOutput ? vHigh : 0;
      const vY = pinVoltages.y ?? 0;
      const iOut = (vTarget - vY) * LOGIC_G_OUT;
      const absOut = Math.abs(iOut);
      const over = absOut > LOGIC_MAX_OUTPUT_CURRENT * 1.1;

      if (over) {
        addWarning(
          partWarning(
            part,
            `warn-logic-oc-${part.id}`,
            'warning',
            'OVERCURRENT',
            `${partLabel} output current is ${formatValueWithUnit(absOut, 'A')} (exceeds ${formatValueWithUnit(LOGIC_MAX_OUTPUT_CURRENT, 'A')} rating).`
          )
        );
      }

      currents.y = iOut;
      return {
        currents,
        logicInputs,
        logicOutput,
        powerWatts: Math.abs(vTarget - vY) * absOut,
        overcurrent: over,
      };
    },
  };
}

const logicAndModel = createLogicGateModel(['a', 'b'], ([a, b]) => a && b);
const logicOrModel = createLogicGateModel(['a', 'b'], ([a, b]) => a || b);
const logicNotModel = createLogicGateModel(['in'], ([a]) => !a);
const logicNandModel = createLogicGateModel(['a', 'b'], ([a, b]) => !(a && b));
const logicNorModel = createLogicGateModel(['a', 'b'], ([a, b]) => !(a || b));
const logicXorModel = createLogicGateModel(['a', 'b'], ([a, b]) => a !== b);
const logicXnorModel = createLogicGateModel(['a', 'b'], ([a, b]) => a === b);
const logicBufferModel = createLogicGateModel(['in'], ([a]) => a);

const UNO_GPIO_G_OUT = 1 / 30; // ~30 Ω ATmega328P pin output driver impedance
const UNO_GPIO_G_PULLUP = 1 / 35000; // ~35 kΩ internal pull-up resistor
const UNO_GPIO_G_HIZ = 1e-8; // 100 MΩ Hi-Z input
const UNO_MAX_PIN_CURRENT_A = 0.04; // 40 mA absolute max per I/O pin
const UNO_5V_G_OUT = 10; // 0.1 Ω 5V rail impedance
const UNO_3V3_G_OUT = 5; // 0.2 Ω 3.3V rail impedance

function isArduinoPowered(
  part: PlacedPart,
  nodeV?: Record<string, number>,
  getNet?: (pinId: string) => string
): boolean {
  if (Boolean(part.properties.usbPowered ?? true)) return true;
  if (nodeV && getNet) {
    const vVin = (nodeV[getNet('vin')] ?? 0) - (nodeV[getNet('gnd1')] ?? 0);
    if (vVin >= 6.0) return true;
  }
  return false;
}

const arduinoUnoModel: DeviceSimulationModel = {
  isPowerSource: true,
  groundPriority: 3,
  getGroundPinId: () => 'gnd1',
  isActiveSupply: (part) => Boolean(part.properties.usbPowered ?? true),
  getInternalShorts: () => [
    ['gnd1', 'gnd2'],
    ['gnd1', 'gnd3'],
  ],
  stamp: ({ part, nodeV, getNet, addConductance, addCurrentSource, mcuContext }) => {
    const gndNet = getNet('gnd1');
    const powered = isArduinoPowered(part, nodeV, getNet);
    const fiveVNet = getNet('5v');
    const threeVNet = getNet('3v3');
    const iorefNet = getNet('ioref');
    const resetNet = getNet('reset');

    if (powered) {
      addConductance(fiveVNet, gndNet, UNO_5V_G_OUT);
      addCurrentSource(gndNet, fiveVNet, 5.0 * UNO_5V_G_OUT);

      addConductance(iorefNet, gndNet, 1.0);
      addCurrentSource(gndNet, iorefNet, 5.0);

      addConductance(threeVNet, gndNet, UNO_3V3_G_OUT);
      addCurrentSource(gndNet, threeVNet, 3.3 * UNO_3V3_G_OUT);

      // 10k pull-up on RESET pin
      addConductance(resetNet, gndNet, 1e-4);
      addCurrentSource(gndNet, resetNet, 5.0 * 1e-4);
    } else {
      addConductance(fiveVNet, gndNet, UNO_GPIO_G_HIZ);
      addConductance(threeVNet, gndNet, UNO_GPIO_G_HIZ);
      addConductance(iorefNet, gndNet, UNO_GPIO_G_HIZ);
      addConductance(resetNet, gndNet, UNO_GPIO_G_HIZ);
    }

    const heldInReset = Boolean(mcuContext?.heldInResetByPart?.[part.id]);
    const partPins = mcuContext?.pinStatesByPart[part.id];

    for (const pin of ARDUINO_UNO_GPIO_PINS) {
      const pinNet = getNet(pin.pinId);
      if (!powered || heldInReset) {
        addConductance(pinNet, gndNet, UNO_GPIO_G_HIZ);
        continue;
      }

      const st = partPins?.[pin.pinId];
      if (!st || st.mode === 'input' || st.mode === 'analog' || st.mode === 'disconnected') {
        addConductance(pinNet, gndNet, UNO_GPIO_G_HIZ);
      } else if (st.mode === 'input_pullup') {
        addConductance(pinNet, gndNet, UNO_GPIO_G_PULLUP);
        addCurrentSource(gndNet, pinNet, 5.0 * UNO_GPIO_G_PULLUP);
      } else if (st.mode === 'output_high') {
        const vTarget = st.drivenVoltage || 5.0;
        addConductance(pinNet, gndNet, UNO_GPIO_G_OUT);
        addCurrentSource(gndNet, pinNet, vTarget * UNO_GPIO_G_OUT);
      } else if (st.mode === 'output_low') {
        addConductance(pinNet, gndNet, UNO_GPIO_G_OUT);
      } else {
        addConductance(pinNet, gndNet, UNO_GPIO_G_HIZ);
      }
    }
  },
  finalizeOutput: ({
    part,
    partLabel,
    nodeV,
    pinVoltages,
    getNet,
    addWarning,
    mcuContext,
  }) => {
    const powered = isArduinoPowered(part, nodeV, getNet);
    const heldInReset = Boolean(mcuContext?.heldInResetByPart?.[part.id]);
    const partPins = mcuContext?.pinStatesByPart[part.id];
    const visual = mcuContext?.visualByPart?.[part.id];

    const vGnd = pinVoltages.gnd1 ?? 0;
    const currents: Record<string, number> = {};
    const mcuPinModes: Record<string, string> = {};
    const overPins: string[] = [];

    for (const pin of ARDUINO_UNO_GPIO_PINS) {
      const vRel = (pinVoltages[pin.pinId] ?? vGnd) - vGnd;
      const st = partPins?.[pin.pinId];
      mcuPinModes[pin.pinId] = powered && !heldInReset && st ? st.mode : 'input';

      if (powered && !heldInReset && st) {
        if (st.mode === 'output_high') {
          const iOut = ((st.drivenVoltage || 5.0) - vRel) * UNO_GPIO_G_OUT;
          currents[pin.pinId] = iOut;
          if (Math.abs(iOut) > UNO_MAX_PIN_CURRENT_A * 1.05) {
            overPins.push(`${pin.pinId.toUpperCase()} (${formatValueWithUnit(Math.abs(iOut), 'A')})`);
          }
        } else if (st.mode === 'output_low') {
          const iOut = -vRel * UNO_GPIO_G_OUT;
          currents[pin.pinId] = iOut;
          if (Math.abs(iOut) > UNO_MAX_PIN_CURRENT_A * 1.05) {
            overPins.push(`${pin.pinId.toUpperCase()} (${formatValueWithUnit(Math.abs(iOut), 'A')})`);
          }
        } else if (st.mode === 'input_pullup') {
          currents[pin.pinId] = (5.0 - vRel) * UNO_GPIO_G_PULLUP;
        } else {
          currents[pin.pinId] = -vRel * UNO_GPIO_G_HIZ;
        }
      } else {
        currents[pin.pinId] = 0;
      }
    }

    const v5 = (pinVoltages['5v'] ?? vGnd) - vGnd;
    const i5v = powered ? Math.max(0, (5.0 - v5) * UNO_5V_G_OUT) : 0;
    currents['5v'] = i5v;
    const railOvercurrent = powered && i5v > 0.55;

    if (overPins.length > 0 || railOvercurrent) {
      addWarning({
        id: `warn-uno-oc-${part.id}`,
        severity: 'warning',
        code: 'OVERCURRENT',
        message:
          overPins.length > 0
            ? `${partLabel} GPIO overcurrent on ${overPins.join(', ')} (exceeds 40 mA ATmega328P pin limit; add a series resistor).`
            : `${partLabel} 5V regulator current (${formatValueWithUnit(i5v, 'A')}) exceeds 500 mA limit.`,
        partIds: [part.id],
        componentIds: [part.id],
      });
    }

    const d13State = partPins?.d13;
    const vD13 = (pinVoltages.d13 ?? vGnd) - vGnd;
    const mcuLedBrightness =
      visual?.builtInLedDuty !== undefined
        ? visual.builtInLedDuty
        : d13State?.mode === 'output_high'
          ? d13State.dutyCycle
          : powered && vD13 > 2.5
            ? 1
            : 0;

    return {
      currents,
      supplyVoltage: powered ? Math.max(0, v5) : 0,
      supplyCurrent: i5v,
      supplyMode: powered ? 'CV' : 'OFF',
      mcuPowered: powered,
      mcuLedBrightness: powered ? mcuLedBrightness : 0,
      mcuTxActive: Boolean(powered && visual?.txActive),
      mcuRxActive: Boolean(powered && visual?.rxActive),
      mcuPinModes,
      overcurrent: overPins.length > 0 || railOvercurrent,
    };
  },
};

const BB_SUPPLY_G_REG = 20; // 50 mΩ LDO output impedance

const breadboardModel: DeviceSimulationModel = {
  getInternalShorts: (part) =>
    getBreadboardInternalShorts(parseBreadboardSize(part.properties.size), false),
  stamp: () => {
    // Passive interconnect only; internal strip/rail topology is handled via getInternalShorts
  },
};

interface BbSupplyCcState {
  cc: boolean;
  topFrac: number;
  botFrac: number;
}

const breadboardSupplyModel: DeviceSimulationModel = {
  isPowerSource: true,
  groundPriority: 2,
  getGroundPinId: (part) =>
    getBreadboardSupplyAnchors(parseBreadboardSize(part.properties.size)).gndPinId,
  isActiveSupply: (part) => {
    const { powerOn, topV, botV } = readBreadboardSupplySettings(part);
    return powerOn && (topV > 0 || botV > 0);
  },
  getInternalShorts: (part) =>
    getBreadboardInternalShorts(parseBreadboardSize(part.properties.size), true),
  checkConnections: ({ part, partLabel, getNet, addWarning }) => {
    const { size, hasBottomRail, powerOn, topV, botV } = readBreadboardSupplySettings(part);
    if (!powerOn) return;
    const anchors = getBreadboardSupplyAnchors(size);
    const gndNet = getNet(anchors.gndPinId);
    const topNet = getNet(anchors.topPosPinId);
    const botNet = anchors.botPosPinId ? getNet(anchors.botPosPinId) : null;
    const topShort = topV > 0 && topNet === gndNet;
    const botShort = hasBottomRail && botV > 0 && botNet === gndNet;
    if (topShort || botShort) {
      addWarning(
        partWarning(
          part,
          `warn-short-${part.id}`,
          'error',
          'SHORT_CIRCUIT',
          `Short circuit detected on ${partLabel} ${topShort && botShort ? 'top and bottom' : topShort ? 'top' : 'bottom'} power rail!`
        )
      );
    }
  },
  stamp: ({ part, getNet, addConductance, addCurrentSource, stateMap }) => {
    const { size, hasBottomRail, powerOn, topV, botV, currentLimit } =
      readBreadboardSupplySettings(part);
    const anchors = getBreadboardSupplyAnchors(size);
    const gndNet = getNet(anchors.gndPinId);
    const topNet = getNet(anchors.topPosPinId);
    const botNet = hasBottomRail && anchors.botPosPinId ? getNet(anchors.botPosPinId) : null;

    if (!powerOn || (topV === 0 && botV === 0)) {
      addConductance(topNet, gndNet, 1e-6);
      if (botNet && botNet !== topNet) addConductance(botNet, gndNet, 1e-6);
      return;
    }

    const ccState = stateMap.get(`bbSupplyCC:${part.id}`) as BbSupplyCcState | undefined;
    if (!ccState?.cc) {
      if (topV > 0) {
        addConductance(topNet, gndNet, BB_SUPPLY_G_REG);
        addCurrentSource(gndNet, topNet, topV * BB_SUPPLY_G_REG);
      } else {
        addConductance(topNet, gndNet, 1e-6);
      }
      if (botNet) {
        if (botV > 0) {
          addConductance(botNet, gndNet, BB_SUPPLY_G_REG);
          addCurrentSource(gndNet, botNet, botV * BB_SUPPLY_G_REG);
        } else if (botNet !== topNet) {
          addConductance(botNet, gndNet, 1e-6);
        }
      }
    } else {
      if (topV > 0) {
        addConductance(topNet, gndNet, 1e-8);
        addCurrentSource(gndNet, topNet, currentLimit * ccState.topFrac);
      } else {
        addConductance(topNet, gndNet, 1e-6);
      }
      if (botNet) {
        if (botV > 0) {
          addConductance(botNet, gndNet, 1e-8);
          addCurrentSource(gndNet, botNet, currentLimit * ccState.botFrac);
        } else if (botNet !== topNet) {
          addConductance(botNet, gndNet, 1e-6);
        }
      }
    }
  },
  updateBehavioralState: ({ part, nodeV, getNet, stateMap }) => {
    const { size, hasBottomRail, powerOn, topV, botV, currentLimit } =
      readBreadboardSupplySettings(part);
    if (!powerOn || (topV === 0 && botV === 0)) return false;

    const anchors = getBreadboardSupplyAnchors(size);
    const gndNet = getNet(anchors.gndPinId);
    const topNet = getNet(anchors.topPosPinId);
    const botNet = hasBottomRail && anchors.botPosPinId ? getNet(anchors.botPosPinId) : null;
    const vGnd = nodeV[gndNet] ?? 0;
    const vTop = (nodeV[topNet] ?? 0) - vGnd;
    const vBot = botNet ? (nodeV[botNet] ?? 0) - vGnd : 0;

    const key = `bbSupplyCC:${part.id}`;
    const ccState = (stateMap.get(key) as BbSupplyCcState | undefined) ?? {
      cc: false,
      topFrac: topV > 0 ? 1 : 0,
      botFrac: 0,
    };

    if (!ccState.cc) {
      const iTop = topV > 0 ? Math.max(0, (topV - vTop) * BB_SUPPLY_G_REG) : 0;
      const iBot = botNet && botV > 0 ? Math.max(0, (botV - vBot) * BB_SUPPLY_G_REG) : 0;
      const iTotal = iTop + iBot;
      if (iTotal > currentLimit + 0.005) {
        const topFrac = iTotal > 0 ? iTop / iTotal : topV > 0 ? 1 : 0;
        const botFrac = iTotal > 0 ? iBot / iTotal : 1 - topFrac;
        stateMap.set(key, { cc: true, topFrac, botFrac });
        return true;
      }
    } else {
      const topRecovered = topV === 0 || vTop > topV + 0.02;
      const botRecovered = !botNet || botV === 0 || vBot > botV + 0.02;
      if (topRecovered && botRecovered) {
        stateMap.set(key, { cc: false, topFrac: 1, botFrac: 0 });
        return true;
      }
    }
    return false;
  },
  finalizeOutput: ({ part, partLabel, pinVoltages, getNet, stateMap, addWarning }) => {
    const { size, hasBottomRail, powerOn, topV, botV, currentLimit } =
      readBreadboardSupplySettings(part);
    const anchors = getBreadboardSupplyAnchors(size);
    const gndNet = getNet(anchors.gndPinId);
    const topNet = getNet(anchors.topPosPinId);
    const botNet = hasBottomRail && anchors.botPosPinId ? getNet(anchors.botPosPinId) : null;

    const vGnd = pinVoltages[anchors.gndPinId] ?? 0;
    const vTop = (pinVoltages[anchors.topPosPinId] ?? 0) - vGnd;
    const vBot =
      hasBottomRail && anchors.botPosPinId
        ? (pinVoltages[anchors.botPosPinId] ?? 0) - vGnd
        : 0;

    const ccState = stateMap.get(`bbSupplyCC:${part.id}`) as BbSupplyCcState | undefined;
    const isCC = Boolean(powerOn && (topV > 0 || botV > 0) && ccState?.cc);

    const iTop =
      !powerOn || topV === 0
        ? 0
        : isCC
          ? currentLimit * (ccState?.topFrac ?? 1)
          : Math.max(0, (topV - vTop) * BB_SUPPLY_G_REG);
    const iBot =
      !powerOn || !botNet || botV === 0
        ? 0
        : isCC
          ? currentLimit * (ccState?.botFrac ?? 0)
          : Math.max(0, (botV - vBot) * BB_SUPPLY_G_REG);
    const iTotal = iTop + iBot;

    const hasDirectShort =
      (topV > 0 && topNet === gndNet) || (Boolean(botNet) && botV > 0 && botNet === gndNet);
    const isDeadShort = Boolean(
      isCC &&
        !hasDirectShort &&
        ((topV > 0 && vTop < 0.25) || (Boolean(botNet) && botV > 0 && vBot < 0.25))
    );

    if (isCC && !hasDirectShort) {
      addWarning({
        id: `warn-bb-cc-${part.id}`,
        severity: isDeadShort ? 'error' : 'warning',
        code: isDeadShort ? 'SHORT_CIRCUIT' : 'OVERCURRENT',
        message: isDeadShort
          ? `${partLabel} integrated power supply is in short-circuit protection (limited to ${currentLimit.toFixed(2)} A).`
          : `${partLabel} integrated power supply hit ${currentLimit.toFixed(2)} A current limit.`,
        partIds: [part.id],
        componentIds: [part.id],
      });
    }

    const activeVoltages = [
      ...(topV > 0 ? [Math.max(0, vTop)] : []),
      ...(botNet && botV > 0 ? [Math.max(0, vBot)] : []),
    ];
    const displayV =
      !powerOn || activeVoltages.length === 0 ? 0 : Math.max(...activeVoltages);

    const currents: Record<string, number> = {
      [anchors.topPosPinId]: iTop,
      [anchors.gndPinId]: -iTotal,
    };
    if (anchors.botPosPinId) {
      currents[anchors.botPosPinId] = iBot;
    }

    return {
      supplyVoltage: displayV,
      supplyCurrent: iTotal,
      supplyMode: !powerOn || (topV === 0 && botV === 0) ? 'OFF' : isCC ? 'CC' : 'CV',
      overcurrent: isCC || hasDirectShort,
      currents,
    };
  },
};

export const SIMULATION_MODELS: Record<string, DeviceSimulationModel> = {
  resistor: resistorModel,
  rgbLedCommonCathode: rgbLedCommonCathodeModel,
  benchSupply: benchSupplyModel,
  battery9v: battery9vModel,
  batteryPack: batteryPackModel,
  capacitor: capacitorModel,
  diode: diodeModelDef,
  led: ledModel,
  potentiometer: potentiometerModel,
  switch: switchModel,
  pushButton: pushButtonModel,
  npnBjt: npnBjtModel,
  dcMotor: dcMotorModel,
  multimeter: multimeterModel,
  logicAnd: logicAndModel,
  logicOr: logicOrModel,
  logicNot: logicNotModel,
  logicNand: logicNandModel,
  logicNor: logicNorModel,
  logicXor: logicXorModel,
  logicXnor: logicXnorModel,
  logicBuffer: logicBufferModel,
  arduinoUno: arduinoUnoModel,
  breadboard: breadboardModel,
  breadboardSupply: breadboardSupplyModel,
};
