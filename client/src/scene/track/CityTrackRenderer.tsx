import { useMemo } from 'react';
import * as THREE from 'three';
import { CONTROL_POINTS, ROAD_HALF_WIDTH, ROAD_SAMPLES } from '@multi-car/shared';

// ─── Procedural Textures ─────────────────────────────────────────────────────

function makeAsphaltTexture(size = 512): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1a1a1e';
  ctx.fillRect(0, 0, size, size);

  // Subtle noise grain for asphalt texture
  for (let i = 0; i < 18000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const g = Math.floor(Math.random() * 30 + 10);
    ctx.fillStyle = `rgb(${g},${g},${g})`;
    ctx.fillRect(x, y, 1.5, 1.5);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 40);
  return tex;
}

function makeRoadMarkingTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  // Transparent base
  ctx.clearRect(0, 0, 256, 1024);

  // White dashed centre line
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  const dashH = 80;
  const gap = 60;
  const laneW = 6;
  for (let y = 0; y < 1024; y += dashH + gap) {
    ctx.fillRect(128 - laneW / 2, y, laneW, dashH);
  }

  // Solid white edge lines
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(10, 0, 4, 1024);
  ctx.fillRect(242, 0, 4, 1024);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 6);
  return tex;
}

function makeBuildingTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Building facade with window grid
  const hues = [20, 30, 40, 22, 25];
  const base = hues[Math.floor(Math.random() * hues.length)]!;
  ctx.fillStyle = `hsl(220,8%,${base}%)`;
  ctx.fillRect(0, 0, 256, 512);

  // Window grid
  const winW = 20;
  const winH = 28;
  const padX = 16;
  const padY = 20;
  for (let row = 0; row * (winH + padY) < 512; row++) {
    for (let col = 0; col * (winW + padX) < 256; col++) {
      const lit = Math.random() > 0.35;
      const r = lit ? Math.random() * 60 + 200 : 15;
      const g = lit ? Math.random() * 40 + 180 : 15;
      const b = lit ? Math.random() * 30 + 210 : 15;
      ctx.fillStyle = `rgb(${Math.floor(r)},${Math.floor(g)},${Math.floor(b)})`;
      ctx.fillRect(
        col * (winW + padX) + padX / 2,
        row * (winH + padY) + padY / 2,
        winW,
        winH,
      );
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeCurbTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const stripeW = 32;
  for (let x = 0; x < 256; x += stripeW * 2) {
    ctx.fillStyle = '#dd2222';
    ctx.fillRect(x, 0, stripeW, 64);
    ctx.fillStyle = '#f5f5f5';
    ctx.fillRect(x + stripeW, 0, stripeW, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 1);
  return tex;
}

// ─── Spline Utilities ────────────────────────────────────────────────────────

function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t)
  );
}

function splinePoint(pts: [number, number][], t: number): [number, number] {
  const n = pts.length;
  const raw = ((t % 1) + 1) % 1;
  const ri = raw * n;
  const i = Math.floor(ri);
  const u = ri - i;
  const p0 = pts[(i - 1 + n) % n]!;
  const p1 = pts[i % n]!;
  const p2 = pts[(i + 1) % n]!;
  const p3 = pts[(i + 2) % n]!;
  return [catmullRom(p0[0], p1[0], p2[0], p3[0], u), catmullRom(p0[1], p1[1], p2[1], p3[1], u)];
}

function splineTangent(pts: [number, number][], t: number): [number, number] {
  const eps = 0.0005;
  const a = splinePoint(pts, t - eps);
  const b = splinePoint(pts, t + eps);
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const len = Math.sqrt(dx * dx + dz * dz);
  return len > 0 ? [dx / len, dz / len] : [1, 0];
}

// ─── Road Ribbon Geometry ────────────────────────────────────────────────────

