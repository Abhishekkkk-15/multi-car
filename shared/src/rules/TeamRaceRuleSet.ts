import type { RuleSet, RaceContext, StandingEntry } from './RuleSet';

/**
 * Team Race mode: 2 teams. Team score = sum of finishing positions.
 * Lower team score wins. Players must be assigned to 'team_a' or 'team_b'
 * via RacePlayerState.teamId before race start.
 */
export class TeamRaceRuleSet implements RuleSet {
  readonly id = 'team_race';
  readonly hudConfig = { showEliminationTimer: false, showTeamPosition: true, showNitroFocus: false };

  private teamScores: Record<string, number> = { team_a: 0, team_b: 0 };

  onRaceStart(_ctx: RaceContext): void {
    this.teamScores = { team_a: 0, team_b: 0 };
  }

  onCheckpoint(_ctx: RaceContext, _playerId: string, _checkpointId: string): void {}

  onTick(_ctx: RaceContext, _dtMs: number): void {}

  computeStandings(ctx: RaceContext): StandingEntry[] {
    const players = Object.values(ctx.players).sort((a, b) => {
      if (a.lapsCompleted !== b.lapsCompleted) return b.lapsCompleted - a.lapsCompleted;
      return b.lastCheckpointOrderIndex - a.lastCheckpointOrderIndex;
    });

    // Accumulate team scores from current position
    this.teamScores = { team_a: 0, team_b: 0 };
    players.forEach((p, i) => {
      const team = p.teamId ?? 'team_a';
      this.teamScores[team] = (this.teamScores[team] ?? 0) + (i + 1);
    });

    return players.map((p, i) => ({
      playerId: p.playerId,
      position: i + 1,
      lapsCompleted: p.lapsCompleted,
      finished: p.finished,
    }));
  }

  checkWinCondition(ctx: RaceContext): boolean {
    return Object.values(ctx.players).every((p) => p.finished);
  }

  getTeamScores(): Record<string, number> {
    return { ...this.teamScores };
  }

  getWinningTeam(): string | null {
    const [a, b] = [this.teamScores['team_a'] ?? 0, this.teamScores['team_b'] ?? 0];
    if (a === b) return null;
    return a < b ? 'team_a' : 'team_b';
  }
}
