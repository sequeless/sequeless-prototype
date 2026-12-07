/**
 * Contract under test (lib/state-machine-graph/edge-geometry.ts): `edgeMidpoint(points)` returns
 * the point halfway along a polyline by length, which places the edge label and the glyphs of
 * `sq-state-machine-graph`. It returns null for no points and the point itself for one point.
 * When the total length is zero, it returns the first point.
 */
import { edgeMidpoint } from './edge-geometry';

describe('edgeMidpoint', () => {
  it('returns null for no points', () => {
    expect(edgeMidpoint([])).toBeNull();
  });

  it('returns the point for one point', () => {
    expect(edgeMidpoint([{ x: 5, y: 9 }])).toEqual({ x: 5, y: 9 });
  });

  it('returns the middle of a straight segment', () => {
    expect(edgeMidpoint([{ x: 70, y: 40 }, { x: 70, y: 100 }])).toEqual({ x: 70, y: 70 });
  });

  it('walks a bent polyline by length', () => {
    expect(edgeMidpoint([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }])).toEqual({ x: 10, y: 0 });
  });

  it('handles unequal segments', () => {
    expect(edgeMidpoint([{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 10 }])).toEqual({ x: 2, y: 4 });
  });

  it('returns the first point when all points are equal', () => {
    expect(edgeMidpoint([{ x: 3, y: 3 }, { x: 3, y: 3 }, { x: 3, y: 3 }])).toEqual({ x: 3, y: 3 });
  });
});
