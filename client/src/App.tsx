import { Suspense, useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Stats } from '@react-three/drei';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

import { CameraRig, type CameraMode } from './scene/vehicle/CameraRig';
import { VehicleRig } from './scene/vehicle/VehicleRig';
import { EnvironmentLighting } from './scene/environment/EnvironmentLighting';
import { GarageStudioLighting } from './scene/environment/GarageStudioLighting';
import { CityTrackRenderer } from './scene/track/CityTrackRenderer';
import { CheckpointSystem, type CheckpointEvent } from './scene/track/CheckpointSystem';
import { TrackBoundaries } from './scene/track/TrackBoundaries';
import { PostProcessingStack } from './scene/effects/PostProcessingStack';
import { listVehicleDefinitions, getVehicleDefinition } from './content/vehicles/manifest';
import { getTrackDefinition } from './content/tracks/manifest';

import { KeyboardControls } from './input/KeyboardControls';
import { PredictionWorld } from './sim/PredictionWorld';

const CAMERA_MODES: CameraMode[] = ['chase', 'hood', 'bumper', 'cinematic'];
const VIEW_MODES = ['track', 'garage'] as const;
const VEHICLE_IDS = listVehicleDefinitions().map((v) => v.id);
const CITY_TRACK = getTrackDefinition('city_circuit_01');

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

interface HudRefs {
  speedRef: RefObject<HTMLSpanElement | null>;
  gearRef: RefObject<HTMLSpanElement | null>;
  rpmBarRef: RefObject<HTMLDivElement | null>;
  nitroBarRef: RefObject<HTMLDivElement | null>;
  driftRef: RefObject<HTMLDivElement | null>;
  surfaceRef: RefObject<HTMLSpanElement | null>;
  lapRef: RefObject<HTMLSpanElement | null>;
  cpRef: RefObject<HTMLDivElement | null>;
}

interface TrackSceneProps {
  vehicleId: string;
  cameraMode: CameraMode;
  predictionWorld: PredictionWorld;
  keyboard: KeyboardControls;
  hudRefs: HudRefs;
  onCheckpoint: (ev: CheckpointEvent) => void;
}

function TrackScene({
  vehicleId,
  cameraMode,
  predictionWorld,
  keyboard,
  hudRefs,
  onCheckpoint,
}: TrackSceneProps) {
  const targetRef = useRef<THREE.Object3D>(null);

  useFrame((_state, dt) => {
    try {
      const input = keyboard.getInput();

      if (keyboard.isResetRequested()) {
        predictionWorld.resetVehicle();
      }

      predictionWorld.update(input, Math.min(dt, 0.1));

      const body = predictionWorld.vehicleBody;
      if (!body || !body.isValid()) return;

      const trans = body.translation();
      const rot = body.rotation();

      if (targetRef.current) {
        targetRef.current.position.set(trans.x, trans.y, trans.z);
        targetRef.current.quaternion.set(rot.x, rot.y, rot.z, rot.w);
      }

      // HUD direct DOM writes (0% React re-render overhead)
      const simState = predictionWorld.vehicleSim.getState();
      const refs = hudRefs;

      if (refs.speedRef.current) {
        refs.speedRef.current.textContent = `${Math.round(simState.speedKph)}`;
      }
      if (refs.gearRef.current) {
        refs.gearRef.current.textContent = `${simState.gear}`;
      }
      if (refs.rpmBarRef.current) {
        const rpmPct = Math.min(100, (simState.rpm / 7500) * 100);
        refs.rpmBarRef.current.style.width = `${rpmPct}%`;
        refs.rpmBarRef.current.style.backgroundColor = simState.rpm > 6500 ? '#ff0055' : '#00f0ff';
      }
      if (refs.nitroBarRef.current) {
        const cap = predictionWorld.vehicleSim.definition.nitro.capacity;
        refs.nitroBarRef.current.style.width = `${Math.min(100, (simState.nitroRemaining / cap) * 100)}%`;
      }
      if (refs.driftRef.current) {
        refs.driftRef.current.style.opacity = simState.isDrifting ? '1' : '0';
      }
      if (refs.surfaceRef.current) {
        refs.surfaceRef.current.textContent = simState.isOnRoad ? 'ASPHALT' : 'GRASS (OFF-ROAD)';
        refs.surfaceRef.current.style.color = simState.isOnRoad ? '#57cc99' : '#e76f51';
      }
    } catch {
      // Ignore during physics cleanup transition
    }
  });

  return (
    <>
      <CityTrackRenderer />
      <TrackBoundaries track={CITY_TRACK} physics={predictionWorld} />
      <group ref={targetRef}>
        <VehicleRig vehicleId={vehicleId} sim={predictionWorld.vehicleSim} />
      </group>
      <CheckpointSystem
        track={CITY_TRACK}
        vehicleRef={targetRef as RefObject<THREE.Object3D | null>}
        onCheckpoint={onCheckpoint}
      />
      <CameraRig targetRef={targetRef} mode={cameraMode} />
    </>
  );
}

const pedestalGeometry = new THREE.CylinderGeometry(3.2, 3.4, 0.2, 48);
const pedestalMaterial = new THREE.MeshStandardMaterial({
  color: '#1a1a1e',
  roughness: 0.4,
  metalness: 0.2,
});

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
  hudRefs: HudRefs;
  onCheckpoint: (ev: CheckpointEvent) => void;
}

