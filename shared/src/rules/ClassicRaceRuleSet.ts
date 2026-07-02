import type { RuleSet, RaceContext, StandingEntry, HudModuleConfig } from './RuleSet';

/**
 * Classic race mode: first to complete totalLaps wins.
 * Standings while racing: finished first, then by (laps DESC, checkpoint DESC).
 */
export class ClassicRaceRuleSet implements RuleSet {
  readonly id = 'classic';
  readonly hudConfig: HudModuleConfig = {};

  onRaceStart(ctx: RaceContext): void {
    ctx.elapsedMs = 0;
    for (const player of Object.values(ctx.players)) {
      player.lapsCompleted = 0;
      player.lastCheckpointOrderIndex = -1;
      player.finished = false;
      delete player.finishTimeMs;
      delete player.eliminated;
    }
  }

  /**
   * Called after the race manager has already applied lapsCompleted from the
   * shared CheckpointProgress — so we only need to check the win condition.
   */
  onCheckpoint(ctx: RaceContext, playerId: string, _checkpointId: string): void {
    const player = ctx.players[playerId];
    if (!player || player.finished) return;

    if (player.lapsCompleted >= ctx.totalLaps) {
      player.finished = true;
      player.finishTimeMs = ctx.elapsedMs;
    }
  }

  onTick(ctx: RaceContext, dtMs: number): void {
    ctx.elapsedMs += dtMs;
  }

  computeStandings(ctx: RaceContext): StandingEntry[] {
    const entries: StandingEntry[] = Object.values(ctx.players).map((p) => ({
      playerId: p.playerId,
      position: 0,
      lapsCompleted: p.lapsCompleted,
      finished: p.finished,
    }));

    entries.sort((a, b) => {
      const pa = ctx.players[a.playerId]!;
      const pb = ctx.players[b.playerId]!;
      if (pa.finished && pb.finished) return (pa.finishTimeMs ?? 0) - (pb.finishTimeMs ?? 0);
      if (pa.finished) return -1;
      if (pb.finished) return 1;
      if (pa.lapsCompleted !== pb.lapsCompleted) return pb.lapsCompleted - pa.lapsCompleted;
      return pb.lastCheckpointOrderIndex - pa.lastCheckpointOrderIndex;
    });

    entries.forEach((e, i) => {
      e.position = i + 1;
    });
    return entries;
  }

  checkWinCondition(ctx: RaceContext): boolean {
    return Object.values(ctx.players).some((p) => p.finished);
  }
}
