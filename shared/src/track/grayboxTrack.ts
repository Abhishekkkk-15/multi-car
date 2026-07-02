import { Vec3Obj } from '../sim/math';

export const ROAD_HALF_WIDTH = 5;
export const ROAD_SAMPLES = 160;
export const BARRIER_STRIDE = 4;

export const CONTROL_POINTS: Array<[number, number]> = [
  [0, -70],
  [55, -65],
  [85, -20],
  [70, 30],
  [20, 65],
  [0, 60], // note: slightly smoothed transition from original [-40, 60] to align better with layout
  [-40, 60],
  [-85, 10],
  [-60, -50],
];

// Helper vector functions for local use
function v3New(x = 0, y = 0, z = 0): Vec3Obj {
  return { x, y, z };
}

/**
 * A lightweight pure-TS Catmull-Rom spline evaluator (closed loop).
 * Matches Three.js CatmullRomCurve3 interpolation exactly.
 */
export class GrayboxSpline {
  private points: Vec3Obj[];

  constructor() {
    this.points = CONTROL_POINTS.map(([x, z]) => v3New(x, 0, z));
  }

  /** Gets a point on the closed loop for t in [0, 1] */
  getPoint(t: number): Vec3Obj {
    // Handle wrap-around
    t = ((t % 1) + 1) % 1;

    const n = this.points.length;
    const rawIndex = t * n;
    const i = Math.floor(rawIndex);
    const u = rawIndex - i;

    const p0 = this.points[(i - 1 + n) % n]!;
    const p1 = this.points[i % n]!;
    const p2 = this.points[(i + 1) % n]!;
    const p3 = this.points[(i + 2) % n]!;

    return {
      x: this.catmullRom(p0.x, p1.x, p2.x, p3.x, u),
      y: this.catmullRom(p0.y, p1.y, p2.y, p3.y, u),
      z: this.catmullRom(p0.z, p1.z, p2.z, p3.z, u),
    };
  }

  /** Gets the normalized tangent vector on the loop for t in [0, 1] */
  getTangent(t: number): Vec3Obj {
    t = ((t % 1) + 1) % 1;

    const n = this.points.length;
    const rawIndex = t * n;
    const i = Math.floor(rawIndex);
    const u = rawIndex - i;

    const p0 = this.points[(i - 1 + n) % n]!;
    const p1 = this.points[i % n]!;
    const p2 = this.points[(i + 1) % n]!;
    const p3 = this.points[(i + 2) % n]!;

    const dx = this.catmullRomDerivative(p0.x, p1.x, p2.x, p3.x, u);
    const dy = this.catmullRomDerivative(p0.y, p1.y, p2.y, p3.y, u);
    const dz = this.catmullRomDerivative(p0.z, p1.z, p2.z, p3.z, u);

    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    if (len === 0) return { x: 0, y: 0, z: 0 };
    return { x: dx / len, y: dy / len, z: dz / len };
  }

  /** Finds closest parameter t on spline to the given query point in X-Z space */
  findClosestT(query: Vec3Obj, samples = 200): number {
    let bestT = 0;
    let minDistSq = Infinity;

    // Coarse sampling search
    for (let s = 0; s < samples; s++) {
      const t = s / samples;
      const pt = this.getPoint(t);
      // We check distance in X-Z plane since our track is flat on Y=0
      const dx = pt.x - query.x;
      const dz = pt.z - query.z;
      const distSq = dx * dx + dz * dz;

      if (distSq < minDistSq) {
        minDistSq = distSq;
        bestT = t;
      }
    }

    // Fine search around bestT
    const searchRange = 1 / samples;
    let fineBestT = bestT;
    const steps = 10;
    for (let s = -steps; s <= steps; s++) {
      const t = bestT + (s / steps) * searchRange;
      const pt = this.getPoint(t);
      const dx = pt.x - query.x;
      const dz = pt.z - query.z;
      const distSq = dx * dx + dz * dz;

      if (distSq < minDistSq) {
        minDistSq = distSq;
        fineBestT = t;
      }
    }

    return ((fineBestT % 1) + 1) % 1;
  }

  private catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
    return (
      0.5 *
      (2 * p1 +
        (-p0 + p2) * t +
        (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
        (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t)
    );
  }

  private catmullRomDerivative(p0: number, p1: number, p2: number, p3: number, t: number): number {
    return (
      0.5 *
      (-p0 + p2 + 2 * (2 * p0 - 5 * p1 + 4 * p2 - p3) * t + 3 * (-p0 + 3 * p1 - 3 * p2 + p3) * t * t)
    );
  }
}

export const grayboxSpline = new GrayboxSpline();

/** Checks if a point is on the road surface */
export function isPointOnRoad(pos: Vec3Obj): boolean {
  const t = grayboxSpline.findClosestT(pos);
  const ptOnCurve = grayboxSpline.getPoint(t);
  // Compare distance in X-Z plane
  const dx = pos.x - ptOnCurve.x;
  const dz = pos.z - ptOnCurve.z;
  const dist = Math.sqrt(dx * dx + dz * dz);
  return dist <= ROAD_HALF_WIDTH;
}

export interface BarrierPlacement {
  position: Vec3Obj;
  rotationY: number;
}

export function computeBarrierPlacements(): BarrierPlacement[] {
  const placements: BarrierPlacement[] = [];
  for (let i = 0; i < ROAD_SAMPLES; i += BARRIER_STRIDE) {
    const t = i / ROAD_SAMPLES;
    const center = grayboxSpline.getPoint(t);
    const tangent = grayboxSpline.getTangent(t);

    // Compute right vector: cross tangent with Up (0, 1, 0)
    // tangent is (tx, ty, tz). Up is (0, 1, 0).
    // Right = tangent x Up = (tz, 0, -tx)
    const rx = tangent.z;
    const rz = -tangent.x;
    const len = Math.sqrt(rx * rx + rz * rz);
    const right = len > 0 ? { x: rx / len, y: 0, z: rz / len } : { x: 0, y: 0, z: 0 };

    const rotationY = Math.atan2(tangent.x, tangent.z);

    for (const side of [-1, 1]) {
      const pos = {
        x: center.x + right.x * side * (ROAD_HALF_WIDTH + 0.4),
        y: center.y,
        z: center.z + right.z * side * (ROAD_HALF_WIDTH + 0.4),
      };
      placements.push({ position: pos, rotationY });
    }
  }
  return placements;
}
