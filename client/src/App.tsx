import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Stats } from '@react-three/drei';
import * as THREE from 'three';
import RAPIER from '@dimforge/rapier3d-compat';

import { CameraRig, type CameraMode } from './scene/vehicle/CameraRig';
import { VehicleRig } from './scene/vehicle/VehicleRig';
import { RemoteVehicleRig } from './scene/vehicle/RemoteVehicleRig';
import { GarageStudioLighting } from './scene/environment/GarageStudioLighting';
import { VehicleEffects } from './scene/effects/VehicleEffects';
import { WeatherSystem, type WeatherType } from './scene/effects/WeatherSystem';
import { DayNightCycle } from './scene/effects/DayNightCycle';
import { Environment } from '@react-three/drei';
import { CityTrackRenderer } from './scene/track/CityTrackRenderer';
import { CheckpointSystem, type CheckpointEvent } from './scene/track/CheckpointSystem';
import { TrackBoundaries } from './scene/track/TrackBoundaries';
import { PostProcessingStack } from './scene/effects/PostProcessingStack';
import { PerformanceBudget } from './scene/effects/PerformanceBudget';
import { listVehicleDefinitions, getVehicleDefinition } from './content/vehicles/manifest';
import { getTrackDefinition } from './content/tracks/manifest';
import { GarageScreen } from './garage/GarageScreen';
import { ProfileScreen, XpToast } from './garage/ProfileScreen';
import { PlayerProfileStore } from './garage/PlayerProfileStore';
import type { RaceResultDelta } from '@multi-car/shared';
import { RaceManager, formatRaceTime, type RacePhase, type RaceManagerState } from './race/RaceManager';
import { useNetwork } from './net/useNetwork';
import type { RemotePlayerState } from './net/NetworkClient';
import type { ClientInputMessage, ServerReconciliationAck } from '@multi-car/shared';

import { KeyboardControls } from './input/KeyboardControls';
import { PredictionWorld } from './sim/PredictionWorld';
import { BotFleet, type BotState } from './ai/BotFleet';
import { BotVehicleRig } from './ai/BotVehicleRig';
import { useAudioInit, useAudioManager } from './audio/useAudio';
import { AudioSettingsPanel } from './audio/AudioSettingsPanel';
import { ControlsSettingsPanel } from './input/ControlsSettingsPanel';

const CAMERA_MODES: CameraMode[] = ['chase', 'hood', 'bumper', 'cinematic'];
const WEATHER_MODES: WeatherType[] = ['clear', 'rain', 'snow'];
const VIEW_MODES = ['track', 'garage'] as const;
const VEHICLE_IDS = listVehicleDefinitions().map((v) => v.id);
const CITY_TRACK = getTrackDefinition('city_circuit_01');
const TOTAL_LAPS = 3;
const PLAYER_ID = 'player';

/** If server and predicted positions differ more than this (m), snap to server. */
const RECONCILIATION_SNAP_THRESHOLD = 3.0;

const BLOCKED_INPUT: ClientInputMessage = {
  sequence: 0,
  clientTimestampMs: 0,
  throttle: 0,
  brake: 0,
  steer: 0,
  handbrake: false,
  nitro: false,
};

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

function useKeyCycle<T extends string>(key: string, values: readonly T[]): [T, (value: T) => void] {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== key.toLowerCase()) return;
      setIndex((prev) => (prev + 1) % values.length);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [key, values.length]);
  const setValue = useCallback((value: T) => {
    const idx = values.indexOf(value);
    if (idx !== -1) setIndex(idx);
  }, [values]);
  return [values[index]!, setValue];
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
  timerRef: RefObject<HTMLSpanElement | null>;
  positionRef: RefObject<HTMLSpanElement | null>;
}

interface TrackSceneProps {
  vehicleId: string;
  paintHex?: string;
  cameraMode: CameraMode;
  predictionWorld: PredictionWorld;
  keyboard: KeyboardControls;
  hudRefs: HudRefs;
  onCheckpoint: (ev: CheckpointEvent) => void;
  onRacePhaseChange: (state: RaceManagerState) => void;
  remoteVehicles: RemotePlayerState[];
  botStates: BotState[];
  botFleetRef: React.RefObject<BotFleet | null>;
  networkClientRef: React.RefObject<import('./net/NetworkClient').NetworkClient | null>;
  inputSeqRef: React.RefObject<number>;
  pendingAck: ServerReconciliationAck | null;
}

