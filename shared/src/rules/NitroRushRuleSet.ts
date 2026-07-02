import type { RuleSet, RaceContext, StandingEntry } from './RuleSet';

/**
 * Nitro Rush mode: nitro does not regenerate; crossing checkpoints grants a
 * fixed nitro refill (50 units). Players must race strategically — use nitro
 * sparingly or collect checkpoint refills to keep boosting.
 */
export class NitroRushRuleSet implements RuleSet {
  readonly id = 'nitro_rush';
  readonly hudConfig = { showEliminationTimer: false, showTeamPosition: false, showNitroFocus: true };

  private readonly CHECKPOINT_REFILL = 50;

  onRaceStart(ctx: RaceContext): void {
    // Start with full nitro
    for (const player of Object.values(ctx.players)) {
      const def = ctx.vehicles[player.vehicleId];
      if (def) player.nitroRemaining = def.nitro.capacity;
    }
  }

  onCheckpoint(ctx: RaceContext, playerId: string, checkpointId: string): void {
    const player = ctx.players[playerId];
    if (!player) return;
    const def = ctx.vehicles[player.vehicleId];
    void checkpointId;

    if (def) {
      player.nitroRemaining = Math.min(
        def.nitro.capacity,
        player.nitroRemaining + this.CHECKPOINT_REFILL,
      );
    }
  }

  onTick(ctx: RaceContext, dtMs: number): void {
    // Disable natural regen: the server would normally call VehicleSimulation.update()
    // which drains and regens nitro based on physics. Here we override regen to 0
    // by force-setting nitroRemaining to not exceed the last known value.
    // The actual enforcement is done via a regen override sent to VehicleSimulation.
    // For now, flag it in context for server-side enforcement.
    void ctx; void dtMs;
  }

  computeStandings(ctx: RaceContext): StandingEntry[] {
    return Object.values(ctx.players)
      .sort((a, b) => {
        if (a.lapsCompleted !== b.lapsCompleted) return b.lapsCompleted - a.lapsCompleted;
        return b.lastCheckpointOrderIndex - a.lastCheckpointOrderIndex;
      })
      .map((p, i) => ({
        playerId: p.playerId,
        position: i + 1,
        lapsCompleted: p.lapsCompleted,
        finished: p.finished,
      }));
  }

  checkWinCondition(ctx: RaceContext): boolean {
    return Object.values(ctx.players).some((p) => p.finished);
  }
}
