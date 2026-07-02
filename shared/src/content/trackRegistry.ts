import type { TrackDefinition } from '../schemas/track.schema';

const CITY_CIRCUIT_01: TrackDefinition = {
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
      { id: 'N_SC_MID',    position: [0,   0,  10] },
    ],
    edges: [
      { from: 'N_START',     to: 'N_BOT_RIGHT', isShortcut: false },
      { from: 'N_BOT_RIGHT', to: 'N_RIGHT',     isShortcut: false },
      { from: 'N_RIGHT',     to: 'N_TOP_RIGHT', isShortcut: false },
      { from: 'N_TOP_RIGHT', to: 'N_TOP',       isShortcut: false },
      { from: 'N_TOP',       to: 'N_TOP_LEFT',  isShortcut: false },
      { from: 'N_TOP_LEFT',  to: 'N_LEFT',      isShortcut: false },
      { from: 'N_LEFT',      to: 'N_BOT_LEFT',  isShortcut: false },
      { from: 'N_BOT_LEFT',  to: 'N_START',     isShortcut: false },
      { from: 'N_TOP_RIGHT', to: 'N_SC_MID',    isShortcut: true  },
      { from: 'N_SC_MID',    to: 'N_LEFT',      isShortcut: true  },
    ],
  },

  checkpoints: [
    { id: 'cp_start_finish', orderIndex: 0, routeNodeId: 'N_START',    volume: { center: [0,   1.5, -70], halfExtents: [7,   3, 1.5] } },
    { id: 'cp_right',        orderIndex: 1, routeNodeId: 'N_RIGHT',    volume: { center: [85,  1.5, -20], halfExtents: [1.5, 3, 7]   } },
    { id: 'cp_left',         orderIndex: 2, routeNodeId: 'N_LEFT',     volume: { center: [-85, 1.5,  10], halfExtents: [1.5, 3, 7]   } },
    { id: 'cp_bot_left',     orderIndex: 3, routeNodeId: 'N_BOT_LEFT', volume: { center: [-60, 1.5, -50], halfExtents: [7,   3, 1.5], rotationY: 0.4 } },
  ],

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

  boundaries: [
    { type: 'hard', volume: { center: [   0, 2, -80], halfExtents: [110, 4, 2] } },
    { type: 'hard', volume: { center: [   0, 2,  78], halfExtents: [110, 4, 2] } },
    { type: 'hard', volume: { center: [ 100, 2,   0], halfExtents: [2, 4, 90]  } },
    { type: 'hard', volume: { center: [-100, 2,   0], halfExtents: [2, 4, 90]  } },
    { type: 'soft', volume: { center: [   0, 1, -74], halfExtents: [110, 2, 3] } },
    { type: 'soft', volume: { center: [   0, 1,  72], halfExtents: [110, 2, 3] } },
    { type: 'soft', volume: { center: [  94, 1,   0], halfExtents: [3, 2, 90]  } },
    { type: 'soft', volume: { center: [ -94, 1,   0], halfExtents: [3, 2, 90]  } },
  ],

  sectors: [
    { id: 'sector_start',    bounds: { center: [ 28, 0, -67], halfExtents: [55, 30, 20] }, propBundlePath: '/assets/tracks/city_circuit_01/props/sector_start.glb'    },
    { id: 'sector_right',    bounds: { center: [ 82, 0,   5], halfExtents: [25, 30, 45] }, propBundlePath: '/assets/tracks/city_circuit_01/props/sector_right.glb'    },
    { id: 'sector_top',      bounds: { center: [ 10, 0,  65], halfExtents: [65, 30, 20] }, propBundlePath: '/assets/tracks/city_circuit_01/props/sector_top.glb'      },
    { id: 'sector_left',     bounds: { center: [-82, 0,  10], halfExtents: [25, 30, 60] }, propBundlePath: '/assets/tracks/city_circuit_01/props/sector_left.glb'     },
    { id: 'sector_bot_left', bounds: { center: [-30, 0, -60], halfExtents: [55, 30, 20] }, propBundlePath: '/assets/tracks/city_circuit_01/props/sector_bot_left.glb' },
  ],

  surfaceZones: [
    { surface: 'grass',   volume: { center: [  0,   0,   0], halfExtents: [110, 1, 90] } },
    { surface: 'asphalt', volume: { center: [ 28,   0, -67], halfExtents: [55,  1,  8] } },
    { surface: 'asphalt', volume: { center: [ 87,   0, -45], halfExtents: [8,   1, 25] } },
    { surface: 'asphalt', volume: { center: [ 78,   0,   5], halfExtents: [8,   1, 55] } },
    { surface: 'asphalt', volume: { center: [ 45,   0,  65], halfExtents: [50,  1,  8] } },
    { surface: 'asphalt', volume: { center: [-62,   0,  35], halfExtents: [8,   1, 35] } },
    { surface: 'asphalt', volume: { center: [-10,   0, -60], halfExtents: [55,  1,  8] } },
  ],
};

