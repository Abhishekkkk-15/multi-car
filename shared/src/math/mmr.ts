/**
 * Glicko-2 rating system (Glickman 2012).
 * Reference: http://www.glicko.net/glicko/glicko2.pdf
 *
 * For use in ranked race results: each race is treated as N*(N-1)/2
 * pairwise head-to-head outcomes derived from finishing positions
 * (higher finish = win against all lower finishes).
 */

/** System constant τ — constrains how much volatility can change per period (0.3–1.2 typical) */
const TAU = 0.5;
const SCALE = 173.7178;
const DEFAULT_RATING = 1500;
const DEFAULT_RD = 350;
const DEFAULT_VOLATILITY = 0.06;
const CONVERGENCE_TOLERANCE = 1e-6;

export interface Glicko2Rating {
  /** Rating (r) — default 1500 */
  r: number;
  /** Rating deviation (RD) — default 350, lower = more certain */
  rd: number;
  /** Volatility (σ) — expected degree of fluctuation, default 0.06 */
  sigma: number;
}

export interface MatchResult {
  opponentR: number;
  opponentRd: number;
  /** 1 = win, 0.5 = draw, 0 = loss */
  score: number;
}

export function defaultRating(): Glicko2Rating {
  return { r: DEFAULT_RATING, rd: DEFAULT_RD, sigma: DEFAULT_VOLATILITY };
}

function g(phi: number): number {
  return 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI));
}

function E(mu: number, muj: number, phij: number): number {
  return 1 / (1 + Math.exp(-g(phij) * (mu - muj)));
}

/**
 * Update a player's Glicko-2 rating after a set of match results.
 * If results is empty, increases RD toward 350 (rating period with no games).
 */
export function updateRating(rating: Glicko2Rating, results: MatchResult[]): Glicko2Rating {
  const mu = (rating.r - DEFAULT_RATING) / SCALE;
  const phi = rating.rd / SCALE;

  // No games played — increase uncertainty
  if (results.length === 0) {
    const phiPrime = Math.sqrt(phi * phi + rating.sigma * rating.sigma);
    return { ...rating, rd: Math.min(SCALE * phiPrime, DEFAULT_RD) };
  }

  // Step 3: Compute v (estimated variance of team-player's rating)
  let v = 0;
  for (const result of results) {
    const muj = (result.opponentR - DEFAULT_RATING) / SCALE;
    const phij = result.opponentRd / SCALE;
    const gj = g(phij);
    const ej = E(mu, muj, phij);
    v += gj * gj * ej * (1 - ej);
  }
  v = 1 / v;

  // Step 4: Compute delta (estimated improvement)
  let delta = 0;
  for (const result of results) {
    const muj = (result.opponentR - DEFAULT_RATING) / SCALE;
    const phij = result.opponentRd / SCALE;
    const gj = g(phij);
    const ej = E(mu, muj, phij);
    delta += gj * (result.score - ej);
  }
  delta *= v;

  // Step 5: Compute new volatility (Illinois algorithm)
  const a = Math.log(rating.sigma * rating.sigma);
  const deltaSq = delta * delta;
  const phiSq = phi * phi;

  function f(x: number): number {
    const ex = Math.exp(x);
    const d = phiSq + v + ex;
    return (ex * (deltaSq - phiSq - v - ex)) / (2 * d * d) - (x - a) / (TAU * TAU);
  }

  let A = a;
  let B: number;
  if (deltaSq > phiSq + v) {
    B = Math.log(deltaSq - phiSq - v);
  } else {
    let k = 1;
    while (f(a - k * TAU) < 0) k++;
    B = a - k * TAU;
  }

  let fA = f(A);
  let fB = f(B);

  for (let iter = 0; iter < 100 && Math.abs(B - A) > CONVERGENCE_TOLERANCE; iter++) {
    const C = A + (A - B) * fA / (fB - fA);
    const fC = f(C);
    if (fC * fB <= 0) {
      A = B;
      fA = fB;
    } else {
      fA = fA / 2;
    }
    B = C;
    fB = fC;
  }

  const sigmaPrime = Math.exp(A / 2);

  // Step 6: New pre-rating-period deviation
  const phiStar = Math.sqrt(phiSq + sigmaPrime * sigmaPrime);

  // Step 7: Update rating and deviation
  const phiPrime = 1 / Math.sqrt(1 / (phiStar * phiStar) + 1 / v);
  let muPrime = mu;
  for (const result of results) {
    const muj = (result.opponentR - DEFAULT_RATING) / SCALE;
    const phij = result.opponentRd / SCALE;
    const gj = g(phij);
    const ej = E(mu, muj, phij);
    muPrime += phiPrime * phiPrime * gj * (result.score - ej);
  }

  return {
    r: Math.round((SCALE * muPrime + DEFAULT_RATING) * 100) / 100,
    rd: Math.round(SCALE * phiPrime * 100) / 100,
    sigma: Math.round(sigmaPrime * 1e6) / 1e6,
  };
}

/**
 * Convert finishing positions in a race to pairwise match results.
 * Position 1 = best. Returns results for the target player vs all others.
 */
export function raceToMatchResults(
  myPosition: number,
  opponentPositions: Array<{ position: number; r: number; rd: number }>,
): MatchResult[] {
  return opponentPositions.map((opp) => ({
    opponentR: opp.r,
    opponentRd: opp.rd,
    // Score: 1 if we finished ahead of them, 0 if behind, 0.5 if same (shouldn't happen)
    score: myPosition < opp.position ? 1 : myPosition > opp.position ? 0 : 0.5,
  }));
}

// ── Rank tiers ─────────────────────────────────────────────────────────────────

import type { RankTier } from '../schemas/profile.schema';
export type { RankTier };

interface TierThreshold {
  tier: RankTier;
  minMmr: number;
}

const TIER_THRESHOLDS: TierThreshold[] = [
  { tier: 'master',   minMmr: 2200 },
  { tier: 'diamond',  minMmr: 1900 },
  { tier: 'platinum', minMmr: 1650 },
  { tier: 'gold',     minMmr: 1450 },
  { tier: 'silver',   minMmr: 1250 },
  { tier: 'bronze',   minMmr: 0    },
];

export function rankTierFromMmr(r: number): RankTier {
  for (const { tier, minMmr } of TIER_THRESHOLDS) {
    if (r >= minMmr) return tier;
  }
  return 'bronze';
}

export function mmrProgressInTier(r: number): { pct: number; current: number; next: number } {
  const tier = rankTierFromMmr(r);
  const idx = TIER_THRESHOLDS.findIndex((t) => t.tier === tier);
  const curr = TIER_THRESHOLDS[idx]!.minMmr;
  const nextThreshold = idx > 0 ? TIER_THRESHOLDS[idx - 1]!.minMmr : curr + 300;
  return {
    pct: Math.min(100, Math.max(0, ((r - curr) / (nextThreshold - curr)) * 100)),
    current: curr,
    next: nextThreshold,
  };
}
