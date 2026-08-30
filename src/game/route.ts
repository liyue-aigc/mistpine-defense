export interface RoutePoint {
  x: number;
  y: number;
}

interface RouteSegment {
  start: RoutePoint;
  end: RoutePoint;
  length: number;
  beginsAt: number;
}

export class PolyRoute {
  readonly points: readonly RoutePoint[];
  readonly length: number;
  private readonly segments: RouteSegment[];

  constructor(points: readonly RoutePoint[]) {
    if (points.length < 2) throw new Error("A route needs at least two points");
    this.points = points.map((point) => ({ ...point }));
    let beginsAt = 0;
    this.segments = [];

    for (let index = 0; index < this.points.length - 1; index += 1) {
      const start = this.points[index];
      const end = this.points[index + 1];
      const length = Math.hypot(end.x - start.x, end.y - start.y);
      if (length <= 0) continue;
      this.segments.push({ start, end, length, beginsAt });
      beginsAt += length;
    }

    if (this.segments.length === 0) throw new Error("A route needs non-overlapping points");
    this.length = beginsAt;
  }

  pointAt(distance: number): RoutePoint {
    const clamped = Math.max(0, Math.min(distance, this.length));
    let segment = this.segments[this.segments.length - 1];
    for (const candidate of this.segments) {
      if (clamped <= candidate.beginsAt + candidate.length) {
        segment = candidate;
        break;
      }
    }
    const progress = Math.max(0, Math.min(1, (clamped - segment.beginsAt) / segment.length));
    return {
      x: segment.start.x + (segment.end.x - segment.start.x) * progress,
      y: segment.start.y + (segment.end.y - segment.start.y) * progress,
    };
  }

  tangentAt(distance: number): RoutePoint {
    const before = this.pointAt(Math.max(0, distance - 2));
    const after = this.pointAt(Math.min(this.length, distance + 2));
    const magnitude = Math.hypot(after.x - before.x, after.y - before.y) || 1;
    return { x: (after.x - before.x) / magnitude, y: (after.y - before.y) / magnitude };
  }

  nearestPoint(point: RoutePoint, sampleStep = 12): RoutePoint & { distance: number; offset: number } {
    let bestDistance = 0;
    let bestPoint = this.pointAt(0);
    let bestOffset = Number.POSITIVE_INFINITY;
    for (let distance = 0; distance <= this.length; distance += sampleStep) {
      const candidate = this.pointAt(distance);
      const offset = Math.hypot(candidate.x - point.x, candidate.y - point.y);
      if (offset < bestOffset) {
        bestDistance = distance;
        bestPoint = candidate;
        bestOffset = offset;
      }
    }
    const endpoint = this.pointAt(this.length);
    const endpointOffset = Math.hypot(endpoint.x - point.x, endpoint.y - point.y);
    if (endpointOffset < bestOffset) return { ...endpoint, distance: this.length, offset: endpointOffset };
    return { ...bestPoint, distance: bestDistance, offset: bestOffset };
  }
}

export function mitigateDamage(amount: number, reduction: number): number {
  const safeReduction = Math.max(0, Math.min(.9, reduction));
  return Math.max(1, amount * (1 - safeReduction));
}
