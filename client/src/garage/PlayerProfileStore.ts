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

let _profile: PlayerProfile = structuredClone(DEFAULT_PROFILE);
const _listeners = new Set<() => void>();

function notify() {
  _listeners.forEach((fn) => fn());
}

export const PlayerProfileStore = {
  get(): PlayerProfile {
    return _profile;
  },

  subscribe(fn: () => void): () => void {
    _listeners.add(fn);
    return () => _listeners.delete(fn);
  },

  getCustomization(vehicleId: string): VehicleCustomization {
    return _profile.garage.customizations[vehicleId] ?? { decals: [] };
  },

  setCustomization(vehicleId: string, partial: Partial<VehicleCustomization>): void {
    const current = PlayerProfileStore.getCustomization(vehicleId);
    _profile = {
      ..._profile,
      garage: {
        ..._profile.garage,
        customizations: {
          ..._profile.garage.customizations,
          [vehicleId]: { ...current, ...partial },
        },
      },
    };
    notify();
  },

  addRaceResult(vehicleId: string, trackId: string, finishTimeMs: number, won: boolean): void {
    const prev = _profile;
    const fastest = prev.stats.fastestLaps[trackId];
    _profile = {
      ..._profile,
      xp: prev.xp + (won ? 200 : 80),
      coins: prev.coins + (won ? 100 : 30),
      stats: {
        ...prev.stats,
        wins: prev.stats.wins + (won ? 1 : 0),
        losses: prev.stats.losses + (won ? 0 : 1),
        totalRaces: prev.stats.totalRaces + 1,
        fastestLaps: {
          ...prev.stats.fastestLaps,
          ...(fastest === undefined || finishTimeMs < fastest ? { [trackId]: finishTimeMs } : {}),
        },
      },
    };
    _profile.level = Math.floor(_profile.xp / 1000) + 1;
    notify();
    void vehicleId; // unused beyond keying — future per-vehicle stats
  },

  isOwned(vehicleId: string): boolean {
    return _profile.garage.ownedVehicleIds.includes(vehicleId);
  },
};
