import * as THREE from 'three';

/**
 * Pooled particle emitter base using InstancedMesh.
 * Zero per-frame allocations: all Matrix4/Vector3/Color objects are
 * pre-allocated at construction and reused every tick.
 */

const _mat = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _dummy = new THREE.Object3D();

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;   // 0-1 (1 = just spawned, 0 = dead)
  maxLife: number;
  size: number;
  r: number;
  g: number;
  b: number;
}

export const POOL_IDENTITY_MATRIX = Object.freeze(new THREE.Matrix4());

export class ParticlePool {
  readonly mesh: THREE.InstancedMesh;
  protected readonly particles: Particle[];
  protected readonly maxCount: number;

  constructor(
    maxCount: number,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
  ) {
    this.maxCount = maxCount;
    this.particles = Array.from({ length: maxCount }, (): Particle => ({
      active: false,
      x: 0, y: 0, z: 0,
      vx: 0, vy: 0, vz: 0,
      life: 0, maxLife: 1,
      size: 1,
      r: 1, g: 1, b: 1,
    }));

    this.mesh = new THREE.InstancedMesh(geometry, material, maxCount);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; // particles can be anywhere

    // Hide all instances initially (scale to 0)
    for (let i = 0; i < maxCount; i++) {
      _dummy.scale.setScalar(0);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  spawn(x: number, y: number, z: number, vx: number, vy: number, vz: number, maxLife: number, size: number, r: number, g: number, b: number): void {
    // Find first inactive slot
    for (let i = 0; i < this.maxCount; i++) {
      const p = this.particles[i]!;
      if (!p.active) {
        p.active = true;
        p.x = x; p.y = y; p.z = z;
        p.vx = vx; p.vy = vy; p.vz = vz;
        p.life = 1; p.maxLife = maxLife;
        p.size = size;
        p.r = r; p.g = g; p.b = b;
        return;
      }
    }
    // Pool full — oldest active particle gets recycled (skip for now, just miss the spawn)
  }

  tick(dt: number): void {
    let dirty = false;

    for (let i = 0; i < this.maxCount; i++) {
      const p = this.particles[i]!;
      if (!p.active) continue;

      p.life -= dt / p.maxLife;

      if (p.life <= 0) {
        p.active = false;
        // Scale to 0 to hide
        _dummy.position.set(0, -9999, 0);
        _dummy.scale.setScalar(0);
        _dummy.updateMatrix();
        this.mesh.setMatrixAt(i, _dummy.matrix);
        dirty = true;
        continue;
      }

      this.tickParticle(p, dt);

      const s = p.size * p.life; // shrink as life decreases
      _pos.set(p.x, p.y, p.z);
      _quat.identity();
      _scale.setScalar(Math.max(0.001, s));
      _mat.compose(_pos, _quat, _scale);
      this.mesh.setMatrixAt(i, _mat);

      // Update color alpha via instance color if supported
      if (this.mesh.instanceColor) {
        this.mesh.instanceColor.setXYZ(i, p.r * p.life, p.g * p.life, p.b * p.life);
      }

      dirty = true;
    }

    if (dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
  }

  protected tickParticle(p: Particle, dt: number): void {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.vy -= 3 * dt; // gravity
  }

  get activeCount(): number {
    return this.particles.filter((p) => p.active).length;
  }
}

// Reusable geometries (module-level singletons — never recreated per frame)
export const SMOKE_GEO = new THREE.SphereGeometry(0.5, 4, 4);
export const SPARK_GEO = new THREE.SphereGeometry(0.08, 3, 3);
export const RAIN_GEO = new THREE.CylinderGeometry(0.01, 0.01, 0.3, 3);
export const SNOW_GEO = new THREE.SphereGeometry(0.04, 3, 3);
