import type { DevicePin, PlacedPart } from '../types/circuit';

export type BreadboardSize = 'mini' | 'half' | 'full' | 'large';
export type BreadboardColor = 'white' | 'translucent' | 'blue' | 'black';

export interface BreadboardSizeSpec {
  id: BreadboardSize;
  label: string;
  shortLabel: string;
  points: number;
  cols: number;
  sections: number;
  hasRails: boolean;
  railGroups: number;
  bodyWidth: number;
  bodyHeight: number;
}

export const BREADBOARD_SIZES: Record<BreadboardSize, BreadboardSizeSpec> = {
  mini: {
    id: 'mini',
    label: 'Mini (170 pts)',
    shortLabel: '170 PTS',
    points: 170,
    cols: 17,
    sections: 1,
    hasRails: false,
    railGroups: 0,
    bodyWidth: 190,
    bodyHeight: 140,
  },
  half: {
    id: 'half',
    label: 'Half (400 pts)',
    shortLabel: '400 PTS',
    points: 400,
    cols: 30,
    sections: 1,
    hasRails: true,
    railGroups: 5,
    bodyWidth: 320,
    bodyHeight: 200,
  },
  full: {
    id: 'full',
    label: 'Full (830 pts)',
    shortLabel: '830 PTS',
    points: 830,
    cols: 63,
    sections: 1,
    hasRails: true,
    railGroups: 10,
    bodyWidth: 650,
    bodyHeight: 200,
  },
  large: {
    id: 'large',
    label: 'Large (1660 pts)',
    shortLabel: '1660 PTS',
    points: 1660,
    cols: 63,
    sections: 2,
    hasRails: true,
    railGroups: 10,
    bodyWidth: 650,
    bodyHeight: 400,
  },
};

export const TOP_ROWS = ['a', 'b', 'c', 'd', 'e'] as const;
export const BOT_ROWS = ['f', 'g', 'h', 'i', 'j'] as const;
export const ALL_ROWS = [...TOP_ROWS, ...BOT_ROWS] as const;

const TOP_ROW_YS = [-55, -45, -35, -25, -15] as const;
const BOT_ROW_YS = [15, 25, 35, 45, 55] as const;
const TOP_RAIL_POS_Y = -85;
const TOP_RAIL_NEG_Y = -75;
const BOT_RAIL_POS_Y = 75;
const BOT_RAIL_NEG_Y = 85;

export const SUPPLY_MODULE_WIDTH = 64;

export function parseBreadboardSize(
  raw: unknown,
  fallback: BreadboardSize = 'half'
): BreadboardSize {
  if (raw === 'mini' || raw === 'half' || raw === 'full' || raw === 'large') {
    return raw;
  }
  return fallback;
}

export function parseBreadboardColor(
  raw: unknown,
  fallback: BreadboardColor = 'white'
): BreadboardColor {
  if (
    raw === 'white' ||
    raw === 'translucent' ||
    raw === 'blue' ||
    raw === 'black'
  ) {
    return raw;
  }
  return fallback;
}

function getColumnXs(cols: number): number[] {
  const half = (cols - 1) / 2;
  const xs: number[] = [];
  for (let c = 0; c < cols; c++) {
    xs.push((c - half) * 10);
  }
  return xs;
}

function getRailXs(size: BreadboardSize): number[] {
  if (size === 'half') {
    // 5 groups of 5 holes = 25 holes, symmetric on 10px grid within [-140..140]
    const xs: number[] = [];
    const groupStarts = [-140, -80, -20, 40, 100];
    for (const start of groupStarts) {
      for (let i = 0; i < 5; i++) {
        xs.push(start + i * 10);
      }
    }
    return xs;
  }
  if (size === 'full' || size === 'large') {
    // 10 groups of 5 holes = 50 holes, split at center [-300..-20] & [20..300]
    const xs: number[] = [];
    const groupStarts = [-300, -240, -180, -120, -60, 20, 80, 140, 200, 260];
    for (const start of groupStarts) {
      for (let i = 0; i < 5; i++) {
        xs.push(start + i * 10);
      }
    }
    return xs;
  }
  return [];
}

function getSectionYOffsets(sections: number): number[] {
  return sections === 2 ? [-100, 100] : [0];
}

function makeTermPinId(
  sectionIdx: number,
  sections: number,
  row: string,
  colNum: number
): string {
  return sections > 1 ? `${sectionIdx + 1}_${row}${colNum}` : `${row}${colNum}`;
}

function makeRailPinId(
  sectionIdx: number,
  sections: number,
  rail: 'tp_p' | 'tp_n' | 'bp_p' | 'bp_n',
  idx: number
): string {
  return sections > 1 ? `${sectionIdx + 1}_${rail}${idx}` : `${rail}${idx}`;
}

const pinCache = new Map<string, DevicePin[]>();
const shortsCache = new Map<string, [string, string][]>();

