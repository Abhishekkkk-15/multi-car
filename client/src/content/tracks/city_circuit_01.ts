import type { TrackDefinition } from '@multi-car/shared';

/**
 * City Circuit — first production track (Phase 5).
 * Layout follows the same Catmull-Rom control points as the graybox loop so
 * the Phase 4 physics world stays compatible while the visual layer is fully
 * replaced by CityTrackRenderer.
 *
 * Route graph includes one shortcut: branches at N_TOP_RIGHT, cuts diagonally
 * through the city centre, rejoins at N_LEFT — both paths still pass CP1
 * (right side) then CP2 (left side), so the checkpoint order is valid.
 */
export const cityCircuit01: TrackDefinition = {
  id: 'city_circuit_01',
  displayName: 'City Circuit',
  biome: 'city',
  sceneAssetPath: '/assets/tracks/city_circuit_01/scene.glb',
  hdriPath: '/assets/hdri/city_dusk.hdr',

  routeGraph: {
    nodes: [
      { id: 'N_START',     position: [0,   0, -70] },
      { id: 'N_BOT_RIGHT', position: [55,  0, -65] },
      { id: 'N_RIGHT',     position: [85,  0, -20] },
      { id: 'N_TOP_RIGHT', position: [70,  0,  30] },
      { id: 'N_TOP',       position: [20,  0,  65] },
      { id: 'N_TOP_LEFT',  position: [-40, 0,  60] },
      { id: 'N_LEFT',      position: [-85, 0,  10] },
      { id: 'N_BOT_LEFT',  position: [-60, 0, -50] },
      { id: 'N_SC_MID',    position: [0,   0,  10] }, // shortcut midpoint
    ],
    edges: [
      // ── Main loop ─────────────────────────────────────────────────────────
      { from: 'N_START',     to: 'N_BOT_RIGHT', isShortcut: false },
      { from: 'N_BOT_RIGHT', to: 'N_RIGHT',     isShortcut: false },
      { from: 'N_RIGHT',     to: 'N_TOP_RIGHT', isShortcut: false },
      { from: 'N_TOP_RIGHT', to: 'N_TOP',       isShortcut: false },
      { from: 'N_TOP',       to: 'N_TOP_LEFT',  isShortcut: false },
      { from: 'N_TOP_LEFT',  to: 'N_LEFT',      isShortcut: false },
      { from: 'N_LEFT',      to: 'N_BOT_LEFT',  isShortcut: false },
      { from: 'N_BOT_LEFT',  to: 'N_START',     isShortcut: false },
      // ── Shortcut: top-right → centre → left (saves ~40% distance) ────────
      { from: 'N_TOP_RIGHT', to: 'N_SC_MID', isShortcut: true },
      { from: 'N_SC_MID',    to: 'N_LEFT',   isShortcut: true },
    ],
  },

  /**
   * Four sequential checkpoints.  Both the main route and the shortcut must
   * pass CP1 (right side) before the fork and CP2 (left side) after the
   * merge — so checkpoint order is valid on either path.
   *
   * volume: { center [x,y,z], halfExtents [x,y,z], rotationY? }
   * The road is 10 m wide; half-extents of 7×3×1 catch any vehicle crossing.
   */
  checkpoints: [
    {
      id: 'cp_start_finish',
      orderIndex: 0,
      routeNodeId: 'N_START',
      volume: {
        center: [0, 1.5, -70],
        halfExtents: [7, 3, 1.5],
      },
    },
    {
      id: 'cp_right',
      orderIndex: 1,
      routeNodeId: 'N_RIGHT',
      volume: {
        center: [85, 1.5, -20],
        halfExtents: [1.5, 3, 7],
      },
    },
    {
      id: 'cp_left',
      orderIndex: 2,
      routeNodeId: 'N_LEFT',
      volume: {
        center: [-85, 1.5, 10],
        halfExtents: [1.5, 3, 7],
      },
    },
    {
      id: 'cp_bot_left',
      orderIndex: 3,
      routeNodeId: 'N_BOT_LEFT',
      volume: {
        center: [-60, 1.5, -50],
        halfExtents: [7, 3, 1.5],
        rotationY: 0.4,
      },
    },
  ],

  /** 8-car grid, 2 columns, pointing in the +Z direction from the start line. */
  startGrid: [
    { position: [-2,  0, -60], rotationY: 0 },
    { position: [ 2,  0, -60], rotationY: 0 },
    { position: [-2,  0, -54], rotationY: 0 },
    { position: [ 2,  0, -54], rotationY: 0 },
    { position: [-2,  0, -48], rotationY: 0 },
    { position: [ 2,  0, -48], rotationY: 0 },
    { position: [-2,  0, -42], rotationY: 0 },
    { position: [ 2,  0, -42], rotationY: 0 },
  ],

  /**
   * Boundaries.  Hard boundaries map to solid Rapier colliders; soft
   * boundaries apply a drag/slow-down force when the vehicle overlaps them.
   * All boundaries are long boxes parallel to the road edge (+/- 6 m from
   * road centre = 1 m outside the 5 m half-width barrier row).
   */
  boundaries: [
    // Outer hard walls (wide rectangular volumes enclosing the whole circuit)
    { type: 'hard', volume: { center: [  0, 2, -80], halfExtents: [110, 4, 2] } },
    { type: 'hard', volume: { center: [  0, 2,  78], halfExtents: [110, 4, 2] } },
    { type: 'hard', volume: { center: [100, 2,   0], halfExtents: [2, 4, 90]  } },
    { type: 'hard', volume: { center: [-100,2,   0], halfExtents: [2, 4, 90]  } },
    // Soft run-off zones just inside the hard walls
    { type: 'soft', volume: { center: [  0, 1, -74], halfExtents: [110, 2, 3] } },
    { type: 'soft', volume: { center: [  0, 1,  72], halfExtents: [110, 2, 3] } },
    { type: 'soft', volume: { center: [ 94, 1,   0], halfExtents: [3, 2, 90]  } },
    { type: 'soft', volume: { center: [-94, 1,   0], halfExtents: [3, 2, 90]  } },
  ],

  /**
   * Track sectors for prop streaming (SectorStreamer).  Each sector covers
   * a portion of the circuit; only sectors within activationRadius of the
   * camera are mounted.
   */
  sectors: [
    {
      id: 'sector_start',
      bounds: { center: [28, 0, -67], halfExtents: [55, 30, 20] },
      propBundlePath: '/assets/tracks/city_circuit_01/props/sector_start.glb',
    },
    {
      id: 'sector_right',
      bounds: { center: [82, 0, 5],   halfExtents: [25, 30, 45] },
      propBundlePath: '/assets/tracks/city_circuit_01/props/sector_right.glb',
    },
    {
      id: 'sector_top',
      bounds: { center: [10, 0, 65],  halfExtents: [65, 30, 20] },
      propBundlePath: '/assets/tracks/city_circuit_01/props/sector_top.glb',
    },
    {
      id: 'sector_left',
      bounds: { center: [-82, 0, 10], halfExtents: [25, 30, 60] },
      propBundlePath: '/assets/tracks/city_circuit_01/props/sector_left.glb',
    },
    {
      id: 'sector_bot_left',
      bounds: { center: [-30, 0, -60], halfExtents: [55, 30, 20] },
      propBundlePath: '/assets/tracks/city_circuit_01/props/sector_bot_left.glb',
    },
  ],

  surfaceZones: [
    // Default is asphalt — only override non-road areas
    { surface: 'grass', volume: { center: [0, 0, 0], halfExtents: [110, 1, 90] } },
    // Road surface overrides (approximated as wide strips along the spline)
    { surface: 'asphalt', volume: { center: [28,  0, -67], halfExtents: [55, 1, 8] } },
    { surface: 'asphalt', volume: { center: [87,  0, -45], halfExtents: [8,  1, 25] } },
    { surface: 'asphalt', volume: { center: [78,  0,  5],  halfExtents: [8,  1, 55] } },
    { surface: 'asphalt', volume: { center: [45,  0,  65], halfExtents: [50, 1, 8]  } },
    { surface: 'asphalt', volume: { center: [-62, 0,  35], halfExtents: [8,  1, 35] } },
    { surface: 'asphalt', volume: { center: [-10, 0, -60], halfExtents: [55, 1, 8]  } },
  ],
};
