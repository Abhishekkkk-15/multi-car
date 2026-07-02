export interface Vec3Obj {
  x: number;
  y: number;
  z: number;
}

export interface QuatObj {
  x: number;
  y: number;
  z: number;
  w: number;
}

export function v3New(x = 0, y = 0, z = 0): Vec3Obj {
  return { x, y, z };
}

export function v3Clone(v: Vec3Obj): Vec3Obj {
  return { x: v.x, y: v.y, z: v.z };
}

export function v3Zero(): Vec3Obj {
  return { x: 0, y: 0, z: 0 };
}

export function v3Add(a: Vec3Obj, b: Vec3Obj): Vec3Obj {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

export function v3Sub(a: Vec3Obj, b: Vec3Obj): Vec3Obj {
  return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
}

export function v3Scale(v: Vec3Obj, s: number): Vec3Obj {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

export function v3Dot(a: Vec3Obj, b: Vec3Obj): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

export function v3Cross(a: Vec3Obj, b: Vec3Obj): Vec3Obj {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export function v3LengthSq(v: Vec3Obj): number {
  return v.x * v.x + v.y * v.y + v.z * v.z;
}

export function v3Length(v: Vec3Obj): number {
  return Math.sqrt(v3LengthSq(v));
}

export function v3Normalize(v: Vec3Obj): Vec3Obj {
  const len = v3Length(v);
  if (len === 0) return { x: 0, y: 0, z: 0 };
  return { x: v.x / len, y: v.y / len, z: v.z / len };
}

export function v3Distance(a: Vec3Obj, b: Vec3Obj): number {
  return v3Length(v3Sub(a, b));
}

export function v3DistanceSq(a: Vec3Obj, b: Vec3Obj): number {
  return v3LengthSq(v3Sub(a, b));
}

export function v3ApplyQuat(v: Vec3Obj, q: QuatObj): Vec3Obj {
  // Faster standard implementation:
  // v' = v + 2 * q_xyz x (q_xyz x v + q_w * v)
  const qx = q.x, qy = q.y, qz = q.z, qw = q.w;
  const tx = 2 * (qy * v.z - qz * v.y);
  const ty = 2 * (qz * v.x - qx * v.z);
  const tz = 2 * (qx * v.y - qy * v.x);

  return {
    x: v.x + qw * tx + (qy * tz - qz * ty),
    y: v.y + qw * ty + (qz * tx - qx * tz),
    z: v.z + qw * tz + (qx * ty - qy * tx),
  };
}

export function quatMultiply(a: QuatObj, b: QuatObj): QuatObj {
  return {
    x: a.x * b.w + a.w * b.x + a.y * b.z - a.z * b.y,
    y: a.y * b.w + a.w * b.y + a.z * b.x - a.x * b.z,
    z: a.z * b.w + a.w * b.z + a.x * b.y - a.y * b.x,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

export function quatNormalize(q: QuatObj): QuatObj {
  const len = Math.sqrt(q.x * q.x + q.y * q.y + q.z * q.z + q.w * q.w);
  if (len === 0) return { x: 0, y: 0, z: 0, w: 1 };
  return { x: q.x / len, y: q.y / len, z: q.z / len, w: q.w / len };
}

export function quatFromAxisAngle(axis: Vec3Obj, angleRad: number): QuatObj {
  const halfAngle = angleRad / 2;
  const s = Math.sin(halfAngle);
  const normAxis = v3Normalize(axis);
  return {
    x: normAxis.x * s,
    y: normAxis.y * s,
    z: normAxis.z * s,
    w: Math.cos(halfAngle),
  };
}
