import {
  InMemoryProfileRepository,
  type RaceResult,
  type RaceResultDelta,
} from '@multi-car/shared';
import type { PlayerProfile, VehicleCustomization } from '@multi-car/shared';

const DEFAULT_PROFILE: PlayerProfile = {
  id: 'local',
  username: 'Racer',
  xp: 0,
  level: 1,
  coins: 500,
  stats: {
    wins: 0,
    losses: 0,
    totalRaces: 0,
    totalPlayTimeSec: 0,
    fastestLaps: {},
  },
  rank: { tier: 'bronze', mmr: 1000 },
  garage: {
    ownedVehicleIds: ['sports_concept_01', 'muscle_concept_01'],
    customizations: {},
  },
};

/** Singleton. Backed by InMemoryProfileRepository (the architecture seam from shared/). */
const _repo = new InMemoryProfileRepository(DEFAULT_PROFILE);

export const PlayerProfileStore = {
  get(): PlayerProfile {
    return _repo.getProfile();
  },

  subscribe(fn: () => void): () => void {
    return _repo.subscribe(fn);
  },

  getCustomization(vehicleId: string): VehicleCustomization {
    return _repo.getCustomization(vehicleId);
  },

  setCustomization(vehicleId: string, partial: Partial<VehicleCustomization>): void {
    _repo.setCustomization(vehicleId, partial);
  },

  isOwned(vehicleId: string): boolean {
    return _repo.isOwned(vehicleId);
  },

  applyRaceResult(result: RaceResult): RaceResultDelta {
    return _repo.applyRaceResult(result);
  },

  /** @deprecated Use applyRaceResult instead */
  addRaceResult(vehicleId: string, trackId: string, finishTimeMs: number, won: boolean): void {
    _repo.applyRaceResult({
      vehicleId,
      trackId,
      finishTimeMs,
      totalLaps: 3,
      position: won ? 1 : 4,
      totalPlayers: 8,
      playTimeMs: finishTimeMs,
    });
  },
};
