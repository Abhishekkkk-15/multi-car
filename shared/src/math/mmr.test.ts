import { describe, it, expect } from 'vitest';
import {
  updateRating,
  raceToMatchResults,
  rankTierFromMmr,
  mmrProgressInTier,
  defaultRating,
} from './mmr';

/**
 * Known test vectors from Glickman's Glicko-2 paper (2012), Example 1:
 * Player: r=1500, RD=200, σ=0.06
 * Opponents: (1400, 30), (1550, 100), (1700, 300)
 * Results: win, loss, loss
 * Expected: r≈1464.06, RD≈151.52, σ≈0.05999 (rounded from paper)
 */
describe('Glicko-2 updateRating', () => {
  const player = { r: 1500, rd: 200, sigma: 0.06 };

  const results = [
    { opponentR: 1400, opponentRd: 30,  score: 1 },
    { opponentR: 1550, opponentRd: 100, score: 0 },
    { opponentR: 1700, opponentRd: 300, score: 0 },
  ];

  it('produces rating close to Glickman paper example (~1464)', () => {
    const updated = updateRating(player, results);
    expect(updated.r).toBeCloseTo(1464.06, 0); // ±1
  });

  it('produces RD close to Glickman paper example (~152)', () => {
    const updated = updateRating(player, results);
    expect(updated.rd).toBeCloseTo(151.52, 0); // ±1
  });

  it('volatility stays near 0.06 (stable player)', () => {
    const updated = updateRating(player, results);
    expect(updated.sigma).toBeCloseTo(0.06, 2);
  });

  it('winning increases rating', () => {
    const allWins = [
      { opponentR: 1500, opponentRd: 200, score: 1 },
      { opponentR: 1500, opponentRd: 200, score: 1 },
    ];
    const updated = updateRating(player, allWins);
    expect(updated.r).toBeGreaterThan(player.r);
  });

  it('losing decreases rating', () => {
    const allLosses = [
      { opponentR: 1500, opponentRd: 200, score: 0 },
      { opponentR: 1500, opponentRd: 200, score: 0 },
    ];
    const updated = updateRating(player, allLosses);
    expect(updated.r).toBeLessThan(player.r);
  });

  it('decreases uncertainty (RD) after playing games', () => {
    const updated = updateRating(player, results);
    expect(updated.rd).toBeLessThan(player.rd);
  });

  it('increases RD when no games played (uncertainty grows)', () => {
    const updated = updateRating(player, []);
    expect(updated.rd).toBeGreaterThan(player.rd);
  });

  it('default rating has correct initial values', () => {
    const d = defaultRating();
    expect(d.r).toBe(1500);
    expect(d.rd).toBe(350);
    expect(d.sigma).toBe(0.06);
  });
});

describe('raceToMatchResults', () => {
  it('assigns win score against all players with worse position', () => {
    const results = raceToMatchResults(1, [
      { position: 2, r: 1500, rd: 200 },
      { position: 3, r: 1500, rd: 200 },
    ]);
    expect(results.every((r) => r.score === 1)).toBe(true);
  });

  it('assigns loss score against players with better position', () => {
    const results = raceToMatchResults(4, [
      { position: 1, r: 1500, rd: 200 },
      { position: 2, r: 1500, rd: 200 },
    ]);
    expect(results.every((r) => r.score === 0)).toBe(true);
  });

  it('mixed positions produce mixed scores', () => {
    const results = raceToMatchResults(3, [
      { position: 1, r: 1500, rd: 200 },
      { position: 5, r: 1500, rd: 200 },
    ]);
    expect(results[0]!.score).toBe(0); // lost to p1
    expect(results[1]!.score).toBe(1); // beat p5
  });
});

describe('rankTierFromMmr', () => {
  it('maps default MMR (1500) to gold', () => {
    expect(rankTierFromMmr(1500)).toBe('gold');
  });

  it('maps 1000 to bronze', () => {
    expect(rankTierFromMmr(1000)).toBe('bronze');
  });

  it('maps 2200 to master', () => {
    expect(rankTierFromMmr(2200)).toBe('master');
  });

  it('maps 1900 to diamond', () => {
    expect(rankTierFromMmr(1900)).toBe('diamond');
  });
});

describe('mmrProgressInTier', () => {
  it('returns 0% at tier floor', () => {
    const { pct } = mmrProgressInTier(1250);
    expect(pct).toBeCloseTo(0, 0);
  });

  it('returns progress between tiers', () => {
    const { pct } = mmrProgressInTier(1350);
    expect(pct).toBeGreaterThan(0);
    expect(pct).toBeLessThan(100);
  });
});
