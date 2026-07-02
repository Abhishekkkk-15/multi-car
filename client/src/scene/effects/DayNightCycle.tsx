import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

// ── Pre-allocated reuse buffers ───────────────────────────────────────────────
const _sunColor = new THREE.Color();
const _ambColor = new THREE.Color();
const _fogColor = new THREE.Color();

// ── Keyframes for day progression ────────────────────────────────────────────

interface DayKeyframe {
  t: number;        // 0-1 (normalized time of day)
  sunIntensity: number;
  sunHex: number;
  ambHex: number;
  fogHex: number;
  fogNear: number;
  fogFar: number;
  sunElevation: number; // radians above horizon
}

const DAY_KEYFRAMES: DayKeyframe[] = [
  { t: 0.0,  sunIntensity: 0.05, sunHex: 0x1a1a2e, ambHex: 0x0d0d1a, fogHex: 0x050514, fogNear: 50,  fogFar: 150, sunElevation: -0.3 },
  { t: 0.25, sunIntensity: 0.8,  sunHex: 0xffa040, ambHex: 0x602020, fogHex: 0xd4703a, fogNear: 80,  fogFar: 220, sunElevation: 0.15 }, // sunrise
  { t: 0.5,  sunIntensity: 1.5,  sunHex: 0xfff8e0, ambHex: 0x405070, fogHex: 0x87ceeb, fogNear: 120, fogFar: 400, sunElevation: 1.2  }, // midday
  { t: 0.75, sunIntensity: 0.7,  sunHex: 0xff7020, ambHex: 0x502020, fogHex: 0xe87040, fogNear: 80,  fogFar: 220, sunElevation: 0.1  }, // sunset
  { t: 1.0,  sunIntensity: 0.05, sunHex: 0x1a1a2e, ambHex: 0x0d0d1a, fogHex: 0x050514, fogNear: 50,  fogFar: 150, sunElevation: -0.3 },
];

function lerpKeyframe(t: number): DayKeyframe {
  // Find surrounding keyframes
  let a = DAY_KEYFRAMES[0]!;
  let b = DAY_KEYFRAMES[1]!;
  for (let i = 0; i < DAY_KEYFRAMES.length - 1; i++) {
    if (t >= DAY_KEYFRAMES[i]!.t && t <= DAY_KEYFRAMES[i + 1]!.t) {
      a = DAY_KEYFRAMES[i]!;
      b = DAY_KEYFRAMES[i + 1]!;
      break;
    }
  }
  const f = a.t === b.t ? 0 : (t - a.t) / (b.t - a.t);
  const lerp = (x: number, y: number) => x + (y - x) * f;
  const lerpHex = (x: number, y: number): number => {
    const ra = (x >> 16) & 0xff; const ga = (x >> 8) & 0xff; const ba = x & 0xff;
    const rb = (y >> 16) & 0xff; const gb = (y >> 8) & 0xff; const bb = y & 0xff;
    return ((Math.round(ra + (rb - ra) * f) << 16) | (Math.round(ga + (gb - ga) * f) << 8) | Math.round(ba + (bb - ba) * f));
  };
  return {
    t,
    sunIntensity: lerp(a.sunIntensity, b.sunIntensity),
    sunHex: lerpHex(a.sunHex, b.sunHex),
    ambHex: lerpHex(a.ambHex, b.ambHex),
    fogHex: lerpHex(a.fogHex, b.fogHex),
    fogNear: lerp(a.fogNear, b.fogNear),
    fogFar: lerp(a.fogFar, b.fogFar),
    sunElevation: lerp(a.sunElevation, b.sunElevation),
  };
}

interface DayNightCycleProps {
  /** Seconds per full day cycle. Default: 240 (4 minutes). Pass 0 to freeze at t=0.5 (sunset). */
  cycleDurationSec?: number;
  /** Starting time of day 0-1. Default: 0.6 (mid-afternoon). */
  startTime?: number;
}

export function DayNightCycle({ cycleDurationSec = 240, startTime = 0.6 }: DayNightCycleProps) {
  const sunRef = useRef<THREE.DirectionalLight>(null);
  const ambRef = useRef<THREE.AmbientLight>(null);
  const timeRef = useRef(startTime);

  useFrame((_state, dt) => {
    if (cycleDurationSec > 0) {
      timeRef.current = (timeRef.current + dt / cycleDurationSec) % 1;
    }

    const kf = lerpKeyframe(timeRef.current);

    if (sunRef.current) {
      _sunColor.setHex(kf.sunHex);
      sunRef.current.color.copy(_sunColor);
      sunRef.current.intensity = kf.sunIntensity;

      // Orbit sun position around Y axis
      const angle = timeRef.current * Math.PI * 2 - Math.PI / 2;
      const h = Math.sin(kf.sunElevation) * 80;
      const r = Math.cos(kf.sunElevation) * 80;
      sunRef.current.position.set(Math.cos(angle) * r, h, Math.sin(angle) * r);
    }

    if (ambRef.current) {
      _ambColor.setHex(kf.ambHex);
      ambRef.current.color.copy(_ambColor);
      ambRef.current.intensity = 0.8;
    }

    if (_state.scene.fog instanceof THREE.Fog) {
      _fogColor.setHex(kf.fogHex);
      _state.scene.fog.color.copy(_fogColor);
      _state.scene.fog.near = kf.fogNear;
      _state.scene.fog.far = kf.fogFar;
    }
  });

  return (
    <>
      <directionalLight
        ref={sunRef}
        castShadow
        position={[50, 80, 50]}
        intensity={1.0}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-near={1}
        shadow-camera-far={300}
        shadow-camera-left={-120}
        shadow-camera-right={120}
        shadow-camera-top={120}
        shadow-camera-bottom={-120}
        shadow-bias={-0.001}
      />
      <ambientLight ref={ambRef} intensity={0.8} />
      <fog attach="fog" args={[0x87ceeb, 120, 400]} />
    </>
  );
}
