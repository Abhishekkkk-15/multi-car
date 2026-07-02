import type { PlayerProfile, VehicleCustomization } from '../schemas/profile.schema';
import {
  updateRating,
  raceToMatchResults,
  rankTierFromMmr,
  type Glicko2Rating,
} from '../math/mmr';

/**
 * Architecture seam (ARCHITECTURE.md §6): switch from in-memory to
 * database-backed by swapping this implementation — the interface never changes.
 */
export interface ProfileRepository {
  getProfile(): PlayerProfile;
  setProfile(profile: PlayerProfile): void;
  getCustomization(vehicleId: string): VehicleCustomization;
  setCustomization(vehicleId: string, partial: Partial<VehicleCustomization>): void;
  isOwned(vehicleId: string): boolean;

  /** Called after each completed race. Returns the delta (what was gained). */
  applyRaceResult(result: RaceResult): RaceResultDelta;
}

export interface RaceResult {
  vehicleId: string;
  trackId: string;
  finishTimeMs: number;
  totalLaps: number;
  position: number;
  totalPlayers: number;
  playTimeMs: number;
}

export interface RaceResultDelta {
  xpGained: number;
  coinsGained: number;
  leveledUp: boolean;
  newLevel: number;
  prevLevel: number;
  newFastestLap: boolean;
  mmrDelta: number;
  rankChanged: boolean;
  newRankTier: string;
}

function xpForResult(result: RaceResult): number {
  const isWin = result.position === 1;
  const positionBonus = Math.max(0, (result.totalPlayers - result.position) * 15);
  return (isWin ? 200 : 80) + positionBonus;
}

function coinsForResult(result: RaceResult): number {
  const isWin = result.position === 1;
  return (isWin ? 100 : 30) + Math.floor(Math.random() * 20);
}

function levelFromXp(xp: number): number {
  return Math.floor(xp / 1000) + 1;
}

export class InMemoryProfileRepository implements ProfileRepository {
  private profile: PlayerProfile;
  private listeners: Array<() => void> = [];

  constructor(initial: PlayerProfile) {
    this.profile = JSON.parse(JSON.stringify(initial)) as PlayerProfile;
  }

  getProfile(): PlayerProfile {
    return this.profile;
  }

  setProfile(profile: PlayerProfile): void {
    this.profile = JSON.parse(JSON.stringify(profile)) as PlayerProfile;
    this.notify();
  }

  subscribe(fn: () => void): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }

  private notify(): void {
    this.listeners.forEach((fn) => fn());
  }

  getCustomization(vehicleId: string): VehicleCustomization {
    return this.profile.garage.customizations[vehicleId] ?? { decals: [] };
  }

  setCustomization(vehicleId: string, partial: Partial<VehicleCustomization>): void {
    const current = this.getCustomization(vehicleId);
    this.profile = {
      ...this.profile,
      garage: {
        ...this.profile.garage,
        customizations: {
          ...this.profile.garage.customizations,
          [vehicleId]: { ...current, ...partial },
        },
      },
    };
    this.notify();
  }

  isOwned(vehicleId: string): boolean {
    return this.profile.garage.ownedVehicleIds.includes(vehicleId);
  }

  applyRaceResult(result: RaceResult): RaceResultDelta {
    const prev = this.profile;
    const prevLevel = levelFromXp(prev.xp);

    const xpGained = xpForResult(result);
    const coinsGained = coinsForResult(result);
    const newXp = prev.xp + xpGained;
    const newLevel = levelFromXp(newXp);
    const isWin = result.position === 1;

    const prevFastest = prev.stats.fastestLaps[result.trackId];
    const newFastestLap = prevFastest === undefined || result.finishTimeMs < prevFastest;

    // Glicko-2 MMR update: treat all other finishers as opponents at default rating
    const currentRating: Glicko2Rating = {
      r: prev.rank.mmr,
      rd: 200,
      sigma: 0.06,
    };

    // Simulate opponent ratings (bots rated near default 1500 with moderate RD)
    const opponentPositions = Array.from({ length: result.totalPlayers - 1 }, (_, i) => ({
      position: i + 1 < result.position ? i + 1 : i + 2, // positions excluding ours
      r: 1500,
      rd: 200,
    }));

    const matchResults = raceToMatchResults(result.position, opponentPositions);
    const updatedRating = updateRating(currentRating, matchResults);
    const newTier = rankTierFromMmr(updatedRating.r);
    const prevTier = rankTierFromMmr(prev.rank.mmr);

    this.profile = {
      ...prev,
      xp: newXp,
      level: newLevel,
      coins: prev.coins + coinsGained,
      rank: {
        tier: newTier,
        mmr: Math.round(updatedRating.r),
      },
      stats: {
        ...prev.stats,
        wins: prev.stats.wins + (isWin ? 1 : 0),
        losses: prev.stats.losses + (isWin ? 0 : 1),
        totalRaces: prev.stats.totalRaces + 1,
        totalPlayTimeSec: prev.stats.totalPlayTimeSec + result.playTimeMs / 1000,
        fastestLaps: {
          ...prev.stats.fastestLaps,
          ...(newFastestLap ? { [result.trackId]: result.finishTimeMs } : {}),
        },
      },
    };

    this.notify();

    return {
      xpGained,
      coinsGained,
      leveledUp: newLevel > prevLevel,
      newLevel,
      prevLevel,
      newFastestLap,
      mmrDelta: Math.round(updatedRating.r - prev.rank.mmr),
      rankChanged: newTier !== prevTier,
      newRankTier: newTier,
    };
  }
}
