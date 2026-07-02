import type { TrackDefinition } from '../schemas/track.schema';
import type { VehicleDefinition } from '../schemas/vehicle.schema';

export interface RacePlayerState {
  playerId: string;
  vehicleId: string;
  teamId?: string;
  lapsCompleted: number;
  lastCheckpointOrderIndex: number;
  finished: boolean;
  finishTimeMs?: number;
  eliminated?: boolean;
  nitroRemaining: number;
}

/**
 * Mutable race state passed to every RuleSet hook. Owned and stepped by
 * RaceRoom (server) — see ARCHITECTURE.md §8. A RuleSet reads and mutates
 * this context but never owns the physics tick or connection lifecycle.
 */
export interface RaceContext {
  track: TrackDefinition;
  vehicles: Record<string, VehicleDefinition>;
  players: Record<string, RacePlayerState>;
  elapsedMs: number;
  totalLaps: number;
}

export interface StandingEntry {
  playerId: string;
  position: number;
  lapsCompleted: number;
  finished: boolean;
}

export interface HudModuleConfig {
  showEliminationTimer?: boolean;
  showTeamPosition?: boolean;
  showNitroFocus?: boolean;
}

/**
 * Contract every game mode implements (TDD §8). RaceRoom is mode-agnostic
 * and delegates all mode-specific behavior here — adding a mode means
 * implementing this interface and registering it (see modeRegistry.ts),
 * never branching the core race loop.
 */
export interface RuleSet {
  readonly id: string;
  readonly hudConfig: HudModuleConfig;

  onRaceStart(ctx: RaceContext): void;
  onCheckpoint(ctx: RaceContext, playerId: string, checkpointId: string): void;
  onTick(ctx: RaceContext, dtMs: number): void;
  computeStandings(ctx: RaceContext): StandingEntry[];
  checkWinCondition(ctx: RaceContext): boolean;
}