export function generateBreadboardPins(
  size: BreadboardSize,
  hasPowerSupply: boolean
): DevicePin[] {
  const key = `${size}:${hasPowerSupply ? '1' : '0'}`;
  const cached = pinCache.get(key);
  if (cached) return cached;

  const spec = BREADBOARD_SIZES[size];
  const colXs = getColumnXs(spec.cols);
  const railXs = getRailXs(size);
  const yOffsets = getSectionYOffsets(spec.sections);
  const pins: DevicePin[] = [];

  for (let s = 0; s < spec.sections; s++) {
    const yOff = yOffsets[s];
    const secPrefix = spec.sections > 1 ? `Board ${s + 1} · ` : '';

    if (spec.hasRails) {
      railXs.forEach((x, idx) => {
        const holeNum = idx + 1;
        pins.push({
          id: makeRailPinId(s, spec.sections, 'tp_p', holeNum),
          name: `${secPrefix}Top (+) Rail #${holeNum}`,
          x,
          y: yOff + TOP_RAIL_POS_Y,
        });
        pins.push({
          id: makeRailPinId(s, spec.sections, 'tp_n', holeNum),
          name: `${secPrefix}Top (-) Rail #${holeNum}`,
          x,
          y: yOff + TOP_RAIL_NEG_Y,
        });
      });
    }

    for (let c = 0; c < spec.cols; c++) {
      const colNum = c + 1;
      const x = colXs[c];

      for (let r = 0; r < TOP_ROWS.length; r++) {
        const row = TOP_ROWS[r];
        pins.push({
          id: makeTermPinId(s, spec.sections, row, colNum),
          name: `${secPrefix}${row.toUpperCase()}${colNum} (Strip ${colNum} A–E)`,
          x,
          y: yOff + TOP_ROW_YS[r],
        });
      }

      for (let r = 0; r < BOT_ROWS.length; r++) {
        const row = BOT_ROWS[r];
        pins.push({
          id: makeTermPinId(s, spec.sections, row, colNum),
          name: `${secPrefix}${row.toUpperCase()}${colNum} (Strip ${colNum} F–J)`,
          x,
          y: yOff + BOT_ROW_YS[r],
        });
      }
    }

    if (spec.hasRails) {
      railXs.forEach((x, idx) => {
        const holeNum = idx + 1;
        pins.push({
          id: makeRailPinId(s, spec.sections, 'bp_p', holeNum),
          name: `${secPrefix}Bottom (+) Rail #${holeNum}`,
          x,
          y: yOff + BOT_RAIL_POS_Y,
        });
        pins.push({
          id: makeRailPinId(s, spec.sections, 'bp_n', holeNum),
          name: `${secPrefix}Bottom (-) Rail #${holeNum}`,
          x,
          y: yOff + BOT_RAIL_NEG_Y,
        });
      });
    }
  }

  // Mini (170) has no side rails, so integrated power supply adds a 2x5 power header bus on the module
  if (hasPowerSupply && !spec.hasRails) {
    const headerYs = [-20, -10, 0, 10, 20];
    const bodyLeft = -spec.bodyWidth / 2;
    const posX = bodyLeft - 20;
    const negX = bodyLeft - 10;
    headerYs.forEach((y, idx) => {
      const n = idx + 1;
      pins.push({
        id: `pwr_p${n}`,
        name: `Power (+) Rail #${n}`,
        x: posX,
        y,
      });
      pins.push({
        id: `pwr_n${n}`,
        name: `Power (-) GND #${n}`,
        x: negX,
        y,
      });
    });
  }

  pinCache.set(key, pins);
  return pins;
}