function TrackScene({
  vehicleId,
  paintHex,
  cameraMode,
  predictionWorld,
  keyboard,
  hudRefs,
  onCheckpoint,
  onRacePhaseChange,
  remoteVehicles,
  botStates,
  botFleetRef,
  networkClientRef,
  inputSeqRef,
  pendingAck,
}: TrackSceneProps) {
  const targetRef = useRef<THREE.Object3D>(null);
  const vehicleDef = useMemo(() => getVehicleDefinition(vehicleId), [vehicleId]);
  const audio = useAudioManager();
  const prevPhaseForAudioRef = useRef<RacePhase>('lobby');

  const raceManagerRef = useRef<RaceManager | null>(null);
  const prevRacePhaseRef = useRef<RacePhase>('lobby');

  useEffect(() => {
    raceManagerRef.current = null;
    prevRacePhaseRef.current = 'lobby';
  }, [vehicleDef]);

  // Process pending reconciliation ack from server
  useEffect(() => {
    if (!pendingAck || !predictionWorld.vehicleBody?.isValid()) return;
    const body = predictionWorld.vehicleBody;
    const pos = body.translation();
    const dx = pos.x - pendingAck.x;
    const dz = pos.z - pendingAck.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    if (dist > RECONCILIATION_SNAP_THRESHOLD) {
      body.setTranslation({ x: pendingAck.x, y: pendingAck.y, z: pendingAck.z }, true);
      body.setRotation({ x: pendingAck.qx, y: pendingAck.qy, z: pendingAck.qz, w: pendingAck.qw }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
  }, [pendingAck, predictionWorld]);

  const handleCheckpoint = useCallback(
    (ev: CheckpointEvent) => {
      raceManagerRef.current?.onCheckpoint(ev, PLAYER_ID);
      networkClientRef.current?.sendCheckpoint({
        checkpointId: ev.checkpoint.id,
        lastCheckpointOrderIndex: ev.progress.lastCheckpointOrderIndex,
        lapsCompleted: ev.progress.lapsCompleted,
      });
      if (ev.isLapComplete) { audio.playLapComplete(); } else { audio.playCheckpoint(); }
      onCheckpoint(ev);
    },
    [onCheckpoint, networkClientRef, audio],
  );

  useFrame((_state, dt) => {
    try {
      if (!raceManagerRef.current) {
        raceManagerRef.current = new RaceManager(CITY_TRACK, vehicleDef, PLAYER_ID, TOTAL_LAPS);
      }
      const raceManager = raceManagerRef.current;
      const isBlocked = raceManager.isInputBlocked;
      const rawInput = isBlocked ? BLOCKED_INPUT : keyboard.getInput();

      const input: ClientInputMessage = {
        ...rawInput,
        sequence: inputSeqRef.current++,
        clientTimestampMs: Date.now(),
      };

      if (!isBlocked && keyboard.isResetRequested()) {
        predictionWorld.resetVehicle();
      }

      predictionWorld.update(input, Math.min(dt, 0.1));

      // Send input to server (if online)
      if (!isBlocked) {
        networkClientRef.current?.sendInput(input);
      }

      const body = predictionWorld.vehicleBody;
      if (!body || !body.isValid()) return;

      const trans = body.translation();
      const rot = body.rotation();

      if (targetRef.current) {
        targetRef.current.position.set(trans.x, trans.y, trans.z);
        targetRef.current.quaternion.set(rot.x, rot.y, rot.z, rot.w);
      }

      // Tick bot fleet (only during racing)
      if (botFleetRef.current && !isBlocked) {
        botFleetRef.current.setPlayerPosition(trans.x, trans.y, trans.z);
        botFleetRef.current.tick(dt * 1000);
      }

      // Race manager tick
      const raceState = raceManager.tick(dt * 1000);
      if (raceState.phase !== prevRacePhaseRef.current) {
        const prev = prevRacePhaseRef.current;
        prevRacePhaseRef.current = raceState.phase;
        onRacePhaseChange(raceState);

        // Audio cues for race phase transitions
        if (raceState.phase === 'countdown') { audio.duckMusic(0.05, 4000); }
        if (prev === 'countdown' && raceState.phase === 'racing') { audio.playGo(); }
        if (raceState.phase === 'results') { audio.playLapComplete(); }
      }

      // Countdown beat (3, 2, 1)
      if (raceState.phase === 'countdown' && raceState.phase !== prevPhaseForAudioRef.current) {
        prevPhaseForAudioRef.current = raceState.phase;
        const beats = [3000, 2000, 1000];
        beats.forEach((delay, i) => setTimeout(() => audio.playCountdown(3 - i), delay));
      }

      // HUD direct DOM writes (0% React re-render overhead)
      const simState = predictionWorld.vehicleSim.getState();

      if (hudRefs.speedRef.current) {
        hudRefs.speedRef.current.textContent = `${Math.round(simState.speedKph)}`;
      }
      if (hudRefs.gearRef.current) {
        hudRefs.gearRef.current.textContent = `${simState.gear}`;
      }
      if (hudRefs.rpmBarRef.current) {
        const rpmPct = Math.min(100, (simState.rpm / 7500) * 100);
        hudRefs.rpmBarRef.current.style.width = `${rpmPct}%`;
        hudRefs.rpmBarRef.current.style.backgroundColor = simState.rpm > 6500 ? '#ff0055' : '#00f0ff';
      }
      if (hudRefs.nitroBarRef.current) {
        const cap = predictionWorld.vehicleSim.definition.nitro.capacity;
        hudRefs.nitroBarRef.current.style.width = `${Math.min(100, (simState.nitroRemaining / cap) * 100)}%`;
      }
      if (hudRefs.driftRef.current) {
        hudRefs.driftRef.current.style.opacity = simState.isDrifting ? '1' : '0';
      }
      if (hudRefs.surfaceRef.current) {
        // Colorblind-safe: shape indicator (■/▲) + text, not color alone
        hudRefs.surfaceRef.current.textContent = simState.isOnRoad ? '■ ASPHALT' : '▲ OFF-ROAD';
        hudRefs.surfaceRef.current.style.color = simState.isOnRoad ? '#57cc99' : '#e76f51';
      }
      if (hudRefs.timerRef.current) {
        hudRefs.timerRef.current.textContent = formatRaceTime(raceState.elapsedMs);
      }

      // Audio: engine, tire, nitro
      const nitroActive = simState.nitroRemaining < predictionWorld.vehicleSim.definition.nitro.capacity * 0.999
        && simState.speedKph > 30;
      audio.updateVehicle(simState.rpm, simState.isDrifting, nitroActive, simState.speedKph);

      // Audio: listener follows vehicle
      const yaw = 2 * Math.atan2(rot.y, rot.w);
      audio.updateListenerPosition(trans.x, trans.y, trans.z, Math.sin(yaw), Math.cos(yaw));

      // Audio: remote vehicles positional
      remoteVehicles.forEach((rv) => {
        audio.updateRemoteVehicle(rv.sessionId, 3000, rv.x, rv.y ?? 0, rv.z);
      });
    } catch {
      // Ignore during physics cleanup transition
    }
  });

  return (
    <>
      <CityTrackRenderer />
      <TrackBoundaries track={CITY_TRACK} physics={predictionWorld} />
      <group ref={targetRef}>
        <VehicleRig vehicleId={vehicleId} sim={predictionWorld.vehicleSim} paintHex={paintHex} />
        <VehicleEffects sim={predictionWorld.vehicleSim} vehicleBody={predictionWorld.vehicleBody} />
      </group>
      <CheckpointSystem
        track={CITY_TRACK}
        vehicleRef={targetRef as RefObject<THREE.Object3D | null>}
        onCheckpoint={handleCheckpoint}
      />
      {/* Remote (networked) players */}
      {remoteVehicles.map((rv) => (
        <RemoteVehicleRig key={rv.sessionId} state={rv} />
      ))}
      {/* AI bots */}
      {botStates.map((bs) => (
        <BotVehicleRig key={bs.id} state={bs} />
      ))}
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

function GarageScene({ vehicleId, paintHex }: { vehicleId: string; paintHex?: string }) {
  const targetRef = useRef<THREE.Object3D>(null);
  return (
    <>
      <mesh geometry={pedestalGeometry} material={pedestalMaterial} position={[0, -0.1, 0]} receiveShadow />
      <group ref={targetRef} position={[0, 0.4, 0]}>
        <VehicleRig vehicleId={vehicleId} paintHex={paintHex} />
      </group>
      <CameraRig targetRef={targetRef} mode="cinematic" />
    </>
  );
}

interface SceneProps {
  cameraMode: CameraMode;
  vehicleId: string;
  paintHex?: string;
  viewMode: 'track' | 'garage';
  weatherMode: WeatherType;
  predictionWorld: PredictionWorld | null;
  keyboard: KeyboardControls;
  hudRefs: HudRefs;
  onCheckpoint: (ev: CheckpointEvent) => void;
  onRacePhaseChange: (state: RaceManagerState) => void;
  remoteVehicles: RemotePlayerState[];
  botStates: BotState[];
  botFleetRef: React.RefObject<BotFleet | null>;
  networkClientRef: React.RefObject<import('./net/NetworkClient').NetworkClient | null>;
  inputSeqRef: React.RefObject<number>;
  pendingAck: ServerReconciliationAck | null;
  showPerfBudget: boolean;
}

function Scene({
  cameraMode, vehicleId, paintHex, viewMode, weatherMode, predictionWorld, keyboard, hudRefs,
  onCheckpoint, onRacePhaseChange, remoteVehicles, botStates, botFleetRef, networkClientRef, inputSeqRef, pendingAck,
  showPerfBudget,
}: SceneProps) {
  return (
    <>
      <Suspense fallback={null}>
        {viewMode === 'garage' ? (
          <GarageStudioLighting />
        ) : (
          <>
            <Environment preset="sunset" />
            <DayNightCycle />
            <WeatherSystem weather={weatherMode} />
          </>
        )}
      </Suspense>
      {viewMode === 'track' && predictionWorld && keyboard ? (
        <TrackScene
          vehicleId={vehicleId}
          paintHex={paintHex}
          cameraMode={cameraMode}
          predictionWorld={predictionWorld}
          keyboard={keyboard}
          hudRefs={hudRefs}
          onCheckpoint={onCheckpoint}
          onRacePhaseChange={onRacePhaseChange}
          remoteVehicles={remoteVehicles}
          botStates={botStates}
          botFleetRef={botFleetRef}
          networkClientRef={networkClientRef}
          inputSeqRef={inputSeqRef}
          pendingAck={pendingAck}
        />
      ) : (
        <GarageScene vehicleId={vehicleId} paintHex={paintHex} />
      )}
      <PostProcessingStack />
      <PerformanceBudget visible={showPerfBudget} />
    </>
  );
}

// ─── Race Overlays ────────────────────────────────────────────────────────────

function LobbyOverlay({ vehicleName }: { vehicleName: string }) {
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', background: 'rgba(0,0,0,0.55)' }}>
      <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 4, color: 'rgba(255,255,255,0.5)', marginBottom: 12 }}>
        {vehicleName.toUpperCase()} · {TOTAL_LAPS} LAPS · CITY CIRCUIT
      </div>
      <div style={{ fontSize: 52, fontWeight: 900, letterSpacing: 8, color: '#ffffff', textShadow: '0 0 40px rgba(0,240,255,0.6)' }}>
        GET READY
      </div>
    </div>
  );
}

function CountdownOverlay() {
  const [step, setStep] = useState(3);
  useEffect(() => {
    const id1 = setTimeout(() => setStep(2), 1000);
    const id2 = setTimeout(() => setStep(1), 2000);
    return () => { clearTimeout(id1); clearTimeout(id2); };
  }, []);
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
      <div key={step} style={{ fontSize: 160, fontWeight: 900, color: step === 1 ? '#ff3300' : step === 2 ? '#ff9900' : '#00f0ff', textShadow: '0 0 80px currentColor', animation: 'countdown-pop 0.9s ease-out forwards', lineHeight: 1 }}>
        {step}
      </div>
    </div>
  );
}

