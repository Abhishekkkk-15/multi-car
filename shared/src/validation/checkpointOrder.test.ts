import { describe, expect, it } from 'vitest';
import type { TrackDefinition } from '../schemas/track.schema';
import { applyCheckpointCrossing, isValidNextCheckpoint } from './checkpointOrder';

const zeroVolume = {
  center: [0, 0, 0] as [number, number, number],
  halfExtents: [1, 1, 1] as [number, number, number],
};

const testTrack: TrackDefinition = {
  id: 'test_track',
  displayName: 'Test Track',
  biome: 'city',
  sceneAssetPath: 'test.glb',
  hdriPath: 'test.hdr',
  routeGraph: {
    nodes: [
      { id: 'n0', position: [0, 0, 0] },
      { id: 'n1', position: [10, 0, 0] },
      { id: 'n2', position: [20, 0, 0] },
      { id: 'n3', position: [30, 0, 0] },
    ],
    edges: [
      { from: 'n0', to: 'n1', isShortcut: false },
      { from: 'n1', to: 'n2', isShortcut: false },
      { from: 'n2', to: 'n3', isShortcut: false },
      { from: 'n3', to: 'n0', isShortcut: false },
      // shortcut: skip directly from n0 to n2
      { from: 'n0', to: 'n2', isShortcut: true },
    ],
  },
  checkpoints: [
    { id: 'cp0', orderIndex: 0, volume: zeroVolume, routeNodeId: 'n0' },
    { id: 'cp1', orderIndex: 1, volume: zeroVolume, routeNodeId: 'n1' },
    { id: 'cp2', orderIndex: 2, volume: zeroVolume, routeNodeId: 'n2' },
    { id: 'cp3', orderIndex: 3, volume: zeroVolume, routeNodeId: 'n3' },
  ],
  startGrid: [{ position: [0, 0, 0], rotationY: 0 }],
  boundaries: [],
  sectors: [],
  surfaceZones: [],
};

describe('isValidNextCheckpoint', () => {
  it('accepts the next checkpoint in sequence', () => {
    const progress = { lastCheckpointOrderIndex: 0, lapsCompleted: 0 };
    expect(isValidNextCheckpoint(testTrack, progress, 'cp1')).toBe(true);
  });

  it('rejects skipping ahead without a shortcut edge', () => {
    const progress = { lastCheckpointOrderIndex: 1, lapsCompleted: 0 };
    expect(isValidNextCheckpoint(testTrack, progress, 'cp3')).toBe(false);
  });

  it('accepts a shortcut edge that legally skips intermediate checkpoints', () => {
    const progress = { lastCheckpointOrderIndex: 0, lapsCompleted: 0 };
    expect(isValidNextCheckpoint(testTrack, progress, 'cp2')).toBe(true);
  });

  it('rejects an unknown checkpoint id', () => {
    const progress = { lastCheckpointOrderIndex: 0, lapsCompleted: 0 };
    expect(isValidNextCheckpoint(testTrack, progress, 'does_not_exist')).toBe(false);
  });

  it('wraps around to checkpoint 0 to complete a lap', () => {
    const progress = { lastCheckpointOrderIndex: 3, lapsCompleted: 0 };
    expect(isValidNextCheckpoint(testTrack, progress, 'cp0')).toBe(true);
  });
});

describe('applyCheckpointCrossing', () => {
  it('increments lapsCompleted only when crossing the final checkpoint', () => {
    const progress = { lastCheckpointOrderIndex: 2, lapsCompleted: 0 };
    const finalCheckpoint = testTrack.checkpoints[3]!;
    const result = applyCheckpointCrossing(progress, finalCheckpoint, testTrack.checkpoints.length);
    expect(result.lapsCompleted).toBe(1);
    expect(result.lastCheckpointOrderIndex).toBe(3);
  });

  it('does not increment lapsCompleted on a non-final checkpoint', () => {
    const progress = { lastCheckpointOrderIndex: 0, lapsCompleted: 0 };
    const midCheckpoint = testTrack.checkpoints[1]!;
    const result = applyCheckpointCrossing(progress, midCheckpoint, testTrack.checkpoints.length);
    expect(result.lapsCompleted).toBe(0);
  });
});
