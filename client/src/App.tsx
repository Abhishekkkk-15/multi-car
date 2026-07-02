import { Suspense, useEffect, useRef, useState, type RefObject } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Stats } from '@react-three/drei';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

import { CameraRig, type CameraMode } from './scene/vehicle/CameraRig';
import { VehicleRig } from './scene/vehicle/VehicleRig';
import { EnvironmentLighting } from './scene/environment/EnvironmentLighting';
import { GarageStudioLighting } from './scene/environment/GarageStudioLighting';
import {
  GrayboxLoop,
  grayboxSectors,
  sectorPropPlacements,
  type SectorPropPlacement,
} from './scene/track/GrayboxLoop';
import { SectorStreamer } from './scene/track/SectorStreamer';
import { TestProp } from './scene/props/TestProp';
import { PostProcessingStack } from './scene/effects/PostProcessingStack';
import { listVehicleDefinitions, getVehicleDefinition } from './content/vehicles/manifest';

// Physics & input imports
import { KeyboardControls } from './input/KeyboardControls';
import { PredictionWorld } from './sim/PredictionWorld';

const CAMERA_MODES: CameraMode[] = ['chase', 'hood', 'bumper', 'cinematic'];
const VIEW_MODES = ['track', 'garage'] as const;
const VEHICLE_IDS = listVehicleDefinitions().map((v) => v.id);

const propsBySector = new Map<string, SectorPropPlacement[]>();
for (const placement of sectorPropPlacements) {
  const list = propsBySector.get(placement.sectorId) ?? [];
  list.push(placement);
  propsBySector.set(placement.sectorId, list);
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

function useKeyCycle<T extends string>(key: string, values: readonly T[]): T {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== key.toLowerCase()) return;
      setIndex((prev) => (prev + 1) % values.length);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [key, values.length]);
  return values[index]!;
}

interface TrackSceneProps {
  vehicleId: string;
  cameraMode: CameraMode;
  predictionWorld: PredictionWorld;
  keyboard: KeyboardControls;
  hudRefs: {
    speedRef: RefObject<HTMLSpanElement | null>;
    gearRef: RefObject<HTMLSpanElement | null>;
    rpmBarRef: RefObject<HTMLDivElement | null>;
    nitroBarRef: RefObject<HTMLDivElement | null>;
    driftRef: RefObject<HTMLDivElement | null>;
    surfaceRef: RefObject<HTMLSpanElement | null>;
  };
}

function TrackScene({ vehicleId, cameraMode, predictionWorld, keyboard, hudRefs }: TrackSceneProps) {
  const targetRef = useRef<THREE.Object3D>(null);

  useFrame((_state, dt) => {
    try {
      // 1. Fetch input message
      const input = keyboard.getInput();

      // 2. Reset car to track if 'R' key requested
      if (keyboard.isResetRequested()) {
        predictionWorld.resetVehicle();
      }

      // 3. Step physics simulation using fixed accumulator
      predictionWorld.update(input, Math.min(dt, 0.1));

      // 4. Update the visual group position/quaternion to track rigid body
      const body = predictionWorld.vehicleBody;
      if (!body || !body.isValid()) return;
      
      const trans = body.translation();
      const rot = body.rotation();

      if (targetRef.current) {
        targetRef.current.position.set(trans.x, trans.y, trans.z);
        targetRef.current.quaternion.set(rot.x, rot.y, rot.z, rot.w);
      }

      // 5. Update HUD HTML overlay elements directly (60Hz DOM updates, 0% React re-render overhead)
      const simState = predictionWorld.vehicleSim.getState();
      const refs = hudRefs;

      if (refs.speedRef.current) {
        refs.speedRef.current.textContent = `${Math.round(simState.speedKph)}`;
      }
      if (refs.gearRef.current) {
        refs.gearRef.current.textContent = `${simState.gear}`;
      }
      if (refs.rpmBarRef.current) {
        const rpmPercent = Math.min(100, (simState.rpm / 7500) * 100);
        refs.rpmBarRef.current.style.width = `${rpmPercent}%`;
        // Warn at high RPM
        refs.rpmBarRef.current.style.backgroundColor = simState.rpm > 6500 ? '#ff0055' : '#00f0ff';
      }
      if (refs.nitroBarRef.current) {
        const capacity = predictionWorld.vehicleSim.definition.nitro.capacity;
        const nitroPercent = Math.min(100, (simState.nitroRemaining / capacity) * 100);
        refs.nitroBarRef.current.style.width = `${nitroPercent}%`;
      }
      if (refs.driftRef.current) {
        refs.driftRef.current.style.opacity = simState.isDrifting ? '1' : '0';
      }
      if (refs.surfaceRef.current) {
        refs.surfaceRef.current.textContent = simState.isOnRoad ? 'ASPHALT' : 'GRASS (OFF-ROAD)';
        refs.surfaceRef.current.style.color = simState.isOnRoad ? '#57cc99' : '#e76f51';
      }
    } catch (e) {
      // Ignored during physics cleanup transition
    }
  });

  return (
    <>
      <GrayboxLoop />
      <group ref={targetRef}>
        <VehicleRig vehicleId={vehicleId} sim={predictionWorld.vehicleSim} />
      </group>
      <CameraRig targetRef={targetRef} mode={cameraMode} />
      <SectorStreamer sectors={grayboxSectors} activationRadius={40}>
        {(sectorId) =>
          (propsBySector.get(sectorId) ?? []).map((placement, i) => (
            <TestProp key={i} position={placement.position} rotationY={placement.rotationY} />
          ))
        }
      </SectorStreamer>
    </>
  );
}