function GoOverlay() {
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none' }}>
      <div style={{ fontSize: 120, fontWeight: 900, color: '#00ff88', textShadow: '0 0 80px #00ff88', animation: 'go-flash 0.9s ease-out forwards', lineHeight: 1 }}>GO!</div>
    </div>
  );
}

function ResultsOverlay({ elapsedMs, onRestart }: { elapsedMs: number; onRestart: () => void }) {
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.75)', pointerEvents: 'auto' }}>
      <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 5, color: '#00f0ff', marginBottom: 8 }}>RACE COMPLETE</div>
      <div style={{ fontSize: 64, fontWeight: 900, letterSpacing: 6, color: '#ffffff', textShadow: '0 0 40px rgba(0,240,255,0.5)', marginBottom: 16 }}>FINISHED!</div>
      <div style={{ padding: '20px 40px', background: 'rgba(0,0,0,0.5)', border: '1px solid rgba(0,240,255,0.2)', marginBottom: 32, textAlign: 'center' }}>
        <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 3, color: 'rgba(255,255,255,0.4)' }}>RACE TIME</div>
        <div style={{ fontSize: 44, fontWeight: 900, color: '#00f0ff', fontVariantNumeric: 'tabular-nums' }}>{formatRaceTime(elapsedMs)}</div>
        <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)', marginTop: 4 }}>{TOTAL_LAPS} LAPS · CITY CIRCUIT</div>
      </div>
      <button onClick={onRestart} style={{ padding: '12px 32px', fontSize: 13, fontWeight: 800, letterSpacing: 3, color: '#000', background: '#00f0ff', border: 'none', cursor: 'pointer', textTransform: 'uppercase' }}>
        RACE AGAIN
      </button>
    </div>
  );
}