function Scene({ cameraMode, vehicleId, viewMode, predictionWorld, keyboard, hudRefs, onCheckpoint }: SceneProps) {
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
          onCheckpoint={onCheckpoint}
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
  const [keyboard, setKeyboard] = useState<KeyboardControls | null>(null);
  const [lapCount, setLapCount] = useState(0);
  const [cpCount, setCpCount] = useState(0);

  const cameraMode = useCameraModeCycle();
  const vehicleId = useKeyCycle('v', VEHICLE_IDS);
  const viewMode = useKeyCycle('g', VIEW_MODES);

  // HUD DOM refs
  const speedRef = useRef<HTMLSpanElement>(null);
  const gearRef = useRef<HTMLSpanElement>(null);
  const rpmBarRef = useRef<HTMLDivElement>(null);
  const nitroBarRef = useRef<HTMLDivElement>(null);
  const driftRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLSpanElement>(null);
  const lapRef = useRef<HTMLSpanElement>(null);
  const cpRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    RAPIER.init().then(() => setRapierReady(true));
    const kb = new KeyboardControls();
    setKeyboard(kb);
    return () => { kb.destroy(); };
  }, []);

  useEffect(() => {
    if (!rapierReady) return;
    const def = getVehicleDefinition(vehicleId);
    const pWorld = new PredictionWorld(def);
    setPredictionWorld(pWorld);
    return () => { pWorld.destroy(); setPredictionWorld(null); };
  }, [rapierReady, vehicleId]);

  const handleCheckpoint = useCallback((ev: CheckpointEvent) => {
    setCpCount(ev.progress.lastCheckpointOrderIndex + 1);
    if (ev.isLapComplete) {
      setLapCount(ev.progress.lapsCompleted);
      setCpCount(0);
    }
    // Flash the checkpoint HUD element
    if (cpRef.current) {
      cpRef.current.style.opacity = '1';
      setTimeout(() => { if (cpRef.current) cpRef.current.style.opacity = '0'; }, 1200);
    }
  }, []);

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
      <Canvas shadows camera={{ position: [0, 6, 14], fov: 55, near: 0.1, far: 600 }}>
        <Scene
          cameraMode={cameraMode}
          vehicleId={vehicleId}
          viewMode={viewMode}
          predictionWorld={predictionWorld}
          keyboard={keyboard!}
          hudRefs={{ speedRef, gearRef, rpmBarRef, nitroBarRef, driftRef, surfaceRef, lapRef, cpRef }}
          onCheckpoint={handleCheckpoint}
        />
        <Stats />
      </Canvas>

      {viewMode === 'track' && (
        <div className="hud-overlay">
          {/* Top panel */}
          <div className="hud-header">
            <div className="hud-panel" style={{ display: 'flex', flexDirection: 'column' }}>
              <span className="hud-brand">CITY CIRCUIT</span>
              <span className="hud-instruction-badge">
                VEHICLE: <strong style={{ color: '#ff007f' }}>{currentVehicleDef.displayName}</strong>
              </span>
            </div>

            <div className="hud-header-right">
              {/* Lap counter */}
              <div className="hud-panel" style={{ fontSize: 13, fontWeight: 700, textAlign: 'center' }}>
                LAP <span ref={lapRef} style={{ color: '#00f0ff', fontSize: 20 }}>{lapCount}</span>
                <span style={{ marginLeft: 8, color: 'rgba(255,255,255,0.4)', fontSize: 11 }}>
                  CP {cpCount}/{CITY_TRACK.checkpoints.length}
                </span>
              </div>

              <div className="hud-panel" style={{ fontSize: 11, fontWeight: 700 }}>
                CAMERA: <span style={{ color: '#00f0ff', textTransform: 'uppercase' }}>{cameraMode}</span>
              </div>
              <div ref={driftRef} className="hud-drift-alert">DRIFTING</div>
            </div>
          </div>

          {/* Checkpoint flash */}
          <div
            ref={cpRef}
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%, -50%)',
              fontSize: 32,
              fontWeight: 900,
              color: '#00f0ff',
              letterSpacing: 4,
              textShadow: '0 0 20px #00f0ff',
              opacity: 0,
              transition: 'opacity 0.15s',
              pointerEvents: 'none',
            }}
          >
            CHECKPOINT ✓
          </div>

          {/* Bottom HUD */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', width: '100%' }}>
            <div className="hud-panel hud-left-panel">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <span className="hud-nitro-label">NITRO</span>
              </div>
              <div className="hud-bar-container">
                <div ref={nitroBarRef} className="hud-bar-fill hud-nitro-fill" style={{ width: '100%' }} />
              </div>
              <div className="hud-surface-row">
                <span className="hud-surface-label">SURFACE:</span>
                <span ref={surfaceRef} className="hud-surface-value">ASPHALT</span>
              </div>
            </div>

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
                <div ref={rpmBarRef} className="hud-bar-fill hud-rpm-fill" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Controls helper */}
      <div className="hud-controls-helper">
        <span><span className="hud-control-key">W</span>/<span className="hud-control-key">S</span> Drive</span>
        <span><span className="hud-control-key">A</span>/<span className="hud-control-key">D</span> Steer</span>
        <span><span className="hud-control-key">SPACE</span> Drift</span>
        <span><span className="hud-control-key">SHIFT</span> Nitro</span>
        {viewMode === 'track' ? (
          <span><span className="hud-control-key">R</span> Reset</span>
        ) : (
          <span style={{ color: '#ff9f1c', fontWeight: 800 }}>Turntable</span>
        )}
        <span><span className="hud-control-key">V</span> Swap Car</span>
        <span><span className="hud-control-key">G</span> Garage</span>
        <span><span className="hud-control-key">C</span> Camera</span>
      </div>
    </div>
  );
}
