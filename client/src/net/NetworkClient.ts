import Colyseus from 'colyseus.js';
import type { Room } from 'colyseus.js';
import type {
  ClientInputMessage,
  ClientCheckpointMessage,
  ServerReconciliationAck,
} from '@multi-car/shared';
import type { RaceRoomState, PlayerSchema } from './RaceRoomTypes';

export { type PlayerSchema };

export interface RemotePlayerState {
  sessionId: string;
  vehicleId: string;
  displayName: string;
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  lapsCompleted: number;
  lastCheckpointIndex: number;
  finished: boolean;
  racePosition: number;
}

export interface NetworkState {
  connected: boolean;
  sessionId: string;
  roomId: string;
  serverPhase: string;
  serverElapsedMs: number;
  remoteVehicles: Map<string, RemotePlayerState>;
}

type AckCallback = (ack: ServerReconciliationAck) => void;

const WS_URL = (import.meta as { env?: { VITE_SERVER_URL?: string } }).env?.VITE_SERVER_URL ?? 'ws://localhost:2567';

/**
 * Thin wrapper around colyseus.js. Exposes a simple imperative API that
 * App.tsx calls from event handlers — no React hooks here (framework-agnostic).
 */
export class NetworkClient {
  private client: Colyseus.Client;
  private room: Room<RaceRoomState> | null = null;

  readonly state: NetworkState = {
    connected: false,
    sessionId: '',
    roomId: '',
    serverPhase: 'lobby',
    serverElapsedMs: 0,
    remoteVehicles: new Map(),
  };

  private onStateChangeCallbacks: Array<() => void> = [];
  private onAckCallback: AckCallback | null = null;

  constructor() {
    this.client = new Colyseus.Client(WS_URL);
  }

  onStateChange(cb: () => void): () => void {
    this.onStateChangeCallbacks.push(cb);
    return () => {
      this.onStateChangeCallbacks = this.onStateChangeCallbacks.filter((c) => c !== cb);
    };
  }

  onReconciliationAck(cb: AckCallback): void {
    this.onAckCallback = cb;
  }

  async joinOrCreate(vehicleId: string, displayName: string): Promise<void> {
    const room = await this.client.joinOrCreate<RaceRoomState>('race_room', { vehicleId, displayName });
    this.attachRoom(room);
  }

  async joinById(roomId: string, vehicleId: string, displayName: string): Promise<void> {
    const room = await this.client.joinById<RaceRoomState>(roomId, { vehicleId, displayName });
    this.attachRoom(room);
  }

  sendInput(input: ClientInputMessage): void {
    this.room?.send('input', input);
  }

  sendCheckpoint(msg: ClientCheckpointMessage): void {
    this.room?.send('checkpoint', msg);
  }

  disconnect(): void {
    this.room?.leave();
    this.room = null;
    this.state.connected = false;
    this.state.remoteVehicles.clear();
    this.notify();
  }

  get roomId(): string {
    return this.room?.roomId ?? '';
  }

  private attachRoom(room: Room<RaceRoomState>): void {
    this.room = room;
    this.state.sessionId = room.sessionId;
    this.state.roomId = room.roomId;
    this.state.connected = true;

    room.state.players.onAdd((player: PlayerSchema, sessionId: string) => {
      if (sessionId === room.sessionId) return; // skip local player
      this.state.remoteVehicles.set(sessionId, snapshotPlayer(sessionId, player));
      this.notify();

      player.onChange(() => {
        if (sessionId === room.sessionId) return;
        this.state.remoteVehicles.set(sessionId, snapshotPlayer(sessionId, player));
        this.notify();
      });
    });

    room.state.players.onRemove((_player: PlayerSchema, sessionId: string) => {
      this.state.remoteVehicles.delete(sessionId);
      this.notify();
    });

    room.state.onChange(() => {
      this.state.serverPhase = room.state.phase;
      this.state.serverElapsedMs = room.state.elapsedMs;
      this.notify();
    });

    room.onMessage('ack', (ack: ServerReconciliationAck) => {
      this.onAckCallback?.(ack);
    });

    room.onLeave(() => {
      this.state.connected = false;
      this.state.remoteVehicles.clear();
      this.notify();
    });
  }

  private notify(): void {
    for (const cb of this.onStateChangeCallbacks) cb();
  }
}

function snapshotPlayer(sessionId: string, p: PlayerSchema): RemotePlayerState {
  return {
    sessionId,
    vehicleId: p.vehicleId,
    displayName: p.displayName,
    x: p.x,
    y: p.y,
    z: p.z,
    qx: p.qx,
    qy: p.qy,
    qz: p.qz,
    qw: p.qw,
    lapsCompleted: p.lapsCompleted,
    lastCheckpointIndex: p.lastCheckpointIndex,
    finished: p.finished,
    racePosition: p.racePosition,
  };
}
