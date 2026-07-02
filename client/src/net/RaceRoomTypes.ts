/**
 * Lightweight interfaces mirroring the server-side Colyseus schema shapes.
 * colyseus.js re-creates these as plain objects on the client side —
 * we only need the property names and types, not the Schema class.
 */
export interface PlayerSchema {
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
  finishTimeMs: number;
  racePosition: number;
  onChange: (cb: () => void) => void;
}

export interface RaceRoomState {
  phase: string;
  elapsedMs: number;
  phaseElapsedMs: number;
  trackId: string;
  totalLaps: number;
  players: {
    onAdd: (cb: (player: PlayerSchema, sessionId: string) => void) => void;
    onRemove: (cb: (player: PlayerSchema, sessionId: string) => void) => void;
    get: (sessionId: string) => PlayerSchema | undefined;
    forEach: (cb: (player: PlayerSchema, sessionId: string) => void) => void;
  };
  onChange: (cb: () => void) => void;
}
