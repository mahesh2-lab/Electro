import { describe, expect, it } from 'vitest';
import {
  computeDraggedWirePoints,
  findNearestPinTarget,
  getPinSnapRadius,
  getSegmentDragAxis,
  getWireEndpointGripPos,
  insertBendPointInNearestSegment,
  PinTarget,
  simplifyOrthogonalPoints,
  snapWireCursorPoint,
} from '../geometry';

const SAMPLE_TARGETS: PinTarget[] = [
  { partId: 'PS1', pinId: 'pos', name: 'Positive', pos: { x: 195, y: 200 } },
  { partId: 'PS1', pinId: 'neg', name: 'Negative', pos: { x: 205, y: 200 } },
  { partId: 'R1', pinId: '1', name: 'Terminal 1', pos: { x: 300, y: 200 } },
];

describe('wire & pin snapping helpers', () => {
  it('snaps to the nearest pin within radius and excludes the starting pin', () => {
    const nearPos = findNearestPinTarget(
      { x: 193, y: 204 },
      SAMPLE_TARGETS,
      14,
      { partId: 'R1', pinId: '1' }
    );
    expect(nearPos?.partId).toBe('PS1');
    expect(nearPos?.pinId).toBe('pos');

    // Excluding PS1:pos when right next to it picks PS1:neg if within radius
    const excludedPos = findNearestPinTarget(
      { x: 198, y: 200 },
      SAMPLE_TARGETS,
      14,
      { partId: 'PS1', pinId: 'pos' }
    );
    expect(excludedPos?.pinId).toBe('neg');

    // Outside snap radius returns null
    const tooFar = findNearestPinTarget(
      { x: 250, y: 200 },
      SAMPLE_TARGETS,
      14
    );
    expect(tooFar).toBeNull();
  });

  it('scales snap radius cleanly across zoom levels', () => {
    expect(getPinSnapRadius(1)).toBe(14);
    expect(getPinSnapRadius(2)).toBe(9);
    expect(getPinSnapRadius(0.5)).toBe(20);
  });

  it('aligns free wire points to anchor axes within tolerance and falls back to 5px fine grid', () => {
    // Near x=195 anchor within tolerance -> locks x to 195, snaps y to 5px grid
    expect(snapWireCursorPoint({ x: 198, y: 243 }, [{ x: 195, y: 200 }])).toEqual({
      x: 195,
      y: 245,
    });

    // Outside tolerance -> snaps both axes to 5px fine grid
    expect(snapWireCursorPoint({ x: 222, y: 243 }, [{ x: 195, y: 200 }])).toEqual({
      x: 220,
      y: 245,
    });
  });
});

describe('wire re-routing helpers', () => {
  it('slides an interior vertical orthogonal segment horizontally while keeping corners rectangular', () => {
    const p1 = { x: 190, y: 240 };
    const p2 = { x: 340, y: 300 };
    const basePoints = [
      { x: 265, y: 240 },
      { x: 265, y: 300 },
    ];
    const axis = getSegmentDragAxis('orthogonal', [p1, ...basePoints, p2], 1);
    expect(axis).toBe('x');

    const moved = computeDraggedWirePoints({
      style: 'orthogonal',
      p1,
      p2,
      basePoints,
      segIdx: 1,
      axis,
      cursor: { x: 230, y: 270 },
    });
    expect(moved).toEqual([
      { x: 230, y: 240 },
      { x: 230, y: 300 },
    ]);
  });

  it('creates an orthogonal U-detour when pulling a straight segment perpendicular to its axis', () => {
    const p1 = { x: 100, y: 200 };
    const p2 = { x: 300, y: 200 };
    const axis = getSegmentDragAxis('orthogonal', [p1, p2], 0);
    expect(axis).toBe('y');

    const pulled = computeDraggedWirePoints({
      style: 'orthogonal',
      p1,
      p2,
      basePoints: [],
      segIdx: 0,
      axis,
      cursor: { x: 200, y: 250 },
    });
    expect(pulled).toEqual([
      { x: 100, y: 250 },
      { x: 300, y: 250 },
    ]);
  });

  it('inserts bend points into the nearest segment and simplifies collinear orthogonal bends', () => {
    const start = { x: 0, y: 0 };
    const end = { x: 200, y: 0 };
    const pts = insertBendPointInNearestSegment(
      { x: 150, y: 40 },
      start,
      end,
      [{ x: 80, y: 0 }],
      'straight'
    );
    expect(pts).toEqual([
      { x: 80, y: 0 },
      { x: 150, y: 40 },
    ]);

    const simplified = simplifyOrthogonalPoints(
      [
        { x: 190, y: 240 },
        { x: 190, y: 300 },
      ],
      { x: 190, y: 240 },
      { x: 340, y: 300 }
    );
    expect(simplified).toEqual([{ x: 190, y: 300 }]);
  });

  it('offsets endpoint reconnect grips slightly along the wire away from pin center', () => {
    const grip = getWireEndpointGripPos({ x: 100, y: 100 }, { x: 200, y: 100 });
    expect(grip.x).toBeGreaterThan(105);
    expect(grip.y).toBe(100);
  });
});