// ── Additional tracks — share city_circuit_01 route graph; differ in physics/art ──

const DESERT_CANYON_01: TrackDefinition = {
  id: 'desert_canyon_01',
  displayName: 'Desert Canyon',
  biome: 'desert',
  sceneAssetPath: '/assets/tracks/desert_canyon_01/scene.glb',
  hdriPath: '/assets/hdri/desert_noon.hdr',
  routeGraph: CITY_CIRCUIT_01.routeGraph,
  checkpoints: CITY_CIRCUIT_01.checkpoints,
  startGrid: CITY_CIRCUIT_01.startGrid,
  boundaries: CITY_CIRCUIT_01.boundaries,
  sectors: CITY_CIRCUIT_01.sectors.map((s) => ({ ...s, propBundlePath: s.propBundlePath.replace('city_circuit_01', 'desert_canyon_01') })),
  surfaceZones: CITY_CIRCUIT_01.surfaceZones.map((z) => ({
    ...z,
    surface: z.surface === 'grass' ? 'sand' : z.surface,
  })),
};

const SNOW_PEAK_01: TrackDefinition = {
  id: 'snow_peak_01',
  displayName: 'Snow Peak',
  biome: 'snow',
  sceneAssetPath: '/assets/tracks/snow_peak_01/scene.glb',
  hdriPath: '/assets/hdri/arctic_overcast.hdr',
  routeGraph: CITY_CIRCUIT_01.routeGraph,
  checkpoints: CITY_CIRCUIT_01.checkpoints,
  startGrid: CITY_CIRCUIT_01.startGrid,
  boundaries: CITY_CIRCUIT_01.boundaries,
  sectors: CITY_CIRCUIT_01.sectors.map((s) => ({ ...s, propBundlePath: s.propBundlePath.replace('city_circuit_01', 'snow_peak_01') })),
  surfaceZones: CITY_CIRCUIT_01.surfaceZones.map((z) => ({
    ...z,
    surface: z.surface === 'grass' ? 'snow' : z.surface === 'asphalt' ? 'ice' : z.surface,
  })),
};

const MOUNTAIN_RIDGE_01: TrackDefinition = {
  id: 'mountain_ridge_01',
  displayName: 'Mountain Ridge',
  biome: 'mountain',
  sceneAssetPath: '/assets/tracks/mountain_ridge_01/scene.glb',
  hdriPath: '/assets/hdri/mountain_clear.hdr',
  routeGraph: CITY_CIRCUIT_01.routeGraph,
  checkpoints: CITY_CIRCUIT_01.checkpoints,
  startGrid: CITY_CIRCUIT_01.startGrid,
  boundaries: CITY_CIRCUIT_01.boundaries,
  sectors: CITY_CIRCUIT_01.sectors.map((s) => ({ ...s, propBundlePath: s.propBundlePath.replace('city_circuit_01', 'mountain_ridge_01') })),
  surfaceZones: CITY_CIRCUIT_01.surfaceZones.map((z) => ({
    ...z,
    surface: z.surface === 'grass' ? 'dirt' : z.surface,
  })),
};

const NIGHT_CITY_02: TrackDefinition = {
  id: 'night_city_02',
  displayName: 'Night City',
  biome: 'city',
  sceneAssetPath: '/assets/tracks/night_city_02/scene.glb',
  hdriPath: '/assets/hdri/night_neon.hdr',
  routeGraph: CITY_CIRCUIT_01.routeGraph,
  checkpoints: CITY_CIRCUIT_01.checkpoints,
  startGrid: CITY_CIRCUIT_01.startGrid,
  boundaries: CITY_CIRCUIT_01.boundaries,
  sectors: CITY_CIRCUIT_01.sectors.map((s) => ({ ...s, propBundlePath: s.propBundlePath.replace('city_circuit_01', 'night_city_02') })),
  surfaceZones: CITY_CIRCUIT_01.surfaceZones,
};

const REGISTRY: Record<string, TrackDefinition> = {
  city_circuit_01: CITY_CIRCUIT_01,
  desert_canyon_01: DESERT_CANYON_01,
  snow_peak_01: SNOW_PEAK_01,
  mountain_ridge_01: MOUNTAIN_RIDGE_01,
  night_city_02: NIGHT_CITY_02,
};

export function getTrackDefinition(id: string): TrackDefinition {
  const track = REGISTRY[id];
  if (!track) throw new Error(`No track registered with id "${id}"`);
  return track;
}

export function listTrackDefinitions(): TrackDefinition[] {
  return Object.values(REGISTRY);
}
