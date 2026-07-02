/**
 * Typed client<->server message contracts (TDD §7.3/§7.5). Both packages
 * import these directly instead of duplicating shapes — a change here is
 * a single source of truth for the wire protocol.
 */

/** Sent client -> server at up to INPUT_SEND_HZ, sequence-numbered for reconciliation. */
export interface ClientInputMessage {
  sequence: number;
  clientTimestampMs: number;
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1..1
  handbrake: boolean;
  nitro: boolean;
}

/** Sent server -> client so the client can discard acknowledged predicted inputs. */
export interface ServerReconciliationAck {
  lastProcessedSequence: number;
  serverTimestampMs: number;
}

export interface RoomCreateOptions {
  trackId: string;
  modeId: string;
  isPrivate: boolean;
  maxPlayers: number;
}

export interface RoomJoinByCodeOptions {
  code: string;
}

export interface RoomJoinMatchmakingOptions {
  modeId: string;
  trackId?: string;
}

export type RacePhase = 'lobby' | 'countdown' | 'racing' | 'results';
