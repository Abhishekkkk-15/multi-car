import {
  ClassicRaceRuleSet,
  type RaceContext,
  type RacePlayerState,
  type StandingEntry,
} from '@multi-car/shared';
import type { TrackDefinition } from '@multi-car/shared';
import type { VehicleDefinition } from '@multi-car/shared';
import type { CheckpointEvent } from '../scene/track/CheckpointSystem';

export type RacePhase = 'lobby' | 'countdown' | 'racing' | 'results';

export interface RaceManagerState {
  phase: RacePhase;
  phaseElapsedMs: number;
  elapsedMs: number;
  standings: StandingEntry[];
  countdownStep: number; // 3, 2, 1 during countdown; 0 otherwise
}

const LOBBY_HOLD_MS = 1500;
const COUNTDOWN_MS = 3000;

export class RaceManager {
  private phase: RacePhase = 'lobby';
  private phaseElapsedMs = 0;
  private ruleSet = new ClassicRaceRuleSet();
  private ctx: RaceContext;

  constructor(
    track: TrackDefinition,
    vehicleDef: VehicleDefinition,
    playerId: string,
    totalLaps: number,
  ) {
    const playerState: RacePlayerState = {
      playerId,
      vehicleId: vehicleDef.id,
      lapsCompleted: 0,
      lastCheckpointOrderIndex: -1,
      finished: false,
      nitroRemaining: vehicleDef.nitro.capacity,
    };
    this.ctx = {
      track,
      vehicles: { [playerId]: vehicleDef },
      players: { [playerId]: playerState },
      elapsedMs: 0,
      totalLaps,
    };
    this.ruleSet.onRaceStart(this.ctx);
  }

  tick(dtMs: number): RaceManagerState {
    this.phaseElapsedMs += dtMs;

    if (this.phase === 'lobby' && this.phaseElapsedMs >= LOBBY_HOLD_MS) {
      this.phase = 'countdown';
      this.phaseElapsedMs = 0;
    } else if (this.phase === 'countdown' && this.phaseElapsedMs >= COUNTDOWN_MS) {
      this.phase = 'racing';
      this.phaseElapsedMs = 0;
    } else if (this.phase === 'racing') {
      this.ruleSet.onTick(this.ctx, dtMs);
      if (this.ruleSet.checkWinCondition(this.ctx)) {
        this.phase = 'results';
        this.phaseElapsedMs = 0;
      }
    }

    return this.snapshot();
  }

  onCheckpoint(ev: CheckpointEvent, playerId: string): void {
    if (this.phase !== 'racing') return;
    const player = this.ctx.players[playerId];
    if (!player) return;

    player.lapsCompleted = ev.progress.lapsCompleted;
    player.lastCheckpointOrderIndex = ev.progress.lastCheckpointOrderIndex;

    this.ruleSet.onCheckpoint(this.ctx, playerId, ev.checkpoint.id);
  }

  get isInputBlocked(): boolean {
    return this.phase === 'lobby' || this.phase === 'countdown';
  }

  private snapshot(): RaceManagerState {
    return {
      phase: this.phase,
      phaseElapsedMs: this.phaseElapsedMs,
      elapsedMs: this.ctx.elapsedMs,
      standings: this.ruleSet.computeStandings(this.ctx),
      countdownStep:
        this.phase === 'countdown'
          ? Math.max(1, 3 - Math.floor(this.phaseElapsedMs / 1000))
          : 0,
    };
  }
}

export function formatRaceTime(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSec / 60);
  const seconds = totalSec % 60;
  const centisec = Math.floor((ms % 1000) / 10);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(centisec).padStart(2, '0')}`;
}