const pedestalGeometry = new THREE.CylinderGeometry(3.2, 3.4, 0.2, 48);
const pedestalMaterial = new THREE.MeshStandardMaterial({ color: '#1a1a1e', roughness: 0.4, metalness: 0.2 });

/** Garage-preview-style turntable (MILESTONES.md Phase 3) — reuses CameraRig's cinematic orbit strategy. */
function GarageScene({ vehicleId }: { vehicleId: string }) {
  const targetRef = useRef<THREE.Object3D>(null);

  return (
    <>
      <mesh geometry={pedestalGeometry} material={pedestalMaterial} position={[0, -0.1, 0]} receiveShadow />
      <group ref={targetRef} position={[0, 0.4, 0]}>
        <VehicleRig vehicleId={vehicleId} />
      </group>
      <CameraRig targetRef={targetRef} mode="cinematic" />
    </>
  );
}

interface SceneProps {
  cameraMode: CameraMode;
  vehicleId: string;
  viewMode: 'track' | 'garage';
  predictionWorld: PredictionWorld | null;
  keyboard: KeyboardControls;
  hudRefs: TrackSceneProps['hudRefs'];
}

function Scene({ cameraMode, vehicleId, viewMode, predictionWorld, keyboard, hudRefs }: SceneProps) {
  return (
    <>
      <Suspense fallback={null}>
        {viewMode === 'garage' ? <GarageStudioLighting /> : <EnvironmentLighting preset="sunset" />}
      </Suspense>
      {viewMode === 'track' && predictionWorld ? (
        <TrackScene
          vehicleId={vehicleId}
          cameraMode={cameraMode}
          predictionWorld={predictionWorld}
          keyboard={keyboard}
          hudRefs={hudRefs}
        />
      ) : (
        <GarageScene vehicleId={vehicleId} />
      )}
      <PostProcessingStack />
    </>
  );
}

