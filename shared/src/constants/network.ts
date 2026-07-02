/**
 * Networking constants shared between client and server (TDD §7).
 * Changing these requires re-validating the perf budget in TDD §13.
 */

/** Server-side authoritative simulation tick rate. */
export const SERVER_TICK_HZ = 60;

/** Rate at which the server broadcasts state deltas to clients. */
export const STATE_BROADCAST_HZ = 20;

/** Maximum rate at which a client sends input messages to the server. */
export const INPUT_SEND_HZ = 60;

/** Interpolation buffer window for remote (non-local) vehicles, in ms. */
export const INTERPOLATION_BUFFER_MS = 100;

/** Grace window a disconnected client has to reconnect before losing their seat. */
export const RECONNECTION_GRACE_SEC = 20;

/** Length of generated private room codes (base32 alphabet). */
export const ROOM_CODE_LENGTH = 6;

/** Maximum players in a single race room. */
export const MAX_PLAYERS_PER_ROOM = 8;
