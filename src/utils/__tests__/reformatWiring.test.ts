import { describe, expect, it } from 'vitest';
import {
  reformatWiring,
  scoreWiring,
  verifyWiring,
  type Pin,
  type Rect,
  type Wire,
} from '../reformatWiring';

describe('reformatWiring', () => {
  it('routes orthogonal wires around obstacles and colors plus/minus/other nets', () => {
    const pins: Pin[] = [
      { id: 'ps:pos', x: 0, y: 0, dir: 'right' },
      { id: 'ps:neg', x: 0, y: 64, dir: 'right' },
      { id: 'r1:1', x: 160, y: 0, dir: 'left' },
      { id: 'r1:2', x: 240, y: 0, dir: 'right' },
      { id: 'led:a', x: 368, y: 0, dir: 'left' },
      { id: 'led:k', x: 368, y: 64, dir: 'left' },
    ];
    const obstacles: Rect[] = [
      { x: 160, y: -16, w: 80, h: 32 },
    ];
    const wires: Wire[] = [
      { id: 'w1', from: 'ps:pos', to: 'r1:1' },
      { id: 'w2', from: 'r1:2', to: 'led:a' },
      { id: 'w3', from: 'led:k', to: 'ps:neg' },
    ];

    const routed = reformatWiring(pins, wires, obstacles, 'ps:pos', 'ps:neg', [['r1:1', 'r1:2']]);
    expect(routed).toHaveLength(3);
    expect(routed[0].color).toBe('#e53030'); // plus
    expect(routed[1].color).toBe('#e53030'); // passThrough resistor keeps plus color
    expect(routed[2].color).toBe('#3d3d3d'); // minus
    expect(() => verifyWiring(pins, wires, routed)).not.toThrow();
  });

  it('throws on duplicate pin ids or unknown wire endpoints', () => {
    const dup: Pin[] = [
      { id: 'a', x: 0, y: 0, dir: 'right' },
      { id: 'a', x: 64, y: 0, dir: 'left' },
    ];
    expect(() => reformatWiring(dup, [], [], '', '')).toThrow('Duplicate pin id');
    expect(() =>
      reformatWiring([{ id: 'a', x: 0, y: 0, dir: 'right' }], [{ id: 'w', from: 'a', to: 'missing' }], [], '', '')
    ).toThrow('unknown pin');
  });

  it('keeps unobstructed collinear and T-joint wires clean with minimal bends', () => {
    const pins: Pin[] = [
      { id: 'a', x: 0, y: 0, dir: 'right' },
      { id: 'b', x: 100, y: 0, dir: 'left' },
      { id: 'c', x: 50, y: 80, dir: 'up' },
      { id: 'j', x: 50, y: 0, dir: 'right' },
    ];
    const wires: Wire[] = [
      { id: 'w1', from: 'a', to: 'j' },
      { id: 'w2', from: 'j', to: 'b' },
      { id: 'w3', from: 'c', to: 'j' },
    ];

    const routed = reformatWiring(pins, wires, [], '', '', [], {
      junctionPinIds: new Set(['j']),
    });
    expect(routed[0].points).toEqual([{ x: 0, y: 0 }, { x: 50, y: 0 }]);
    expect(routed[1].points).toEqual([{ x: 50, y: 0 }, { x: 100, y: 0 }]);
    expect(routed[2].points).toEqual([{ x: 50, y: 80 }, { x: 50, y: 0 }]);
    expect(scoreWiring(routed)).toMatchObject({ bends: 0, crossings: 0 });
    expect(() => verifyWiring(pins, wires, routed)).not.toThrow();
  });

  it('routes crossing wires cleanly without overlap or corners resting on another wire', () => {
    const pins: Pin[] = [
      { id: 'left', x: 0, y: 50, dir: 'right' },
      { id: 'right', x: 100, y: 50, dir: 'left' },
      { id: 'top', x: 50, y: 0, dir: 'down' },
      { id: 'bottom', x: 50, y: 100, dir: 'up' },
    ];
    const wires: Wire[] = [
      { id: 'h', from: 'left', to: 'right' },
      { id: 'v', from: 'top', to: 'bottom' },
    ];

    const routed = reformatWiring(pins, wires, [], '', '');
    expect(routed).toHaveLength(2);
    expect(scoreWiring(routed).crossings).toBe(1);
    expect(() => verifyWiring(pins, wires, routed)).not.toThrow();
  });

  it('handles multi-wire crowded circuit with obstacles using retry scoring loop', () => {
    const pins: Pin[] = [
      { id: 'ps:pos', x: 0, y: 0, dir: 'right' },
      { id: 'ps:neg', x: 0, y: 120, dir: 'right' },
      { id: 'j1', x: 100, y: 0, dir: 'right' },
      { id: 'j2', x: 100, y: 120, dir: 'right' },
      { id: 'r1:1', x: 160, y: 0, dir: 'left' },
      { id: 'r1:2', x: 220, y: 0, dir: 'right' },
      { id: 'r2:1', x: 160, y: 60, dir: 'left' },
      { id: 'r2:2', x: 220, y: 60, dir: 'right' },
      { id: 'l1:a', x: 280, y: 0, dir: 'left' },
      { id: 'l1:k', x: 280, y: 120, dir: 'left' },
      { id: 'l2:a', x: 340, y: 60, dir: 'left' },
      { id: 'l2:k', x: 340, y: 120, dir: 'left' },
    ];
    const obstacles: Rect[] = [
      { x: 160, y: -15, w: 60, h: 30 },
      { x: 160, y: 45, w: 60, h: 30 },
    ];
    const wires: Wire[] = [
      { id: 'w1', from: 'ps:pos', to: 'j1' },
      { id: 'w2', from: 'j1', to: 'r1:1' },
      { id: 'w3', from: 'j1', to: 'r2:1' },
      { id: 'w4', from: 'r1:2', to: 'l1:a' },
      { id: 'w5', from: 'r2:2', to: 'l2:a' },
      { id: 'w6', from: 'l1:k', to: 'j2' },
      { id: 'w7', from: 'l2:k', to: 'j2' },
      { id: 'w8', from: 'j2', to: 'ps:neg' },
    ];

    const routed = reformatWiring(
      pins,
      wires,
      obstacles,
      'ps:pos',
      'ps:neg',
      [['r1:1', 'r1:2'], ['r2:1', 'r2:2']],
      { junctionPinIds: new Set(['j1', 'j2']) }
    );
    expect(routed).toHaveLength(8);
    expect(() => verifyWiring(pins, wires, routed)).not.toThrow();
    const score = scoreWiring(routed);
    expect(score.totalLength).toBeGreaterThan(0);
    expect(routed.find(w => w.id === 'w1')?.color).toBe('#e53030');
    expect(routed.find(w => w.id === 'w8')?.color).toBe('#3d3d3d');
  });

  it('handles off-grid pin coordinates safely without alignment overlaps', () => {
    const pins: Pin[] = [
      { id: 'a', x: 5, y: 15, dir: 'right' },
      { id: 'b', x: 115, y: 15, dir: 'left' },
      { id: 'c', x: 5, y: 45, dir: 'right' },
      { id: 'd', x: 115, y: 45, dir: 'left' },
      { id: 'e', x: 60, y: 0, dir: 'down' },
      { id: 'f', x: 60, y: 75, dir: 'up' },
    ];
    const wires: Wire[] = [
      { id: 'w1', from: 'a', to: 'b' },
      { id: 'w2', from: 'c', to: 'd' },
      { id: 'w3', from: 'e', to: 'f' },
    ];

    const routed = reformatWiring(pins, wires, [], '', '');
    expect(routed).toHaveLength(3);
    expect(() => verifyWiring(pins, wires, routed)).not.toThrow();
  });
});