export default function App() {
  const [rapierReady, setRapierReady] = useState(false);
  const [predictionWorld, setPredictionWorld] = useState<PredictionWorld | null>(null);

  // States cycled by keys
  const cameraMode = useCameraModeCycle();
  const vehicleId = useKeyCycle('v', VEHICLE_IDS);
  const viewMode = useKeyCycle('g', VIEW_MODES);

  // Keyboard controls listener instance
  const keyboardRef = useRef<KeyboardControls | null>(null);

  // HUD DOM refs for high-performance direct writes
  const speedRef = useRef<HTMLSpanElement>(null);
  const gearRef = useRef<HTMLSpanElement>(null);
  const rpmBarRef = useRef<HTMLDivElement>(null);
  const nitroBarRef = useRef<HTMLDivElement>(null);
  const driftRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLSpanElement>(null);

  // 1. Initialize RAPIER once
  useEffect(() => {
    RAPIER.init().then(() => {
      setRapierReady(true);
    });
    keyboardRef.current = new KeyboardControls();
    return () => {
      keyboardRef.current?.destroy();
    };
  }, []);

  // 2. Instantiate physics world when Rapier is ready, and recreate it if vehicle changes
  useEffect(() => {
    if (!rapierReady) return;
    const def = getVehicleDefinition(vehicleId);
    const pWorld = new PredictionWorld(def);
    setPredictionWorld(pWorld);

    return () => {
      pWorld.destroy();
      setPredictionWorld(null);
    };
  }, [rapierReady, vehicleId]);

  if (!rapierReady) {
    return (
      <div className="loading-overlay">
        <div className="loading-brand">MULTI-CAR</div>
        <div className="loading-spinner"></div>
        <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.4)', letterSpacing: 1.5 }}>
          LOADING PHYSICS ENGINE...
        </div>
      </div>
    );
  }

  const currentVehicleDef = getVehicleDefinition(vehicleId);

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      {/* 3D R3F Canvas */}
      <Canvas shadows camera={{ position: [0, 6, 14], fov: 55, near: 0.1, far: 500 }}>
        <Scene
          cameraMode={cameraMode}
          vehicleId={vehicleId}
          viewMode={viewMode}
          predictionWorld={predictionWorld}
          keyboard={keyboardRef.current!}
          hudRefs={{
            speedRef,
            gearRef,
            rpmBarRef,
            nitroBarRef,
            driftRef,
            surfaceRef,
          }}
        />
        <Stats />
      </Canvas>

      {/* Modern, Glassmorphic HTML HUD HUD Panel */}
      {viewMode === 'track' && (
        <div className="hud-overlay">
          {/* Top panel */}
          <div className="hud-header">
            <div className="hud-panel" style={{ display: 'flex', flexDirection: 'column' }}>
              <span className="hud-brand">MULTI-CAR SIM</span>
              <span className="hud-instruction-badge">
                VEHICLE: <strong style={{ color: '#ff007f' }}>{currentVehicleDef.displayName}</strong>
              </span>
            </div>

            <div className="hud-header-right">
              <div className="hud-panel" style={{ fontSize: 11, fontWeight: 700 }}>
                CAMERA: <span style={{ color: '#00f0ff', textTransform: 'uppercase' }}>{cameraMode}</span>
              </div>
              <div ref={driftRef} className="hud-drift-alert">
                DRIFTING
              </div>
            </div>
          </div>

          {/* Bottom HUD panels */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', width: '100%' }}>
            {/* Left panel: Nitro and Surface info */}
            <div className="hud-panel hud-left-panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span className="hud-nitro-label">NITRO</span>
              </div>
              <div className="hud-bar-container">
                <div ref={nitroBarRef} className="hud-bar-fill hud-nitro-fill" style={{ width: '100%' }}></div>
              </div>
              <div className="hud-surface-row">
                <span className="hud-surface-label">SURFACE:</span>
                <span ref={surfaceRef} className="hud-surface-value">ASPHALT</span>
              </div>
            </div>

            {/* Right panel: Speedometer & RPM */}
            <div className="hud-panel hud-speedometer-panel">
              <div className="hud-speed-row">
                <div className="hud-speed-value-container">
                  <span ref={speedRef} className="hud-speed-number">0</span>
                  <span className="hud-speed-unit">KPH</span>
                </div>
                <div className="hud-gear-container">
                  <span className="hud-gear-label">GEAR</span>
                  <span ref={gearRef} className="hud-gear-number">1</span>
                </div>
              </div>
              <div className="hud-bar-container">
                <div ref={rpmBarRef} className="hud-bar-fill hud-rpm-fill"></div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Shared controls helper panel (shown on both track and garage) */}
      <div className="hud-controls-helper">
        <span>
          <span className="hud-control-key">W</span> / <span className="hud-control-key">S</span> Drive
        </span>
        <span>
          <span className="hud-control-key">A</span> / <span className="hud-control-key">D</span> Steer
        </span>
        <span>
          <span className="hud-control-key">SPACE</span> Handbrake / Drift
        </span>
        <span>
          <span className="hud-control-key">SHIFT</span> Nitro
        </span>
        {viewMode === 'track' ? (
          <span>
            <span className="hud-control-key">R</span> Reset Car
          </span>
        ) : (
          <span style={{ color: '#ff9f1c', fontWeight: 800 }}>Turntable Mode</span>
        )}
        <span>
          <span className="hud-control-key">V</span> Swap Car
        </span>
        <span>
          <span className="hud-control-key">G</span> Toggle Garage/Track
        </span>
        <span>
          <span className="hud-control-key">C</span> Camera Mode
        </span>
      </div>
    </div>
  );
}
