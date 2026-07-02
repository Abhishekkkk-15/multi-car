import type { Checkpoint, TrackDefinition } from '../schemas/track.schema';

export interface CheckpointProgress {
  /** -1 before the player has crossed any checkpoint this race. */
  lastCheckpointOrderIndex: number;
  lapsCompleted: number;
}

/**
 * Server-authoritative checkpoint validation (TDD §5/§7.2, ARCHITECTURE.md §9).
 * A crossing is legal if it is the next checkpoint in sequence, OR the
 * player's current route node connects to the target checkpoint's route
 * node via a route-graph edge flagged `isShortcut`. Client-reported
 * checkpoint events are never trusted directly — this function is the
 * single source of truth, run server-side.
 */
export function isValidNextCheckpoint(
  track: TrackDefinition,
  progress: CheckpointProgress,
  nextCheckpointId: string,
): boolean {
  const next = track.checkpoints.find((c) => c.id === nextCheckpointId);
  if (!next) return false;

  const totalCheckpoints = track.checkpoints.length;
  const expectedOrderIndex = (progress.lastCheckpointOrderIndex + 1) % totalCheckpoints;

  if (next.orderIndex === expectedOrderIndex) {
    return true;
  }

  const currentCheckpoint = track.checkpoints.find(
    (c) => c.orderIndex === progress.lastCheckpointOrderIndex,
  );
  if (!currentCheckpoint) return false;

  return track.routeGraph.edges.some(
    (edge) =>
      edge.isShortcut &&
      edge.from === currentCheckpoint.routeNodeId &&
      edge.to === next.routeNodeId,
  );
}

/** Applies a validated checkpoint crossing, returning the next progress state. */
export function applyCheckpointCrossing(
  progress: CheckpointProgress,
  crossedCheckpoint: Checkpoint,
  totalCheckpoints: number,
): CheckpointProgress {
  const completedLap = crossedCheckpoint.orderIndex === totalCheckpoints - 1;
  return {
    lastCheckpointOrderIndex: crossedCheckpoint.orderIndex,
    lapsCompleted: progress.lapsCompleted + (completedLap ? 1 : 0),
  };
}
