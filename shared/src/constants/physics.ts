/**
 * Physics constants shared between the client prediction world and the
 * server authoritative world. These MUST stay identical on both sides —
 * any divergence here directly causes visible reconciliation correction
 * (see TECHNICAL_DESIGN_DOCUMENT.md §6-7).
 */

/** Fixed simulation timestep, in seconds. Decoupled from render framerate. */
export const FIXED_TIMESTEP_SEC = 1 / 60;

/**
 * Arcade-tuned gravity (m/s^2), stronger than real-world (-9.81) to produce
 * punchier jumps/landings per the "fun over realism" pillar (GDD §12/TDD §6).
 */
export const GRAVITY_MPS2 = -9.81 * 2.2;

/** Number of suspension raycasts per vehicle (one per wheel). */
export const WHEEL_RAYCAST_COUNT = 4;

/** Angular velocity damping factor applied for a short window after landing. */
export const LANDING_STABILIZATION_DAMPING = 0.6;

/** Duration, in seconds, the landing stabilization damping is applied for. */
export const LANDING_STABILIZATION_WINDOW_SEC = 0.35;

/** Fraction of normal steering/pitch authority retained while airborne. */
export const AIR_CONTROL_AUTHORITY = 0.35;

/** Impulse scale applied to car-vs-car collisions (< 1 to avoid unfun spinouts). */
export const CAR_CAR_IMPULSE_SCALE = 0.55;

/** Impulse scale applied to car-vs-environment collisions (full physical response). */
export const CAR_ENVIRONMENT_IMPULSE_SCALE = 1.0;
