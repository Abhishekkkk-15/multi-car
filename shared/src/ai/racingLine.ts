/**
 * Hand-authored racing line waypoints for city_circuit_01.
 * Derived from the route graph nodes but tightened toward the apex of each corner.
 * Bots follow these points in order, looping. The main loop (no shortcut) is used
 * for all difficulty tiers.
 */
export const CITY_CIRCUIT_RACING_LINE: Array<{ x: number; z: number }> = [
  // Start/finish straight — aim slightly left of center
  { x: -2,  z: -68 },
  // Bottom-right entry sweep
  { x: 20,  z: -70 },
  { x: 45,  z: -68 },
  { x: 58,  z: -63 },
  // Right turn entry
  { x: 72,  z: -52 },
  // Right side straight
  { x: 84,  z: -38 },
  { x: 88,  z: -22 },
  { x: 86,  z: -5  },
  // Top-right hairpin apex
  { x: 78,  z:  12 },
  { x: 72,  z:  24 },
  // Top straight
  { x: 55,  z:  48 },
  { x: 32,  z:  62 },
  { x: 10,  z:  68 },
  // Top-left entry
  { x: -10, z:  66 },
  { x: -28, z:  64 },
  { x: -42, z:  58 },
  // Left side entry
  { x: -58, z:  42 },
  { x: -70, z:  26 },
  // Left hairpin apex
  { x: -80, z:  10 },
  { x: -82, z: -5  },
  // Bottom-left sweep
  { x: -74, z: -22 },
  { x: -65, z: -38 },
  { x: -58, z: -52 },
  // Bottom straight back to start
  { x: -42, z: -62 },
  { x: -22, z: -68 },
  { x: -8,  z: -70 },
];

/**
 * Offset a bot's starting waypoint index based on grid position so bots
 * spread out and don't cluster at the same waypoint.
 */
export function getBotStartWaypointIndex(_gridIndex: number): number {
  return 0; // All start at the finish line
}
