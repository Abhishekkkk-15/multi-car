import { z } from 'zod';

export const rankTierSchema = z.enum(['bronze', 'silver', 'gold', 'platinum', 'diamond', 'master']);
export type RankTier = z.infer<typeof rankTierSchema>;

export const vehicleCustomizationSchema = z.object({
  paint: z.string().optional(),
  wheels: z.string().optional(),
  decals: z.array(z.string()).default([]),
  neonColor: z.string().optional(),
  plateText: z.string().max(8).optional(),
});
export type VehicleCustomization = z.infer<typeof vehicleCustomizationSchema>;

/**
 * Player profile shape (TDD §11, GDD §9). Realized today as an in-memory
 * repository (ARCHITECTURE.md §6) — this schema is what a future
 * database-backed implementation must satisfy, unchanged.
 */
export const playerProfileSchema = z.object({
  id: z.string().min(1),
  username: z.string().min(1).max(20),
  xp: z.number().nonnegative(),
  level: z.number().int().nonnegative(),
  coins: z.number().nonnegative(),
  stats: z.object({
    wins: z.number().int().nonnegative(),
    losses: z.number().int().nonnegative(),
    totalRaces: z.number().int().nonnegative(),
    totalPlayTimeSec: z.number().nonnegative(),
    fastestLaps: z.record(z.string(), z.number().positive()),
  }),
  rank: z.object({
    tier: rankTierSchema,
    mmr: z.number(),
  }),
  garage: z.object({
    ownedVehicleIds: z.array(z.string()),
    customizations: z.record(z.string(), vehicleCustomizationSchema),
  }),
});

export type PlayerProfile = z.infer<typeof playerProfileSchema>;