// ─── Network Panel ────────────────────────────────────────────────────────────

interface NetworkPanelProps {
  mode: string;
  roomId: string;
  error: string;
  vehicleId: string;
  onJoinOrCreate: (vehicleId: string, name: string) => void;
  onJoinById: (id: string, vehicleId: string, name: string) => void;
  onDisconnect: () => void;
}

function NetworkPanel({ mode, roomId, error, vehicleId, onJoinOrCreate, onJoinById, onDisconnect }: NetworkPanelProps) {
  const [codeInput, setCodeInput] = useState('');
  const [displayName] = useState(() => `Driver${Math.floor(Math.random() * 1000)}`);

  if (mode === 'online') {
    return (
      <div className="hud-panel" style={{ display: 'flex', gap: 10, alignItems: 'center', fontSize: 11, fontWeight: 700 }}>
        <span style={{ color: '#00ff88' }}>● ONLINE</span>
        <span style={{ color: 'rgba(255,255,255,0.5)', letterSpacing: 2 }}>ROOM: {roomId}</span>
        <button onClick={onDisconnect} style={{ background: 'rgba(255,0,0,0.3)', border: '1px solid #ff4444', color: '#ff4444', padding: '3px 8px', cursor: 'pointer', fontSize: 10, fontWeight: 800 }}>DISCONNECT</button>
      </div>
    );
  }

  return (
    <div className="hud-panel" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
      <span style={{ fontSize: 11, fontWeight: 700, color: 'rgba(255,255,255,0.5)' }}>
        {mode === 'connecting' ? '● CONNECTING...' : mode === 'error' ? `⚠ ${error}` : '○ OFFLINE'}
      </span>
      {mode !== 'connecting' && (
        <>
          <button onClick={() => onJoinOrCreate(vehicleId, displayName)} style={{ background: 'rgba(0,240,255,0.15)', border: '1px solid rgba(0,240,255,0.4)', color: '#00f0ff', padding: '4px 10px', cursor: 'pointer', fontSize: 10, fontWeight: 800 }}>
            QUICK JOIN
          </button>
          <input value={codeInput} onChange={(e) => setCodeInput(e.target.value.toUpperCase())} placeholder="ROOM CODE" maxLength={8}
            style={{ width: 80, background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.2)', color: '#fff', padding: '4px 6px', fontSize: 10, fontWeight: 700, letterSpacing: 2, textTransform: 'uppercase' }} />
          <button onClick={() => codeInput && onJoinById(codeInput, vehicleId, displayName)} style={{ background: 'rgba(255,255,255,0.1)', border: '1px solid rgba(255,255,255,0.3)', color: '#fff', padding: '4px 8px', cursor: 'pointer', fontSize: 10, fontWeight: 700 }}>
            JOIN
          </button>
        </>
      )}
    </div>
  );
}

// ─── App ──────────────────────────────────────────────────────────────────────

export default function App() {
  const [rapierReady, setRapierReady] = useState(false);
  const [predictionWorld, setPredictionWorld] = useState<PredictionWorld | null>(null);
  const [keyboard, setKeyboard] = useState<KeyboardControls | null>(null);
  const [lapCount, setLapCount] = useState(0);
  const [cpCount, setCpCount] = useState(0);
  const [racePhase, setRacePhase] = useState<RacePhase>('lobby');
  const [showGo, setShowGo] = useState(false);
  const [raceElapsedMs, setRaceElapsedMs] = useState(0);
  const [raceKey, setRaceKey] = useState(0);
  const [pendingAck, setPendingAck] = useState<ServerReconciliationAck | null>(null);
  const [, profileVersion] = useState(0);
  const [botStates, setBotStates] = useState<BotState[]>([]);
  const botFleetRef = useRef<BotFleet | null>(null);
  const [xpDelta, setXpDelta] = useState<RaceResultDelta | null>(null);
  const [showProfile, setShowProfile] = useState(false);
  const [showAudioSettings, setShowAudioSettings] = useState(false);
  const [showPerfBudget, setShowPerfBudget] = useState(false);
  const [showControlsSettings, setShowControlsSettings] = useState(false);
  const raceStartTimeRef = useRef<number | null>(null);

  useAudioInit();

  const inputSeqRef = useRef(0);

  const cameraMode = useCameraModeCycle();
  const [vehicleId, setVehicleId] = useKeyCycle('v', VEHICLE_IDS);
  const [viewMode] = useKeyCycle('g', VIEW_MODES);
  const [weatherMode] = useKeyCycle('F5', WEATHER_MODES);

  // Re-render when profile (paint) changes
  useEffect(() => PlayerProfileStore.subscribe(() => profileVersion((n) => n + 1)), []);

  // P key toggles profile screen; M key toggles audio settings; F7 toggles perf monitor
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'p' || e.key === 'P') setShowProfile((v) => !v);
      if (e.key === 'm' || e.key === 'M') setShowAudioSettings((v) => !v);
      if (e.key === 'k' || e.key === 'K') setShowControlsSettings((v) => !v);
      if (e.key === 'F7') setShowPerfBudget((v) => !v);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const currentPaintHex = PlayerProfileStore.getCustomization(vehicleId).paint;

  const handleAck = useCallback((ack: ServerReconciliationAck) => {
    setPendingAck(ack);
  }, []);

  const {
    mode: netMode,
    roomId,
    error: netError,
    remoteVehicles,
    clientRef: networkClientRef,
    joinOrCreate,
    joinById,
    disconnect,
  } = useNetwork(handleAck);

  // HUD DOM refs
  const speedRef = useRef<HTMLSpanElement>(null);
  const gearRef = useRef<HTMLSpanElement>(null);
  const rpmBarRef = useRef<HTMLDivElement>(null);
  const nitroBarRef = useRef<HTMLDivElement>(null);
  const driftRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLSpanElement>(null);
  const lapRef = useRef<HTMLSpanElement>(null);
  const cpRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<HTMLSpanElement>(null);
  const positionRef = useRef<HTMLSpanElement>(null);

  const hudRefs: HudRefs = { speedRef, gearRef, rpmBarRef, nitroBarRef, driftRef, surfaceRef, lapRef, cpRef, timerRef, positionRef };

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
  }, [rapierReady, vehicleId, raceKey]);

  // Create bot fleet whenever rapier is ready (shared vehicle defs)
  useEffect(() => {
    if (!rapierReady) return;
    const allDefs = listVehicleDefinitions();
    const defMap = new Map(allDefs.map((d) => [d.id, d]));
    const fleet = new BotFleet(7, defMap);
    botFleetRef.current = fleet;

    // Poll bot states at 20Hz for React rendering
    const interval = setInterval(() => {
      setBotStates(fleet.getStates());
    }, 50);

    return () => {
      clearInterval(interval);
      fleet.destroy();
      botFleetRef.current = null;
      setBotStates([]);
    };
  }, [rapierReady, raceKey]);

  useEffect(() => {
    setLapCount(0);
    setCpCount(0);
    setRacePhase('lobby');
    setShowGo(false);
    setRaceElapsedMs(0);
    inputSeqRef.current = 0;
    if (timerRef.current) timerRef.current.textContent = '00:00.00';
  }, [raceKey]);

  const handleCheckpoint = useCallback((ev: CheckpointEvent) => {
    setCpCount(ev.progress.lastCheckpointOrderIndex + 1);
    if (ev.isLapComplete) {
      setLapCount(ev.progress.lapsCompleted);
      setCpCount(0);
    }
    if (cpRef.current) {
      cpRef.current.style.opacity = '1';
      setTimeout(() => { if (cpRef.current) cpRef.current.style.opacity = '0'; }, 1200);
    }
    if (lapRef.current && ev.isLapComplete) {
      lapRef.current.textContent = `${ev.progress.lapsCompleted}`;
    }
  }, []);

  const handleRacePhaseChange = useCallback((state: RaceManagerState) => {
    setRacePhase(state.phase);
    if (state.phase === 'racing') {
      setShowGo(true);
      raceStartTimeRef.current = Date.now();
      setTimeout(() => setShowGo(false), 900);
    }
    if (state.phase === 'results') {
      setRaceElapsedMs(state.elapsedMs);
      const playTimeMs = raceStartTimeRef.current ? Date.now() - raceStartTimeRef.current : state.elapsedMs;
      const delta = PlayerProfileStore.applyRaceResult({
        vehicleId,
        trackId: 'city_circuit_01',
        finishTimeMs: state.elapsedMs,
        totalLaps: TOTAL_LAPS,
        position: 1,
        totalPlayers: 8,
        playTimeMs,
      });
      setXpDelta(delta);
    }
  }, [vehicleId]);

  const handleRestart = useCallback(() => {
    setRaceKey((k) => k + 1);
  }, []);

  if (!rapierReady) {
    return (
      <div className="loading-overlay">
        <div className="loading-brand">MULTI-CAR</div>
        <div className="loading-spinner"></div>
        <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.4)', letterSpacing: 1.5 }}>LOADING PHYSICS ENGINE...</div>
      </div>
    );
  }

  const currentVehicleDef = getVehicleDefinition(vehicleId);

  return (
    <div style={{ width: '100%', height: '100%', position: 'relative' }}>
      <style>{`
        @keyframes countdown-pop {
          0% { opacity: 0; transform: scale(2); }
          15% { opacity: 1; transform: scale(0.9); }
          85% { opacity: 1; transform: scale(1); }
          100% { opacity: 0; transform: scale(0.8); }
        }
        @keyframes go-flash {
          0% { opacity: 0; transform: scale(0.5); }
          20% { opacity: 1; transform: scale(1.15); }
          80% { opacity: 1; transform: scale(1); }
          100% { opacity: 0; }
        }
      `}</style>

      <Canvas shadows camera={{ position: [0, 6, 14], fov: 55, near: 0.1, far: 600 }}>
        <Scene
          cameraMode={cameraMode}
          vehicleId={vehicleId}
          paintHex={currentPaintHex}
          viewMode={viewMode}
          weatherMode={weatherMode}
          predictionWorld={predictionWorld}
          keyboard={keyboard!}
          hudRefs={hudRefs}
          onCheckpoint={handleCheckpoint}
          onRacePhaseChange={handleRacePhaseChange}
          remoteVehicles={remoteVehicles}
          botStates={botStates}
          botFleetRef={botFleetRef}
          networkClientRef={networkClientRef}
          inputSeqRef={inputSeqRef}
          pendingAck={pendingAck}
          showPerfBudget={showPerfBudget}
        />
        <Stats />
      </Canvas>

      {/* Garage UI overlay (rendered over the Canvas garage scene) */}
      {viewMode === 'garage' && (
        <GarageScreen
          vehicles={listVehicleDefinitions()}
          selectedVehicleId={vehicleId}
          onSelectVehicle={setVehicleId}
          onClose={() => {
            // G key toggles back to track — no programmatic close needed
          }}
        />
      )}

      {/* Profile screen (P key) */}
      {showProfile && <ProfileScreen onClose={() => setShowProfile(false)} />}

      {/* Audio settings (M key) */}
      {showAudioSettings && <AudioSettingsPanel onClose={() => setShowAudioSettings(false)} />}

      {/* Controls settings (K key) */}
      {showControlsSettings && <ControlsSettingsPanel onClose={() => setShowControlsSettings(false)} />}

      {/* XP award toast after race finish */}
      {xpDelta && !showProfile && (
        <XpToast delta={xpDelta} onDone={() => setXpDelta(null)} />
      )}

      {/* Race phase overlays */}
      {!showProfile && viewMode === 'track' && racePhase === 'lobby' && <LobbyOverlay vehicleName={currentVehicleDef.displayName} />}
      {!showProfile && viewMode === 'track' && racePhase === 'countdown' && <CountdownOverlay key={raceKey} />}
      {!showProfile && viewMode === 'track' && showGo && <GoOverlay />}
      {!showProfile && viewMode === 'track' && racePhase === 'results' && <ResultsOverlay elapsedMs={raceElapsedMs} onRestart={handleRestart} />}

      {/* Main race HUD */}
      {viewMode === 'track' && racePhase === 'racing' && (
        <div className="hud-overlay">
          <div className="hud-header">
            <div className="hud-panel" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <span className="hud-brand">CITY CIRCUIT</span>
              <span className="hud-instruction-badge">
                VEHICLE: <strong style={{ color: '#ff007f' }}>{currentVehicleDef.displayName}</strong>
              </span>
              <NetworkPanel
                mode={netMode}
                roomId={roomId}
                error={netError}
                vehicleId={vehicleId}
                onJoinOrCreate={joinOrCreate}
                onJoinById={joinById}
                onDisconnect={disconnect}
              />
            </div>

            <div className="hud-header-right">
              <div className="hud-panel" style={{ fontSize: 13, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                <span ref={timerRef} style={{ color: '#00f0ff', fontSize: 20, letterSpacing: 2 }}>00:00.00</span>
              </div>
              <div className="hud-panel" style={{ fontSize: 13, fontWeight: 700, textAlign: 'center' }}>
                LAP&nbsp;<span ref={lapRef} style={{ color: '#00f0ff', fontSize: 20 }}>{lapCount}</span>
                <span style={{ color: 'rgba(255,255,255,0.35)', fontSize: 11 }}>/{TOTAL_LAPS}</span>
                <span style={{ marginLeft: 10, color: 'rgba(255,255,255,0.4)', fontSize: 11 }}>CP {cpCount}/{CITY_TRACK.checkpoints.length}</span>
              </div>
              {remoteVehicles.length > 0 && (
                <div className="hud-panel" style={{ fontSize: 11, fontWeight: 700, color: '#00ff88' }}>
                  {remoteVehicles.length + 1} PLAYERS ONLINE
                </div>
              )}
              <div className="hud-panel" style={{ fontSize: 11, fontWeight: 700 }}>
                CAMERA: <span style={{ color: '#00f0ff', textTransform: 'uppercase' }}>{cameraMode}</span>
              </div>
              <div ref={driftRef} className="hud-drift-alert">DRIFTING</div>
            </div>
          </div>

          <div ref={cpRef} style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', fontSize: 32, fontWeight: 900, color: '#00f0ff', letterSpacing: 4, textShadow: '0 0 20px #00f0ff', opacity: 0, transition: 'opacity 0.15s', pointerEvents: 'none' }}>
            CHECKPOINT ✓
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', width: '100%' }}>
            <div className="hud-panel hud-left-panel">
              <span className="hud-nitro-label">NITRO</span>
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

      {racePhase !== 'results' && (
        <div className="hud-controls-helper">
          <span><span className="hud-control-key">W</span>/<span className="hud-control-key">S</span> Drive</span>
          <span><span className="hud-control-key">A</span>/<span className="hud-control-key">D</span> Steer</span>
          <span><span className="hud-control-key">SPACE</span> Drift</span>
          <span><span className="hud-control-key">SHIFT</span> Nitro</span>
          {viewMode === 'track' ? <span><span className="hud-control-key">R</span> Reset</span> : <span style={{ color: '#ff9f1c', fontWeight: 800 }}>Turntable</span>}
          <span><span className="hud-control-key">V</span> Swap Car</span>
          <span><span className="hud-control-key">G</span> Garage</span>
          <span><span className="hud-control-key">P</span> Profile</span>
          <span><span className="hud-control-key">C</span> Camera</span>
        </div>
      )}
    </div>
  );
}
