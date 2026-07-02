import { SERVER_TICK_HZ } from '@multi-car/shared';

export interface ServerConfig {
  port: number;
  tickRateHz: number;
  maxRoomsPerProcess: number;
}

function readIntEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === '') return fallback;
  const parsed = Number.parseInt(raw, 10);
  if (Number.isNaN(parsed)) {
    throw new Error(`Environment variable ${name} must be an integer, got "${raw}"`);
  }
  return parsed;
}

/**
 * Reads process.env once at boot into a typed config object — this is what
 * makes containerization later a packaging exercise, not a code change
 * (ARCHITECTURE.md §7).
 */
export function loadServerConfig(): ServerConfig {
  return {
    port: readIntEnv('PORT', 2567),
    tickRateHz: readIntEnv('TICK_RATE_HZ', SERVER_TICK_HZ),
    maxRoomsPerProcess: readIntEnv('MAX_ROOMS_PER_PROCESS', 200),
  };
}
