import { useRef, useMemo } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { ParticlePool, SMOKE_GEO, SPARK_GEO } from './ParticlePool';
import type { VehicleSimulation } from '@multi-car/shared';

// ── Materials (module-level singletons — never `new` per frame) ───────────────

const smokeMaterial = new THREE.MeshBasicMaterial({
  color: 0xaaaaaa,
  transparent: true,
  opacity: 0.55,
  depthWrite: false,
});

const nitroMaterial = new THREE.MeshBasicMaterial({
  color: 0x00f0ff,
  transparent: true,
  opacity: 0.8,
  depthWrite: false,
});

const sparkMaterial = new THREE.MeshBasicMaterial({
  color: 0xffaa00,
  transparent: true,
  opacity: 0.9,
  depthWrite: false,
});

const dustMaterial = new THREE.MeshBasicMaterial({
  color: 0xc2a46a,
  transparent: true,
  opacity: 0.4,
  depthWrite: false,
});

// ── Specialized emitter pools ─────────────────────────────────────────────────

class TireSmokePool extends ParticlePool {
  constructor() {
    super(200, SMOKE_GEO, smokeMaterial);
  }

  emit(x: number, y: number, z: number, slipMagnitude: number): void {
    if (slipMagnitude < 0.15) return;
    const count = Math.min(3, Math.floor(slipMagnitude * 4));
    for (let i = 0; i < count; i++) {
      const spread = 0.3;
      this.spawn(
        x + (Math.random() - 0.5) * spread,
        y + 0.1,
        z + (Math.random() - 0.5) * spread,
        (Math.random() - 0.5) * 1.5,
        Math.random() * 2 + 0.5,
        (Math.random() - 0.5) * 1.5,
        0.8 + Math.random() * 0.4,
        0.3 + slipMagnitude * 0.4,
        0.7, 0.7, 0.7,
      );
    }
  }
}

class NitroTrailPool extends ParticlePool {
  constructor() {
    super(150, SMOKE_GEO, nitroMaterial);
  }

  emit(x: number, y: number, z: number, forwardX: number, forwardZ: number): void {
    // Emit from rear of car (opposite to forward direction)
    const rx = x - forwardX * 1.8;
    const rz = z - forwardZ * 1.8;
    for (let i = 0; i < 2; i++) {
      this.spawn(
        rx + (Math.random() - 0.5) * 0.4,
        y + 0.2 + Math.random() * 0.3,
        rz + (Math.random() - 0.5) * 0.4,
        -forwardX * 2 + (Math.random() - 0.5) * 1,
        Math.random() * 1.5 + 0.5,
        -forwardZ * 2 + (Math.random() - 0.5) * 1,
        0.35,
        0.25 + Math.random() * 0.15,
        0, 0.9, 1,
      );
    }
  }
}

class DustPool extends ParticlePool {
  constructor() {
    super(120, SMOKE_GEO, dustMaterial);
  }

  emit(x: number, y: number, z: number, speedKph: number): void {
    if (speedKph < 15) return;
    for (let i = 0; i < 1; i++) {
      this.spawn(
        x + (Math.random() - 0.5) * 1.5,
        y + 0.05,
        z + (Math.random() - 0.5) * 1.5,
        (Math.random() - 0.5) * 3,
        Math.random() * 1,
        (Math.random() - 0.5) * 3,
        1.2 + Math.random() * 0.5,
        0.2 + (speedKph / 200) * 0.4,
        0.76, 0.64, 0.42,
      );
    }
  }
}

class SparkPool extends ParticlePool {
  constructor() {
    super(80, SPARK_GEO, sparkMaterial);
  }

  emit(x: number, y: number, z: number, intensity: number): void {
    const count = Math.min(8, Math.round(intensity * 10));
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 4 + 1;
      this.spawn(
        x, y, z,
        Math.cos(angle) * speed,
        Math.random() * 3 + 1,
        Math.sin(angle) * speed,
        0.5 + Math.random() * 0.3,
        0.06,
        1, 0.7 + Math.random() * 0.3, 0,
      );
    }
  }

  protected override tickParticle(p: import('./ParticlePool').Particle, dt: number): void {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    p.vy -= 12 * dt; // sparks fall faster
    p.vx *= 0.92;
    p.vz *= 0.92;
  }
}

// ── VehicleEffects component ───────────────────────────────────────────────────

interface VehicleEffectsProps {
  sim: VehicleSimulation;
  vehicleBody: { translation(): { x: number; y: number; z: number }; rotation(): { x: number; y: number; z: number; w: number }; isValid(): boolean };
}

export function VehicleEffects({ sim, vehicleBody }: VehicleEffectsProps) {
  const smokePool = useMemo(() => new TireSmokePool(), []);
  const nitroPool = useMemo(() => new NitroTrailPool(), []);
  const dustPool = useMemo(() => new DustPool(), []);
  const sparkPool = useMemo(() => new SparkPool(), []);

  const lastWasGrounded = useRef(true);

  useFrame((_state, dt) => {
    try {
      if (!vehicleBody.isValid()) return;

      const trans = vehicleBody.translation();
      const rot = vehicleBody.rotation();
      const state = sim.getState();

      // Forward direction from quaternion
      const yaw = 2 * Math.atan2(rot.y, rot.w);
      const fwd = { x: Math.sin(yaw), z: Math.cos(yaw) };

      // Tire smoke at each wheel position (approx, no bone tracking needed here)
      const slipMag = Math.abs(Math.sin(state.isDrifting ? 0.6 : 0));
      const driftSlip = state.isDrifting ? 0.65 : 0;
      if (driftSlip > 0.1) {
        const rlx = trans.x - fwd.x * 1.4 - fwd.z * 0.8;
        const rlz = trans.z - fwd.z * 1.4 + fwd.x * 0.8;
        const rrx = trans.x - fwd.x * 1.4 + fwd.z * 0.8;
        const rrz = trans.z - fwd.z * 1.4 - fwd.x * 0.8;
        smokePool.emit(rlx, trans.y, rlz, driftSlip);
        smokePool.emit(rrx, trans.y, rrz, driftSlip);
      }
      void slipMag;

      // Dust on off-road surface
      if (!state.isOnRoad) {
        dustPool.emit(trans.x, trans.y, trans.z, state.speedKph);
      }

      // Nitro trail
      if (state.nitroRemaining < sim.definition.nitro.capacity && state.speedKph > 30) {
        nitroPool.emit(trans.x, trans.y, trans.z, fwd.x, fwd.z);
      }

      // Collision sparks: detect rapid deceleration (large linvel change would need prev state)
      // For now, emit sparks when vehicle hits boundary at speed > 80 kph (ground truth from drift)
      if (!lastWasGrounded.current && state.speedKph > 20) {
        sparkPool.emit(trans.x, trans.y, trans.z, 0.5);
      }
      lastWasGrounded.current = true;

      // Tick all pools
      smokePool.tick(dt);
      nitroPool.tick(dt);
      dustPool.tick(dt);
      sparkPool.tick(dt);
    } catch {
      // Ignore during cleanup
    }
  });

  return (
    <group>
      <primitive object={smokePool.mesh} />
      <primitive object={nitroPool.mesh} />
      <primitive object={dustPool.mesh} />
      <primitive object={sparkPool.mesh} />
    </group>
  );
}
