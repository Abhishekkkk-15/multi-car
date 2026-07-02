import { describe, it, expect, beforeEach } from 'vitest';
import { TimeTrialRuleSet } from './TimeTrialRuleSet';
import { KnockoutRuleSet } from './KnockoutRuleSet';
import { NitroRushRuleSet } from './NitroRushRuleSet';
import { TeamRaceRuleSet } from './TeamRaceRuleSet';
import { listRegisteredModes, createRuleSet } from './modeRegistry';
import type { RaceContext, RacePlayerState } from './RuleSet';
import type { TrackDefinition } from '../schemas/track.schema';
import type { VehicleDefinition } from '../schemas/vehicle.schema';

// ── Minimal stubs ─────────────────────────────────────────────────────────────

function makeTrack(): TrackDefinition {
  return {
    id: 't', displayName: 't', biome: 'city',
    sceneAssetPath: '', hdriPath: '',
    routeGraph: { nodes: [], edges: [] },
    checkpoints: [
      { id: 'c0', orderIndex: 0, routeNodeId: 'n', volume: { center: [0,0,0], halfExtents: [1,1,1] } },
    ],
    startGrid: [],
    boundaries: [],
    sectors: [],
    surfaceZones: [],
  };
}

function makeVehicle(id: string): VehicleDefinition {
  return {
    id, displayName: id, class: 'sports',
    unlock: { type: 'default', value: 0 },
    mass: 1400, dimensions: { length: 4, width: 2, height: 1 },
    centerOfMassOffset: [0, 0, 0],
    enginePowerCurveRpm: [{ rpm: 1000, torqueNm: 300 }],
    topSpeedKph: 250, gearRatios: [3, 2, 1.5, 1.2],
    steeringCurve: [{ speedKph: 0, maxSteerDeg: 35 }],
    gripBySurface: { asphalt: 1, dirt: 0.5, sand: 0.3, ice: 0.1, grass: 0.4, snow: 0.2 },
    driftThreshold: { entrySlipAngleDeg: 12, exitSlipAngleDeg: 6 },
    suspension: { stiffness: 55000, damping: 4200, travel: 0.18 },
    nitro: { capacity: 100, regenPerSecond: 4, boostForceN: 9000, drainPerSecond: 25 },
    braking: { maxForceN: 14000, balanceFrontRear: 0.6 },
    assets: {
      modelPath: '', lodPaths: [], wheelBoneNames: [],
      defaultPaintHex: '#ff0000', paintMaterialName: 'Paint',
    },
    audio: { engineProfile: 'sports_v6' },
    customizationSlots: { paint: true, wheels: [], decalZones: [], neon: false, plate: false },
  };
}

function makeCtx(playerIds: string[], laps: number[] = []): RaceContext {
  const track = makeTrack();
  const vehicles: Record<string, VehicleDefinition> = {};
  const players: Record<string, RacePlayerState> = {};

  playerIds.forEach((id, i) => {
    vehicles[id] = makeVehicle(id);
    players[id] = {
      playerId: id, vehicleId: id,
      lapsCompleted: laps[i] ?? 0,
      lastCheckpointOrderIndex: -1,
      finished: false,
      nitroRemaining: 100,
    };
  });

  return { track, vehicles, players, elapsedMs: 0, totalLaps: 3 };
}

// ── Mode registry ─────────────────────────────────────────────────────────────

describe('modeRegistry', () => {
  it('has all 5 built-in modes registered', () => {
    const modes = listRegisteredModes();
    expect(modes).toContain('classic');
    expect(modes).toContain('time_trial');
    expect(modes).toContain('knockout');
    expect(modes).toContain('nitro_rush');
    expect(modes).toContain('team_race');
  });

  it('createRuleSet returns the correct mode', () => {
    const mode = createRuleSet('time_trial');
    expect(mode.id).toBe('time_trial');
  });
});

// ── Time Trial ────────────────────────────────────────────────────────────────

describe('TimeTrialRuleSet', () => {
  let svc: TimeTrialRuleSet;
  let ctx: RaceContext;

  beforeEach(() => {
    svc = new TimeTrialRuleSet();
    ctx = makeCtx(['solo']);
    svc.onRaceStart(ctx);
  });

  it('win condition: true when all players finished', () => {
    ctx.players['solo']!.finished = true;
    expect(svc.checkWinCondition(ctx)).toBe(true);
  });

  it('standings sorted by laps completed', () => {
    ctx.players['solo']!.lapsCompleted = 2;
    const s = svc.computeStandings(ctx);
    expect(s[0]!.playerId).toBe('solo');
    expect(s[0]!.position).toBe(1);
  });

  it('no win while player is still racing', () => {
    expect(svc.checkWinCondition(ctx)).toBe(false);
  });
});

