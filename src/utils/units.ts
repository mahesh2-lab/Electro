const SI_PREFIXES: Record<string, number> = {
  p: 1e-12,
  n: 1e-9,
  u: 1e-6,
  'µ': 1e-6,
  'μ': 1e-6,
  m: 1e-3,
  k: 1e3,
  K: 1e3,
  M: 1e6,
  G: 1e9,
};

const KNOWN_UNITS = ['Ω', 'ohm', 'ohms', 'V', 'A', 'F', 'W', 'H', '%', 'RPM/V'];

export interface ParseUnitOptions {
  min?: number;
  max?: number;
  unit?: string;
  label?: string;
}

export type ParseUnitResult =
  | { ok: true; value: number }
  | { ok: false; error: string };

/**
 * Parses numeric strings with optional SI multiplier prefixes:
 * p (1e-12), n (1e-9), u/µ (1e-6), m (1e-3), k/K (1e3), M (1e6), G (1e9).
 * Note: 'M' is strictly mega (1e6) and 'm' is strictly milli (1e-3).
 */
export function parseValueWithUnit(
  rawInput: string,
  options: ParseUnitOptions = {}
): ParseUnitResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Value cannot be empty.' };
  }

  // Strip optional trailing base unit (e.g., "100uF" -> "100u", "1kΩ" -> "1k", "5V" -> "5")
  let cleaned = trimmed.replace(/\s+/g, '');
  if (options.unit && options.unit !== '%' && cleaned.endsWith(options.unit)) {
    cleaned = cleaned.slice(0, cleaned.length - options.unit.length);
  } else {
    for (const u of KNOWN_UNITS) {
      if (cleaned.length > u.length && cleaned.toLowerCase().endsWith(u.toLowerCase())) {
        // Avoid stripping 'm' or 'k' etc.; KNOWN_UNITS only has base units like Ω, V, A, F, W, H, %, ohm, ohms
        cleaned = cleaned.slice(0, cleaned.length - u.length);
        break;
      }
    }
  }

  if (!cleaned) {
    return { ok: false, error: 'Enter a numeric value.' };
  }

  // Match optional sign, mantissa, optional scientific exponent, and optional single SI prefix
  const match = cleaned.match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)([pnuµμmkKMG])?$/);
  if (!match) {
    return {
      ok: false,
      error: `Invalid value "${trimmed}". Use a number with optional SI prefix (p, n, u, m, k, M, G), e.g. 1k, 100u, 4.7M.`,
    };
  }

  const baseNum = Number(match[1]);
  const prefix = match[2];
  const multiplier = prefix ? SI_PREFIXES[prefix] : 1;

  if (!Number.isFinite(baseNum) || multiplier === undefined) {
    return { ok: false, error: 'Value must be a finite number.' };
  }

  // Normalize floating point artifacts like 4.7 * 1e6 or 100 * 1e-6
  const value = Number((baseNum * multiplier).toPrecision(12));
  if (!Number.isFinite(value)) {
    return { ok: false, error: 'Value is too large.' };
  }

  if (options.min !== undefined && value < options.min) {
    return {
      ok: false,
      error: `Must be at least ${formatValueWithUnit(options.min, options.unit ?? '')}.`,
    };
  }
  if (options.max !== undefined && value > options.max) {
    return {
      ok: false,
      error: `Must be at most ${formatValueWithUnit(options.max, options.unit ?? '')}.`,
    };
  }

  return { ok: true, value };
}

const SI_SCALES = [
  { threshold: 1e9, factor: 1e9, display: 'G', edit: 'G' },
  { threshold: 1e6, factor: 1e6, display: 'M', edit: 'M' },
  { threshold: 1e3, factor: 1e3, display: 'k', edit: 'k' },
  { threshold: 1, factor: 1, display: '', edit: '' },
  { threshold: 1e-3, factor: 1e-3, display: 'm', edit: 'm' },
  { threshold: 1e-6, factor: 1e-6, display: 'µ', edit: 'u' },
  { threshold: 1e-9, factor: 1e-9, display: 'n', edit: 'n' },
  { threshold: 0, factor: 1e-12, display: 'p', edit: 'p' },
] as const;

export function formatValueWithUnit(value: number, unit = ''): string {
  if (!Number.isFinite(value)) return String(value);
  if (unit === '%' || unit === 'RPM/V') {
    const rounded = Number(value.toPrecision(6));
    return unit === '%' ? `${rounded}%` : `${rounded} ${unit}`;
  }
  if (value === 0) return unit ? `0 ${unit}` : '0';

  const abs = Math.abs(value);
  const scale = SI_SCALES.find((s) => abs >= s.threshold) ?? SI_SCALES[SI_SCALES.length - 1];
  const scaled = Number((value / scale.factor).toPrecision(4));
  return unit ? `${scaled} ${scale.display}${unit}` : `${scaled}${scale.display}`;
}

/** Compact input-friendly string e.g. 1000 -> "1k", 0.0001 -> "100u" */
export function formatEditableSi(value: number, unit = ''): string {
  if (!Number.isFinite(value)) return String(value);
  if (unit === '%' || unit === 'RPM/V' || value === 0) {
    return String(Number(value.toPrecision(6)));
  }
  const abs = Math.abs(value);
  const scale = SI_SCALES.find((s) => abs >= s.threshold) ?? SI_SCALES[SI_SCALES.length - 1];
  return `${Number((value / scale.factor).toPrecision(6))}${scale.edit}`;
}