export function getBreadboardInternalShorts(
  size: BreadboardSize,
  hasPowerSupply: boolean
): [string, string][] {
  const key = `${size}:${hasPowerSupply ? '1' : '0'}`;
  const cached = shortsCache.get(key);
  if (cached) return cached;

  const spec = BREADBOARD_SIZES[size];
  const railXs = getRailXs(size);
  const shorts: [string, string][] = [];

  for (let s = 0; s < spec.sections; s++) {
    for (let c = 1; c <= spec.cols; c++) {
      const topAnchor = makeTermPinId(s, spec.sections, 'a', c);
      for (let r = 1; r < TOP_ROWS.length; r++) {
        shorts.push([topAnchor, makeTermPinId(s, spec.sections, TOP_ROWS[r], c)]);
      }

      const botAnchor = makeTermPinId(s, spec.sections, 'f', c);
      for (let r = 1; r < BOT_ROWS.length; r++) {
        shorts.push([botAnchor, makeTermPinId(s, spec.sections, BOT_ROWS[r], c)]);
      }
    }

    if (spec.hasRails && railXs.length > 1) {
      const tpPAnchor = makeRailPinId(s, spec.sections, 'tp_p', 1);
      const tpNAnchor = makeRailPinId(s, spec.sections, 'tp_n', 1);
      const bpPAnchor = makeRailPinId(s, spec.sections, 'bp_p', 1);
      const bpNAnchor = makeRailPinId(s, spec.sections, 'bp_n', 1);
      for (let i = 2; i <= railXs.length; i++) {
        shorts.push([tpPAnchor, makeRailPinId(s, spec.sections, 'tp_p', i)]);
        shorts.push([tpNAnchor, makeRailPinId(s, spec.sections, 'tp_n', i)]);
        shorts.push([bpPAnchor, makeRailPinId(s, spec.sections, 'bp_p', i)]);
        shorts.push([bpNAnchor, makeRailPinId(s, spec.sections, 'bp_n', i)]);
      }
    }
  }

  if (hasPowerSupply) {
    if (!spec.hasRails) {
      for (let i = 2; i <= 5; i++) {
        shorts.push(['pwr_p1', `pwr_p${i}`]);
        shorts.push(['pwr_n1', `pwr_n${i}`]);
      }
    } else {
      // MB102 module shares common GND across top & bottom (-) rails
      const primaryNeg = makeRailPinId(0, spec.sections, 'tp_n', 1);
      shorts.push([primaryNeg, makeRailPinId(0, spec.sections, 'bp_n', 1)]);
      if (spec.sections > 1) {
        for (let s = 1; s < spec.sections; s++) {
          shorts.push([primaryNeg, makeRailPinId(s, spec.sections, 'tp_n', 1)]);
          shorts.push([primaryNeg, makeRailPinId(s, spec.sections, 'bp_n', 1)]);
          // Upper and lower sections share top (+) and bottom (+) power buses
          shorts.push([
            makeRailPinId(0, spec.sections, 'tp_p', 1),
            makeRailPinId(s, spec.sections, 'tp_p', 1),
          ]);
          shorts.push([
            makeRailPinId(0, spec.sections, 'bp_p', 1),
            makeRailPinId(s, spec.sections, 'bp_p', 1),
          ]);
        }
      }
    }
  }

  shortsCache.set(key, shorts);
  return shorts;
}

export function getBreadboardSupplyAnchors(size: BreadboardSize): {
  gndPinId: string;
  topPosPinId: string;
  botPosPinId: string | null;
} {
  const spec = BREADBOARD_SIZES[size];
  if (!spec.hasRails) {
    return {
      gndPinId: 'pwr_n1',
      topPosPinId: 'pwr_p1',
      botPosPinId: null,
    };
  }
  return {
    gndPinId: makeRailPinId(0, spec.sections, 'tp_n', 1),
    topPosPinId: makeRailPinId(0, spec.sections, 'tp_p', 1),
    botPosPinId: makeRailPinId(0, spec.sections, 'bp_p', 1),
  };
}

export function readBreadboardSupplySettings(part: Pick<PlacedPart, 'properties'>) {
  const size = parseBreadboardSize(part.properties.size);
  const spec = BREADBOARD_SIZES[size];
  const powerOn = Boolean(part.properties.powerOn ?? true);
  const parseRailV = (raw: unknown): number => {
    const s = String(raw ?? '5');
    if (s === '3.3') return 3.3;
    if (s === '0' || s.toLowerCase() === 'off') return 0;
    const n = Number(s);
    return Number.isFinite(n) && n >= 0 ? Math.min(12, n) : 5;
  };
  const topV = parseRailV(part.properties.topRailVoltage);
  const botV = spec.hasRails ? parseRailV(part.properties.bottomRailVoltage) : 0;
  const rawLimit = Number(part.properties.currentLimit ?? 0.7);
  const currentLimit = Math.max(
    0.05,
    Math.min(2, Number.isFinite(rawLimit) ? rawLimit : 0.7)
  );
  return { size, hasBottomRail: spec.hasRails, powerOn, topV, botV, currentLimit };
}

export function getBreadboardGeometry(
  size: BreadboardSize,
  hasPowerSupply: boolean
) {
  const spec = BREADBOARD_SIZES[size];
  const halfW = spec.bodyWidth / 2;
  const halfH = spec.bodyHeight / 2;
  const minX = hasPowerSupply ? -halfW - SUPPLY_MODULE_WIDTH : -halfW;
  return {
    spec,
    colXs: getColumnXs(spec.cols),
    railXs: getRailXs(size),
    yOffsets: getSectionYOffsets(spec.sections),
    bodyMinX: -halfW,
    bodyMaxX: halfW,
    bodyMinY: -halfH,
    bodyMaxY: halfH,
    bounds: {
      minX: minX - 4,
      minY: -halfH - 4,
      maxX: halfW + 4,
      maxY: halfH + 4,
    },
    topRowYs: TOP_ROW_YS,
    botRowYs: BOT_ROW_YS,
    topRailPosY: TOP_RAIL_POS_Y,
    topRailNegY: TOP_RAIL_NEG_Y,
    botRailPosY: BOT_RAIL_POS_Y,
    botRailNegY: BOT_RAIL_NEG_Y,
  };
}
