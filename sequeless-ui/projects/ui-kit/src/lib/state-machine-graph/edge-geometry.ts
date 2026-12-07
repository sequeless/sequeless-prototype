import type { GraphPoint } from '@sequeless/core-api';

/**
 * The point halfway along a polyline by length; null for an empty list; the point itself for a single point.
 */
export function edgeMidpoint(points: readonly GraphPoint[]): GraphPoint | null {
  if (points.length === 0) {
    return null;
  }
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    total += segmentLength(points[i - 1], points[i]);
  }
  if (total === 0) {
    return { x: points[0].x, y: points[0].y };
  }
  let remaining = total / 2;
  for (let i = 1; i < points.length; i++) {
    const from = points[i - 1];
    const to = points[i];
    const length = segmentLength(from, to);
    if (remaining <= length) {
      const t = remaining / length;
      return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
    }
    remaining -= length;
  }
  const last = points[points.length - 1];
  return { x: last.x, y: last.y };
}

function segmentLength(from: GraphPoint, to: GraphPoint): number {
  return Math.hypot(to.x - from.x, to.y - from.y);
}
