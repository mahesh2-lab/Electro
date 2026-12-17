import { describe, expect, it } from 'vitest';
import type { McuExecutionSliceResult } from '../../microcontrollers/core/types';
import { cyclesForDuration, executeCycleBudget } from '../SimulationScheduler';

function slice(cyclesExecuted: number): McuExecutionSliceResult {
  return {
    cyclesExecuted,
    totalCycles: cyclesExecuted,
    simTimeMs: 0,
    pinStates: {},
    serialTxBytes: [],
    txActive: false,
    rxActive: false,
    baudRate: 9600,
    builtInLedHigh: false,
    builtInLedDuty: 0,
    pc: 0,
  };
}

describe('SimulationScheduler timing helpers', () => {
  it('preserves fractional cycles over repeated clock-domain durations', () => {
    let remainder = 0;
    const counts: number[] = [];

    for (let i = 0; i < 10; i += 1) {
      const budget = cyclesForDuration(1 / 3, 10, remainder);
      counts.push(budget.cycles);
      remainder = budget.remainder;
    }

    expect(counts.reduce((sum, count) => sum + count, 0)).toBe(33);
    expect(remainder).toBeCloseTo(1 / 3, 10);
  });

  it('retries partial runtime slices until the requested cycle budget is complete', async () => {
    const requests: number[] = [];
    const applied: number[] = [];
    const progress = [3, 2, 5];

    await executeCycleBudget(
      10,
      async (requested) => {
        requests.push(requested);
        return slice(progress.shift() ?? 0);
      },
      (result) => applied.push(result.cyclesExecuted)
    );

    expect(requests).toEqual([10, 7, 5]);
    expect(applied).toEqual([3, 2, 5]);
  });

  it('stops retrying when a runtime reports no cycle progress', async () => {
    await expect(
      executeCycleBudget(4, async () => slice(0), () => undefined)
    ).rejects.toThrow(/made no progress/i);
  });
});
