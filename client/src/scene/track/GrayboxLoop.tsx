import { useMemo } from 'react';
import * as THREE from 'three';

/**
 * Phase 2 rendering-pipeline proof only: a procedural, real-scale track
 * loop used to validate the camera rig, PBR/HDR lighting, LOD, culling,
 * sector streaming, and post-processing stack hold 60 FPS together. This
 * is NOT the data-driven track system — that's TrackRenderer, built in
 * Phase 5 against TrackDefinition (TDD §5) and replaces this component.
 */

const CONTROL_POINTS: Array<[number, number]> = [
  [0, -70],
  [55, -65],
  [85, -20],
  [70, 30],
  [20, 65],
  [-40, 60],
  [-85, 10],
  [-60, -50],
];

export const ROAD_HALF_WIDTH = 5;
const ROAD_SAMPLES = 160;
const BARRIER_STRIDE = 4;
const SECTOR_COUNT = 8;
const SECTOR_ACTIVATION_RADIUS = 60;

export const trackCenterlineCurve = new THREE.CatmullRomCurve3(
  CONTROL_POINTS.map(([x, z]) => new THREE.Vector3(x, 0, z)),
  true,
  'catmullrom',
  0.5,
);

export interface TrackSector {
  id: string;
  center: THREE.Vector3;
  radius: number;
}

export const grayboxSectors: TrackSector[] = Array.from({ length: SECTOR_COUNT }, (_, i) => ({
  id: `sector_${i}`,
  center: trackCenterlineCurve.getPointAt(i / SECTOR_COUNT),
  radius: SECTOR_ACTIVATION_RADIUS,
}));

export interface SectorPropPlacement {
  sectorId: string;
  position: [number, number, number];
  rotationY: number;
}

/** A few decorative prop placements per sector, offset off the road's outer edge. */
export const sectorPropPlacements: SectorPropPlacement[] = grayboxSectors.flatMap((sector, i) => {
  const baseT = i / SECTOR_COUNT;
  const offsets = [-0.02, 0, 0.02];
  return offsets.map((dt, j) => {
    const t = (baseT + dt + 1) % 1;
    const center = trackCenterlineCurve.getPointAt(t);
    const tangent = trackCenterlineCurve.getTangentAt(t);
    const right = new THREE.Vector3().crossVectors(tangent, new THREE.Vector3(0, 1, 0)).normalize();
    const side = j % 2 === 0 ? 1 : -1;
    const propPos = center.clone().addScaledVector(right, side * (ROAD_HALF_WIDTH + 2.5));
    return {
      sectorId: sector.id,
      position: [propPos.x, 0, propPos.z] as [number, number, number],
      rotationY: Math.atan2(tangent.x, tangent.z),
    };
  });
});

function buildRoadGeometry(): THREE.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);

  for (let i = 0; i < ROAD_SAMPLES; i++) {
    const t = i / ROAD_SAMPLES;
    const center = trackCenterlineCurve.getPointAt(t);
    const tangent = trackCenterlineCurve.getTangentAt(t);
    const right = new THREE.Vector3().crossVectors(tangent, up).normalize();

    const left = center.clone().addScaledVector(right, -ROAD_HALF_WIDTH);
    const edge = center.clone().addScaledVector(right, ROAD_HALF_WIDTH);

    positions.push(left.x, left.y + 0.02, left.z, edge.x, edge.y + 0.02, edge.z);
    normals.push(0, 1, 0, 0, 1, 0);
    uvs.push(0, t * ROAD_SAMPLES, 1, t * ROAD_SAMPLES);
  }

  for (let i = 0; i < ROAD_SAMPLES; i++) {
    const next = (i + 1) % ROAD_SAMPLES;
    const a = i * 2;
    const b = i * 2 + 1;
    const c = next * 2;
    const d = next * 2 + 1;
    indices.push(a, b, c, b, d, c);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

const roadMaterial = new THREE.MeshStandardMaterial({
  color: '#3f4247',
  roughness: 0.95,
  metalness: 0.0,
});
const barrierMaterial = new THREE.MeshStandardMaterial({
  color: '#c94b3f',
  roughness: 0.7,
  metalness: 0.1,
});
const groundMaterial = new THREE.MeshStandardMaterial({
  color: '#2a3324',
  roughness: 1,
  metalness: 0,
});
const barrierGeometry = new THREE.BoxGeometry(0.3, 0.6, 1.6);
const groundGeometry = new THREE.PlaneGeometry(400, 400);

interface BarrierPlacement {
  position: THREE.Vector3;
  rotationY: number;
}

function computeBarrierPlacements(): BarrierPlacement[] {
  const placements: BarrierPlacement[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < ROAD_SAMPLES; i += BARRIER_STRIDE) {
    const t = i / ROAD_SAMPLES;
    const center = trackCenterlineCurve.getPointAt(t);
    const tangent = trackCenterlineCurve.getTangentAt(t);
    const right = new THREE.Vector3().crossVectors(tangent, up).normalize();
    const rotationY = Math.atan2(tangent.x, tangent.z);
    for (const side of [-1, 1]) {
      const pos = center.clone().addScaledVector(right, side * (ROAD_HALF_WIDTH + 0.4));
      placements.push({ position: pos, rotationY });
    }
  }
  return placements;
}

export function GrayboxLoop() {
  const roadGeometry = useMemo(() => buildRoadGeometry(), []);
  const barrierPlacements = useMemo(() => computeBarrierPlacements(), []);

  return (
    <group>
      <mesh
        geometry={groundGeometry}
        material={groundMaterial}
        rotation={[-Math.PI / 2, 0, 0]}
        receiveShadow
      />
      <mesh geometry={roadGeometry} material={roadMaterial} receiveShadow />
      {barrierPlacements.map((b, i) => (
        <mesh
          key={i}
          geometry={barrierGeometry}
          material={barrierMaterial}
          position={[b.position.x, 0.3, b.position.z]}
          rotation={[0, b.rotationY, 0]}
          castShadow
          receiveShadow
        />
      ))}
    </group>
  );
}
