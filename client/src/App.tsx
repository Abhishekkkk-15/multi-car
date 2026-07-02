import { Suspense, useEffect, useRef, useState, type RefObject } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Stats } from '@react-three/drei';
import * as THREE from 'three';
import { CameraRig, type CameraMode } from './scene/vehicle/CameraRig';
import { EnvironmentLighting } from './scene/environment/EnvironmentLighting';
import {
  GrayboxLoop,
  trackCenterlineCurve,
  grayboxSectors,
  sectorPropPlacements,
  type SectorPropPlacement,
} from './scene/track/GrayboxLoop';
import { SectorStreamer } from './scene/track/SectorStreamer';
import { TestProp } from './scene/props/TestProp';
import { PostProcessingStack } from './scene/effects/PostProcessingStack';

const CAMERA_MODES: CameraMode[] = ['chase', 'hood', 'bumper', 'cinematic'];
const DEMO_TARGET_LOOPS_PER_SECOND = 0.015;

const propsBySector = new Map<string, SectorPropPlacement[]>();
for (const placement of sectorPropPlacements) {
  const list = propsBySector.get(placement.sectorId) ?? [];
  list.push(placement);
  propsBySector.set(placement.sectorId, list);
}

/**
 * Phase 2 demo-only stand-in for the real VehicleRig (Phase 3) — moves a
 * box along the graybox loop purely so CameraRig has a moving target to
 * track. Not gameplay: no input, no physics, no server involvement.
 */
function DemoCameraTarget({ targetRef }: { targetRef: RefObject<THREE.Object3D | null> }) {
  useFrame((state) => {
    const target = targetRef.current;
    if (!target) return;
    const t = (state.clock.elapsedTime * DEMO_TARGET_LOOPS_PER_SECOND) % 1;
    const point = trackCenterlineCurve.getPointAt(t);
    const tangent = trackCenterlineCurve.getTangentAt(t);
    target.position.set(point.x, 0.4, point.z);
    target.quaternion.setFromAxisAngle(
      new THREE.Vector3(0, 1, 0),
      Math.atan2(tangent.x, tangent.z),
    );
  });

  return (
    <mesh ref={targetRef as RefObject<THREE.Mesh>} castShadow>
      <boxGeometry args={[1.8, 0.9, 4]} />
      <meshStandardMaterial color="#d43b3b" metalness={0.4} roughness={0.35} />
    </mesh>
  );
}

function useCameraModeCycle(): CameraMode {
  const [mode, setMode] = useState<CameraMode>('chase');
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key !== 'c' && event.key !== 'C') return;
      setMode((prev) => CAMERA_MODES[(CAMERA_MODES.indexOf(prev) + 1) % CAMERA_MODES.length]!);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);
  return mode;
}

function Scene() {
  const targetRef = useRef<THREE.Object3D>(null);
  const mode = useCameraModeCycle();

  return (
    <>
      <Suspense fallback={null}>
        <EnvironmentLighting preset="sunset" />
      </Suspense>
      <GrayboxLoop />
      <DemoCameraTarget targetRef={targetRef} />
      <CameraRig targetRef={targetRef} mode={mode} />
      <SectorStreamer sectors={grayboxSectors} activationRadius={40}>
        {(sectorId) =>
          (propsBySector.get(sectorId) ?? []).map((placement, i) => (
            <TestProp key={i} position={placement.position} rotationY={placement.rotationY} />
          ))
        }
      </SectorStreamer>
      <PostProcessingStack />
    </>
  );
}

/**
 * Phase 2 boot target: full rendering pipeline (camera rig, PBR/HDR
 * lighting, LOD, sector streaming, post-processing) proven against a
 * gray-box track. Press "C" to cycle camera modes.
 */
export default function App() {
  return (
    <Canvas shadows camera={{ position: [0, 6, 14], fov: 55, near: 0.1, far: 500 }}>
      <Scene />
      <Stats />
    </Canvas>
  );
}
