import { describe, it, expect, beforeEach } from 'vitest';
import { ClassicRaceRuleSet } from './ClassicRaceRuleSet';
import type { RaceContext } from './RuleSet';

function makeCtx(playerIds: string[], totalLaps = 3): RaceContext {
  const players = Object.fromEntries(
    playerIds.map((id) => [
      id,
      {
        playerId: id,
        vehicleId: 'vehicle_a',
        lapsCompleted: 0,
        lastCheckpointOrderIndex: -1,
        finished: false,
        nitroRemaining: 100,
      },
    ]),
  );
  return {
    track: {} as never,
    vehicles: {},
    players,
    elapsedMs: 0,
    totalLaps,
  };
}

describe('ClassicRaceRuleSet', () => {
  let ruleSet: ClassicRaceRuleSet;
  let ctx: RaceContext;

  beforeEach(() => {
    ruleSet = new ClassicRaceRuleSet();
    ctx = makeCtx(['alice', 'bob'], 3);
    ruleSet.onRaceStart(ctx);
  });

  it('initialises all players at 0 laps and no finish', () => {
    expect(ctx.players['alice']!.lapsCompleted).toBe(0);
    expect(ctx.players['alice']!.finished).toBe(false);
    expect(ctx.elapsedMs).toBe(0);
  });

  it('does NOT finish player before totalLaps', () => {
    const alice = ctx.players['alice']!;
    alice.lapsCompleted = 2;
    ruleSet.onCheckpoint(ctx, 'alice', 'cp_0');
    expect(alice.finished).toBe(false);
    expect(ruleSet.checkWinCondition(ctx)).toBe(false);
  });

  it('finishes player when lapsCompleted >= totalLaps', () => {
    ctx.elapsedMs = 90_000;
    const alice = ctx.players['alice']!;
    alice.lapsCompleted = 3;
    ruleSet.onCheckpoint(ctx, 'alice', 'cp_0');
    expect(alice.finished).toBe(true);
    expect(alice.finishTimeMs).toBe(90_000);
    expect(ruleSet.checkWinCondition(ctx)).toBe(true);
  });

  it('advances elapsedMs on tick', () => {
    ruleSet.onTick(ctx, 500);
    ruleSet.onTick(ctx, 500);
    expect(ctx.elapsedMs).toBe(1000);
  });

  it('computeStandings puts finished drivers first (by finish time)', () => {
    ctx.elapsedMs = 120_000;
    const alice = ctx.players['alice']!;
    alice.lapsCompleted = 3;
    alice.finished = true;
    alice.finishTimeMs = 95_000;

    const bob = ctx.players['bob']!;
    bob.lapsCompleted = 2;

    const standings = ruleSet.computeStandings(ctx);
    expect(standings[0]!.playerId).toBe('alice');
    expect(standings[0]!.position).toBe(1);
    expect(standings[1]!.playerId).toBe('bob');
    expect(standings[1]!.position).toBe(2);
  });

  it('computeStandings sorts unfinished by laps then checkpoint index', () => {
    ctx.players['alice']!.lapsCompleted = 2;
    ctx.players['alice']!.lastCheckpointOrderIndex = 3;
    ctx.players['bob']!.lapsCompleted = 2;
    ctx.players['bob']!.lastCheckpointOrderIndex = 1;

    const standings = ruleSet.computeStandings(ctx);
    expect(standings[0]!.playerId).toBe('alice');
    expect(standings[1]!.playerId).toBe('bob');
  });

  it('ignores onCheckpoint for unknown player', () => {
    expect(() => ruleSet.onCheckpoint(ctx, 'unknown', 'cp_0')).not.toThrow();
  });

  it('ignores duplicate finish (already finished player)', () => {
    const alice = ctx.players['alice']!;
    alice.lapsCompleted = 3;
    alice.finished = true;
    alice.finishTimeMs = 90_000;
    ctx.elapsedMs = 100_000;

    ruleSet.onCheckpoint(ctx, 'alice', 'cp_0');
    expect(alice.finishTimeMs).toBe(90_000);
  });
});
