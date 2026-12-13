import { describe, expect, it } from 'vitest';
import {
  formatEditableSi,
  formatValueWithUnit,
  parseValueWithUnit,
} from '../units';

describe('SI Unit Parsing & Formatting', () => {
  it('parses SI prefixes accurately (M = mega, m = milli, k, u, n, p, G)', () => {
    expect(parseValueWithUnit('1k')).toEqual({ ok: true, value: 1000 });
    expect(parseValueWithUnit('100u')).toEqual({ ok: true, value: 0.0001 });
    expect(parseValueWithUnit('100µ')).toEqual({ ok: true, value: 0.0001 });
    expect(parseValueWithUnit('4.7M')).toEqual({ ok: true, value: 4700000 });
    expect(parseValueWithUnit('10m')).toEqual({ ok: true, value: 0.01 });
    expect(parseValueWithUnit('470p')).toEqual({ ok: true, value: 4.7e-10 });
    expect(parseValueWithUnit('10n')).toEqual({ ok: true, value: 1e-8 });
    expect(parseValueWithUnit('2.2G')).toEqual({ ok: true, value: 2.2e9 });
  });

  it('accepts optional unit suffixes and whitespace', () => {
    expect(parseValueWithUnit(' 1k Ω ', { unit: 'Ω' })).toEqual({ ok: true, value: 1000 });
    expect(parseValueWithUnit('100 uF', { unit: 'F' })).toEqual({ ok: true, value: 0.0001 });
    expect(parseValueWithUnit('20 mA', { unit: 'A' })).toEqual({ ok: true, value: 0.02 });
    expect(parseValueWithUnit('5V', { unit: 'V' })).toEqual({ ok: true, value: 5 });
  });

  it('rejects invalid inputs with clear error messages', () => {
    const empty = parseValueWithUnit('   ');
    expect(empty.ok).toBe(false);

    const garbage = parseValueWithUnit('12xyz');
    expect(garbage.ok).toBe(false);
    if (!garbage.ok) expect(garbage.error).toContain('Invalid value');

    const doublePrefix = parseValueWithUnit('1kM');
    expect(doublePrefix.ok).toBe(false);
  });

  it('rejects out-of-range values with clear messages', () => {
    const tooHigh = parseValueWithUnit('35', { min: 0, max: 30, unit: 'V' });
    expect(tooHigh.ok).toBe(false);
    if (!tooHigh.ok) expect(tooHigh.error).toContain('at most');

    const tooLow = parseValueWithUnit('1m', { min: 0.1, max: 1e9, unit: 'Ω' });
    expect(tooLow.ok).toBe(false);
    if (!tooLow.ok) expect(tooLow.error).toContain('at least');
  });

  it('formats SI values cleanly for display and editing', () => {
    expect(formatValueWithUnit(1000, 'Ω')).toBe('1 kΩ');
    expect(formatValueWithUnit(4700000, 'Ω')).toBe('4.7 MΩ');
    expect(formatValueWithUnit(0.0001, 'F')).toBe('100 µF');
    expect(formatEditableSi(1000, 'Ω')).toBe('1k');
    expect(formatEditableSi(0.0001, 'F')).toBe('100u');
  });
});