function buildRoadGeometry(samples: number, halfWidth: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const normals: number[] = [];

  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const [cx, cz] = splinePoint(CONTROL_POINTS, t);
    const [tx, tz] = splineTangent(CONTROL_POINTS, t);
    const rx = tz;
    const rz = -tx;

    const lx = cx - rx * halfWidth;
    const lz = cz - rz * halfWidth;
    const bx = cx + rx * halfWidth;
    const bz = cz + rz * halfWidth;

    positions.push(lx, 0, lz, bx, 0, bz);
    normals.push(0, 1, 0, 0, 1, 0);
    uvs.push(0, t * 40, 1, t * 40);
  }

  for (let i = 0; i < samples; i++) {
    const a = i * 2;
    const b = i * 2 + 1;
    const c = (i + 1) * 2;
    const d = (i + 1) * 2 + 1;
    indices.push(a, c, b, b, c, d);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function buildCurbGeometry(samples: number, halfWidth: number, side: -1 | 1): THREE.BufferGeometry {
  const curbW = 0.6;
  const curbH = 0.12;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const normals: number[] = [];

  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const [cx, cz] = splinePoint(CONTROL_POINTS, t);
    const [tx, tz] = splineTangent(CONTROL_POINTS, t);
    const rx = tz * side;
    const rz = -tx * side;

    const innerX = cx + rx * halfWidth;
    const innerZ = cz + rz * halfWidth;
    const outerX = cx + rx * (halfWidth + curbW);
    const outerZ = cz + rz * (halfWidth + curbW);

    // Inner bottom, outer bottom, inner top, outer top
    positions.push(
      innerX, 0,      innerZ,
      outerX, 0,      outerZ,
      innerX, curbH,  innerZ,
      outerX, curbH,  outerZ,
    );
    normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
    uvs.push(0, t * 8, 1, t * 8, 0, t * 8, 1, t * 8);
  }

  for (let i = 0; i < samples; i++) {
    const base = i * 4;
    const next = (i + 1) * 4;
    // Top face
    indices.push(base + 2, next + 2, base + 3, base + 3, next + 2, next + 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

// ─── City Block Buildings ─────────────────────────────────────────────────────

interface BuildingSpec {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  color: string;
}

function generateCityBlocks(): BuildingSpec[] {
  const buildings: BuildingSpec[] = [];
  const rng = (seed: number) => {
    let s = seed;
    return () => {
      s = (s * 1664525 + 1013904223) & 0xffffffff;
      return (s >>> 0) / 0xffffffff;
    };
  };
  const rand = rng(42);

  const blockDefs: Array<{ cx: number; cz: number; count: number }> = [
    { cx: 0,    cz: 0,    count: 8  }, // centre
    { cx: 40,   cz: -20,  count: 6  },
    { cx: -40,  cz: -20,  count: 6  },
    { cx: 40,   cz: 30,   count: 5  },
    { cx: -40,  cz: 30,   count: 5  },
    { cx: 0,    cz: -30,  count: 4  },
  ];

  const grays = ['#1c1f23', '#222630', '#1e2228', '#252930', '#1a1d22'];

  for (const block of blockDefs) {
    for (let b = 0; b < block.count; b++) {
      const w = rand() * 12 + 6;
      const d = rand() * 12 + 6;
      const h = rand() * 40 + 8;
      const offsetX = (rand() - 0.5) * 30;
      const offsetZ = (rand() - 0.5) * 30;
      const color = grays[Math.floor(rand() * grays.length)]!;
      buildings.push({ x: block.cx + offsetX, z: block.cz + offsetZ, w, d, h, color });
    }
  }

  return buildings;
}

// ─── Street Lamps ─────────────────────────────────────────────────────────────

interface LampSpec {
  x: number;
  z: number;
  side: number;
}

function generateLampPositions(): LampSpec[] {
  const lamps: LampSpec[] = [];
  const lampInterval = 12;
  for (let i = 0; i < ROAD_SAMPLES; i += Math.round(lampInterval)) {
    const t = i / ROAD_SAMPLES;
    const [cx, cz] = splinePoint(CONTROL_POINTS, t);
    const [tx, tz] = splineTangent(CONTROL_POINTS, t);

    for (const side of [-1, 1]) {
      const rx = tz * side;
      const rz = -tx * side;
      const offset = ROAD_HALF_WIDTH + 1.5;
      lamps.push({ x: cx + rx * offset, z: cz + rz * offset, side });
    }
  }
  return lamps;
}

// ─── Module-scope shared geometry / material pools ────────────────────────────

const roadGeo = buildRoadGeometry(ROAD_SAMPLES, ROAD_HALF_WIDTH);
const curbGeoL = buildCurbGeometry(ROAD_SAMPLES, ROAD_HALF_WIDTH, -1);
const curbGeoR = buildCurbGeometry(ROAD_SAMPLES, ROAD_HALF_WIDTH, 1);

const asphaltMap = makeAsphaltTexture();
const markingMap = makeRoadMarkingTexture();
const curbMap = makeCurbTexture();
const buildingMap = makeBuildingTexture();

const roadMat = new THREE.MeshStandardMaterial({
  map: asphaltMap,
  roughness: 0.88,
  metalness: 0.05,
  color: '#202228',
});
const markingMat = new THREE.MeshStandardMaterial({
  map: markingMap,
  transparent: true,
  roughness: 0.9,
  metalness: 0,
  depthWrite: false,
  polygonOffset: true,
  polygonOffsetFactor: -1,
});
const curbMat = new THREE.MeshStandardMaterial({
  map: curbMap,
  roughness: 0.7,
  metalness: 0.05,
});
const groundMat = new THREE.MeshStandardMaterial({
  color: '#1e2218',
  roughness: 1,
  metalness: 0,
});
const buildingMat = new THREE.MeshStandardMaterial({
  map: buildingMap,
  roughness: 0.8,
  metalness: 0.1,
});
const lampPoleMat = new THREE.MeshStandardMaterial({ color: '#444455', roughness: 0.6, metalness: 0.8 });
const lampHeadMat = new THREE.MeshStandardMaterial({
  color: '#fffbe0',
  roughness: 0.2,
  metalness: 0.5,
  emissive: '#ffe080',
  emissiveIntensity: 1.2,
});
const finishLineMat = new THREE.MeshStandardMaterial({
  color: '#f0f0f0',
  roughness: 0.6,
  metalness: 0.05,
  emissive: '#ffffff',
  emissiveIntensity: 0.08,
});

// Ground plane covers the full circuit area
const groundGeo = new THREE.PlaneGeometry(260, 180);

// Street lamp shared geometries
const poleGeo = new THREE.CylinderGeometry(0.06, 0.08, 6, 6);
const armGeo  = new THREE.CylinderGeometry(0.04, 0.04, 2.5, 5);
const headGeo = new THREE.SphereGeometry(0.22, 8, 5);

// Finish line (checkered, 2 m wide across road)
const finishGeo = new THREE.PlaneGeometry(ROAD_HALF_WIDTH * 2, 2.0);

// ─── Component ───────────────────────────────────────────────────────────────

export function CityTrackRenderer() {
  const buildings = useMemo(() => generateCityBlocks(), []);
  const lamps = useMemo(() => generateLampPositions(), []);

  return (
    <group>
      {/* Ground */}
      <mesh
        geometry={groundGeo}
        material={groundMat}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, -0.02, 0]}
        receiveShadow
      />

      {/* Road surface */}
      <mesh geometry={roadGeo} material={roadMat} receiveShadow />

      {/* Road markings overlay */}
      <mesh geometry={roadGeo} material={markingMat} position={[0, 0.005, 0]} />

      {/* Curbs */}
      <mesh geometry={curbGeoL} material={curbMat} receiveShadow />
      <mesh geometry={curbGeoR} material={curbMat} receiveShadow />

      {/* Start / Finish line */}
      <mesh
        geometry={finishGeo}
        material={finishLineMat}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.01, -70]}
        receiveShadow
      />

      {/* City buildings */}
      {buildings.map((b, i) => (
        <mesh
          key={i}
          material={buildingMat}
          position={[b.x, b.h / 2, b.z]}
          castShadow
          receiveShadow
        >
          <boxGeometry args={[b.w, b.h, b.d]} />
        </mesh>
      ))}

      {/* Street lamps */}
      {lamps.map((lamp, i) => (
        <group key={i} position={[lamp.x, 0, lamp.z]}>
          {/* Pole */}
          <mesh geometry={poleGeo} material={lampPoleMat} position={[0, 3, 0]} castShadow />
          {/* Arm — tilted toward road */}
          <mesh
            geometry={armGeo}
            material={lampPoleMat}
            position={[lamp.side * -0.9, 6.1, 0]}
            rotation={[0, 0, lamp.side * 0.35]}
            castShadow
          />
          {/* Lamp head */}
          <mesh
            geometry={headGeo}
            material={lampHeadMat}
            position={[lamp.side * -2.1, 6.3, 0]}
          />
          {/* Point light — low intensity, limited range for atmosphere */}
          <pointLight
            position={[lamp.side * -2.1, 6.3, 0]}
            intensity={12}
            distance={18}
            decay={2}
            color="#ffd98a"
          />
        </group>
      ))}

      {/* Ambient city glow from building windows (broad area light simulation) */}
      <pointLight position={[0, 20, 0]} intensity={8} distance={120} decay={2} color="#334466" />
      <pointLight position={[80, 15, 0]} intensity={6} distance={80} decay={2} color="#223344" />
      <pointLight position={[-80, 15, 0]} intensity={6} distance={80} decay={2} color="#223344" />
    </group>
  );
}