// ── Knockout ──────────────────────────────────────────────────────────────────

describe('KnockoutRuleSet', () => {
  let svc: KnockoutRuleSet;

  beforeEach(() => {
    svc = new KnockoutRuleSet();
  });

  it('eliminates last-place player after interval', () => {
    const ctx = makeCtx(['p1', 'p2', 'p3'], [3, 2, 1]);
    svc.onRaceStart(ctx);
    ctx.elapsedMs = 30_001;
    svc.onTick(ctx, 1);
    const eliminated = Object.values(ctx.players).filter((p) => p.eliminated);
    expect(eliminated).toHaveLength(1);
    expect(eliminated[0]!.playerId).toBe('p3'); // fewest laps
  });

  it('does not eliminate when only 1 player remains', () => {
    const ctx = makeCtx(['p1', 'p2'], [3, 1]);
    ctx.players['p2']!.eliminated = true;
    svc.onRaceStart(ctx);
    ctx.elapsedMs = 30_001;
    svc.onTick(ctx, 1);
    // p1 should NOT be eliminated (only active player)
    expect(ctx.players['p1']!.eliminated).toBeFalsy();
  });

  it('win condition: 1 or fewer active players', () => {
    const ctx = makeCtx(['p1', 'p2']);
    ctx.players['p2']!.eliminated = true;
    expect(svc.checkWinCondition(ctx)).toBe(true);
  });
});

// ── Nitro Rush ────────────────────────────────────────────────────────────────

describe('NitroRushRuleSet', () => {
  let svc: NitroRushRuleSet;

  beforeEach(() => {
    svc = new NitroRushRuleSet();
  });

  it('gives nitro refill on checkpoint crossing', () => {
    const ctx = makeCtx(['p1']);
    svc.onRaceStart(ctx); // resets to full (100)
    ctx.players['p1']!.nitroRemaining = 20; // drain manually after reset
    svc.onCheckpoint(ctx, 'p1', 'c0');
    expect(ctx.players['p1']!.nitroRemaining).toBe(70); // 20 + 50
  });

  it('caps nitro refill at capacity', () => {
    const ctx = makeCtx(['p1']);
    svc.onRaceStart(ctx); // resets to 100
    ctx.players['p1']!.nitroRemaining = 90; // drain a little
    svc.onCheckpoint(ctx, 'p1', 'c0');
    expect(ctx.players['p1']!.nitroRemaining).toBe(100); // capped at capacity
  });
});

// ── Team Race ─────────────────────────────────────────────────────────────────

describe('TeamRaceRuleSet', () => {
  let svc: TeamRaceRuleSet;

  beforeEach(() => {
    svc = new TeamRaceRuleSet();
  });

  it('computes team scores from standings', () => {
    const ctx = makeCtx(['a1', 'a2', 'b1', 'b2'], [3, 2, 1, 0]);
    ctx.players['a1']!.teamId = 'team_a';
    ctx.players['a2']!.teamId = 'team_a';
    ctx.players['b1']!.teamId = 'team_b';
    ctx.players['b2']!.teamId = 'team_b';
    svc.onRaceStart(ctx);
    svc.computeStandings(ctx);
    const scores = svc.getTeamScores();
    // a1 pos=1, a2 pos=2 → team_a = 3; b1 pos=3, b2 pos=4 → team_b = 7
    expect(scores['team_a']).toBeLessThan(scores['team_b']!);
  });

  it('getWinningTeam returns team with lower score', () => {
    const ctx = makeCtx(['a1', 'a2', 'b1', 'b2'], [3, 2, 1, 0]);
    ctx.players['a1']!.teamId = 'team_a';
    ctx.players['a2']!.teamId = 'team_a';
    ctx.players['b1']!.teamId = 'team_b';
    ctx.players['b2']!.teamId = 'team_b';
    svc.computeStandings(ctx);
    expect(svc.getWinningTeam()).toBe('team_a');
  });

  it('win condition requires all players finished', () => {
    const ctx = makeCtx(['a1', 'b1']);
    expect(svc.checkWinCondition(ctx)).toBe(false);
    ctx.players['a1']!.finished = true;
    ctx.players['b1']!.finished = true;
    expect(svc.checkWinCondition(ctx)).toBe(true);
  });
});
