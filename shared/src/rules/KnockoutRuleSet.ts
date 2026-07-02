import type { RuleSet, RaceContext, StandingEntry } from './RuleSet';

const ELIMINATION_INTERVAL_MS = 30_000; // eliminate last-place every 30s
const MIN_PLAYERS_REMAINING = 1;

/**
 * Knockout mode: last-place player is eliminated every ELIMINATION_INTERVAL_MS.
 * Race continues until one player remains.
 */
export class KnockoutRuleSet implements RuleSet {
  readonly id = 'knockout';
  readonly hudConfig = { showEliminationTimer: true, showTeamPosition: false, showNitroFocus: false };

  private nextEliminationAt = ELIMINATION_INTERVAL_MS;

  onRaceStart(_ctx: RaceContext): void {
    this.nextEliminationAt = ELIMINATION_INTERVAL_MS;
  }

  onCheckpoint(_ctx: RaceContext, _playerId: string): void {}

  onTick(ctx: RaceContext, _dtMs: number): void {
    if (ctx.elapsedMs < this.nextEliminationAt) return;
    this.nextEliminationAt += ELIMINATION_INTERVAL_MS;

    const active = Object.values(ctx.players).filter((p) => !p.eliminated && !p.finished);
    if (active.length <= MIN_PLAYERS_REMAINING) return;

    // Find last-place active player (fewest laps, fewest checkpoints)
    const lastPlace = active.sort((a, b) => {
      if (a.lapsCompleted !== b.lapsCompleted) return a.lapsCompleted - b.lapsCompleted;
      return a.lastCheckpointOrderIndex - b.lastCheckpointOrderIndex;
    })[0];

    if (lastPlace) {
      lastPlace.eliminated = true;
      lastPlace.finished = true; // marks them as done to avoid further processing
    }
  }

  computeStandings(ctx: RaceContext): StandingEntry[] {
    const players = Object.values(ctx.players);
    const active   = players.filter((p) => !p.eliminated).sort((a, b) => b.lapsCompleted - a.lapsCompleted);
    const elim     = players.filter((p) =>  p.eliminated);

    return [...active, ...elim].map((p, i) => ({
      playerId: p.playerId,
      position: i + 1,
      lapsCompleted: p.lapsCompleted,
      finished: p.finished,
    }));
  }

  checkWinCondition(ctx: RaceContext): boolean {
    const active = Object.values(ctx.players).filter((p) => !p.eliminated);
    return active.length <= MIN_PLAYERS_REMAINING;
  }

  /** Ms until next elimination — useful for the HUD countdown. */
  getEliminationCountdownMs(ctx: RaceContext): number {
    return Math.max(0, this.nextEliminationAt - ctx.elapsedMs);
  }
}
