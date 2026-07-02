import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { ParticlePool, RAIN_GEO, SNOW_GEO } from './ParticlePool';

export type WeatherType = 'clear' | 'rain' | 'snow';

// ── Pre-allocated reuse buffers ───────────────────────────────────────────────
const _camPos = new THREE.Vector3();

// ── Materials (singletons) ────────────────────────────────────────────────────

const rainMaterial = new THREE.MeshBasicMaterial({
  color: 0x88aacc,
  transparent: true,
  opacity: 0.45,
  depthWrite: false,
});

const snowMaterial = new THREE.MeshBasicMaterial({
  color: 0xffffff,
  transparent: true,
  opacity: 0.8,
  depthWrite: false,
});

// ── Rain pool ─────────────────────────────────────────────────────────────────

class RainPool extends ParticlePool {
  constructor() {
    super(800, RAIN_GEO, rainMaterial); // Budget: 800 instances = 800 cylinders
  }

  protected override tickParticle(p: import('./ParticlePool').Particle, dt: number): void {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.z += p.vz * dt;
    // Rain doesn't drift much
  }
}

class SnowPool extends ParticlePool {
  constructor() {
    super(400, SNOW_GEO, snowMaterial); // Budget: 400 spheres
  }

  protected override tickParticle(p: import('./ParticlePool').Particle, dt: number): void {
    p.x += p.vx * dt + Math.sin(p.life * 8) * 0.3 * dt; // drifting
    p.y += p.vy * dt;
    p.z += p.vz * dt;
  }
}

// ── WeatherSystem component ───────────────────────────────────────────────────

const SPAWN_RADIUS = 40;
const RAIN_HEIGHT = 18;
const SNOW_HEIGHT = 20;
const RAIN_SPAWN_RATE = 60; // per second
const SNOW_SPAWN_RATE = 20;

interface WeatherSystemProps {
  weather: WeatherType;
}

export function WeatherSystem({ weather }: WeatherSystemProps) {
  const rainPool = useMemo(() => new RainPool(), []);
  const snowPool = useMemo(() => new SnowPool(), []);
  const spawnAccumulator = useRef(0);
  const { camera } = useThree();

  useFrame((_state, dt) => {
    if (weather === 'clear') return;

    camera.getWorldPosition(_camPos);
    const cx = _camPos.x;
    const cz = _camPos.z;
    const rate = weather === 'rain' ? RAIN_SPAWN_RATE : SNOW_SPAWN_RATE;

    spawnAccumulator.current += rate * dt;
    const toSpawn = Math.floor(spawnAccumulator.current);
    spawnAccumulator.current -= toSpawn;

    for (let i = 0; i < toSpawn; i++) {
      const sx = cx + (Math.random() - 0.5) * SPAWN_RADIUS * 2;
      const sz = cz + (Math.random() - 0.5) * SPAWN_RADIUS * 2;

      if (weather === 'rain') {
        rainPool.spawn(
          sx,
          _camPos.y + RAIN_HEIGHT,
          sz,
          (Math.random() - 0.5) * 1,
          -(18 + Math.random() * 4), // fast downward
          (Math.random() - 0.5) * 1,
          0.8 + Math.random() * 0.4,
          0.15,
          0.53, 0.67, 0.8,
        );
      } else {
        snowPool.spawn(
          sx,
          _camPos.y + SNOW_HEIGHT,
          sz,
          (Math.random() - 0.5) * 1.5,
          -(1.5 + Math.random() * 1), // slow drift
          (Math.random() - 0.5) * 1.5,
          3 + Math.random() * 2,
          0.12,
          1, 1, 1,
        );
      }
    }

    rainPool.tick(dt);
    snowPool.tick(dt);
  });

  return (
    <group>
      {weather === 'rain'  && <primitive object={rainPool.mesh} />}
      {weather === 'snow'  && <primitive object={snowPool.mesh} />}
    </group>
  );
}
