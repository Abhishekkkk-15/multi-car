import { describe, it, expect, beforeEach } from 'vitest';
import { InMemoryProfileRepository } from './ProfileRepository';
import type { PlayerProfile } from '../schemas/profile.schema';

const BASE_PROFILE: PlayerProfile = {
  id: 'test',
  username: 'TestRacer',
  xp: 0,
  level: 1,
  coins: 100,
  stats: {
    wins: 0,
    losses: 0,
    totalRaces: 0,
    totalPlayTimeSec: 0,
    fastestLaps: {},
  },
  rank: { tier: 'bronze', mmr: 1000 },
  garage: {
    ownedVehicleIds: ['sports_concept_01'],
    customizations: {},
  },
};

describe('InMemoryProfileRepository', () => {
  let repo: InMemoryProfileRepository;

  beforeEach(() => {
    repo = new InMemoryProfileRepository(BASE_PROFILE);
  });

  it('returns a copy of the initial profile', () => {
    const p = repo.getProfile();
    expect(p.id).toBe('test');
    expect(p.xp).toBe(0);
  });

  it('grants more XP for a win (position 1) than a loss', () => {
    const winRepo = new InMemoryProfileRepository(BASE_PROFILE);
    const lossRepo = new InMemoryProfileRepository(BASE_PROFILE);

    const winDelta = winRepo.applyRaceResult({ vehicleId: 'sports_concept_01', trackId: 'city_circuit_01', finishTimeMs: 120000, totalLaps: 3, position: 1, totalPlayers: 8, playTimeMs: 120000 });
    const lossDelta = lossRepo.applyRaceResult({ vehicleId: 'sports_concept_01', trackId: 'city_circuit_01', finishTimeMs: 130000, totalLaps: 3, position: 4, totalPlayers: 8, playTimeMs: 130000 });

    expect(winDelta.xpGained).toBeGreaterThan(lossDelta.xpGained);
  });

  it('increments win count on position 1', () => {
    repo.applyRaceResult({ vehicleId: 'sports_concept_01', trackId: 'city_circuit_01', finishTimeMs: 120000, totalLaps: 3, position: 1, totalPlayers: 8, playTimeMs: 120000 });
    expect(repo.getProfile().stats.wins).toBe(1);
    expect(repo.getProfile().stats.losses).toBe(0);
    expect(repo.getProfile().stats.totalRaces).toBe(1);
  });

  it('increments loss count on non-first position', () => {
    repo.applyRaceResult({ vehicleId: 'sports_concept_01', trackId: 'city_circuit_01', finishTimeMs: 130000, totalLaps: 3, position: 3, totalPlayers: 8, playTimeMs: 130000 });
    expect(repo.getProfile().stats.wins).toBe(0);
    expect(repo.getProfile().stats.losses).toBe(1);
  });

  it('sets fastest lap on first completion', () => {
    const delta = repo.applyRaceResult({ vehicleId: 'sports_concept_01', trackId: 'city_circuit_01', finishTimeMs: 120000, totalLaps: 3, position: 1, totalPlayers: 8, playTimeMs: 120000 });
    expect(delta.newFastestLap).toBe(true);
    expect(repo.getProfile().stats.fastestLaps['city_circuit_01']).toBe(120000);
  });

  it('updates fastest lap only when faster', () => {
    repo.applyRaceResult({ vehicleId: 'sports_concept_01', trackId: 'city_circuit_01', finishTimeMs: 120000, totalLaps: 3, position: 1, totalPlayers: 8, playTimeMs: 120000 });
    const slowDelta = repo.applyRaceResult({ vehicleId: 'sports_concept_01', trackId: 'city_circuit_01', finishTimeMs: 130000, totalLaps: 3, position: 1, totalPlayers: 8, playTimeMs: 130000 });
    expect(slowDelta.newFastestLap).toBe(false);
    expect(repo.getProfile().stats.fastestLaps['city_circuit_01']).toBe(120000);

    const fastDelta = repo.applyRaceResult({ vehicleId: 'sports_concept_01', trackId: 'city_circuit_01', finishTimeMs: 90000, totalLaps: 3, position: 1, totalPlayers: 8, playTimeMs: 90000 });
    expect(fastDelta.newFastestLap).toBe(true);
    expect(repo.getProfile().stats.fastestLaps['city_circuit_01']).toBe(90000);
  });

  it('levels up when XP crosses 1000 threshold', () => {
    // Apply enough races to cross level 2 threshold (1000 XP)
    // Each win gives at least 200 XP, so 5 wins = 1000+ XP
    let leveledUp = false;
    for (let i = 0; i < 6; i++) {
      const delta = repo.applyRaceResult({ vehicleId: 'sports_concept_01', trackId: 'city_circuit_01', finishTimeMs: 120000, totalLaps: 3, position: 1, totalPlayers: 8, playTimeMs: 120000 });
      if (delta.leveledUp) leveledUp = true;
    }
    expect(leveledUp).toBe(true);
    expect(repo.getProfile().level).toBeGreaterThan(1);
  });

  it('accumulates play time', () => {
    repo.applyRaceResult({ vehicleId: 'sports_concept_01', trackId: 'city_circuit_01', finishTimeMs: 120000, totalLaps: 3, position: 1, totalPlayers: 8, playTimeMs: 120000 });
    repo.applyRaceResult({ vehicleId: 'sports_concept_01', trackId: 'city_circuit_01', finishTimeMs: 130000, totalLaps: 3, position: 2, totalPlayers: 8, playTimeMs: 130000 });
    expect(repo.getProfile().stats.totalPlayTimeSec).toBeCloseTo((120000 + 130000) / 1000);
  });

  it('customization round-trips correctly', () => {
    repo.setCustomization('sports_concept_01', { paint: '#ff0000' });
    const custom = repo.getCustomization('sports_concept_01');
    expect(custom.paint).toBe('#ff0000');
  });

  it('isOwned returns true for owned vehicles', () => {
    expect(repo.isOwned('sports_concept_01')).toBe(true);
    expect(repo.isOwned('muscle_concept_01')).toBe(false);
  });
});
