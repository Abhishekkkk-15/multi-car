import type { RuleSet, RaceContext, StandingEntry } from './RuleSet';

/** Solo time trial: 3 laps, no opponents, records per-lap split times. */
export class TimeTrialRuleSet implements RuleSet {
  readonly id = 'time_trial';
  readonly hudConfig = { showEliminationTimer: false, showTeamPosition: false, showNitroFocus: false };

  private lapStartMs: Record<string, number> = {};
  private lapSplits: Record<string, number[]> = {};

  onRaceStart(ctx: RaceContext): void {
    for (const id of Object.keys(ctx.players)) {
      this.lapStartMs[id] = 0;
      this.lapSplits[id] = [];
    }
  }

  onCheckpoint(ctx: RaceContext, playerId: string): void {
    const player = ctx.players[playerId];
    if (!player) return;

    if (player.lapsCompleted > 0) {
      const splits = (this.lapSplits[playerId] ??= []);
      splits.push(ctx.elapsedMs - (this.lapStartMs[playerId] ?? 0));
      this.lapStartMs[playerId] = ctx.elapsedMs;
    }
  }

  onTick(_ctx: RaceContext, _dtMs: number): void {}

  computeStandings(ctx: RaceContext): StandingEntry[] {
    return Object.values(ctx.players)
      .sort((a, b) => b.lapsCompleted - a.lapsCompleted)
      .map((p, i) => ({
        playerId: p.playerId,
        position: i + 1,
        lapsCompleted: p.lapsCompleted,
        finished: p.finished,
      }));
  }

  checkWinCondition(ctx: RaceContext): boolean {
    return Object.values(ctx.players).every((p) => p.finished);
  }

  getLapSplits(playerId: string): number[] {
    return this.lapSplits[playerId] ?? [];
  }
}
