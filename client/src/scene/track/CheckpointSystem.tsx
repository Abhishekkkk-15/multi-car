import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { TrackDefinition, Checkpoint } from '@multi-car/shared';
import {
  isValidNextCheckpoint,
  applyCheckpointCrossing,
  type CheckpointProgress,
} from '@multi-car/shared';

export interface CheckpointEvent {
  checkpoint: Checkpoint;
  progress: CheckpointProgress;
  isLapComplete: boolean;
}

export interface CheckpointSystemProps {
  track: TrackDefinition;
  vehicleRef: React.RefObject<THREE.Object3D | null>;
  onCheckpoint?: (event: CheckpointEvent) => void;
}

const _vehiclePos = new THREE.Vector3();
const _cpCenter   = new THREE.Vector3();
const _cpQuat     = new THREE.Quaternion();
const _localPos   = new THREE.Vector3();
const _yAxis      = new THREE.Vector3(0, 1, 0);

/** AABB-in-OBB test: transforms world pos into checkpoint local space then checks extents. */
function isInsideVolume(
  pos: THREE.Vector3,
  center: [number, number, number],
  halfExtents: [number, number, number],
  rotationY = 0,
): boolean {
  _cpCenter.set(center[0], center[1], center[2]);
  _cpQuat.setFromAxisAngle(_yAxis, -rotationY);
  _localPos.copy(pos).sub(_cpCenter).applyQuaternion(_cpQuat);

  return (
    Math.abs(_localPos.x) <= halfExtents[0] &&
    Math.abs(_localPos.y) <= halfExtents[1] &&
    Math.abs(_localPos.z) <= halfExtents[2]
  );
}

/**
 * Fires `onCheckpoint` whenever the tracked vehicle enters a checkpoint volume.
 * Uses `isValidNextCheckpoint` (shared, server-authoritative logic) to filter
 * illegal crossings — same rule runs on server in Phase 7 (TDD §7.2).
 */
export function CheckpointSystem({ track, vehicleRef, onCheckpoint }: CheckpointSystemProps) {
  const progressRef = useRef<CheckpointProgress>({
    lastCheckpointOrderIndex: -1,
    lapsCompleted: 0,
  });

  // Prevents re-triggering while the vehicle stays inside the same volume
  const insideSetRef = useRef<Set<string>>(new Set());

  useFrame(() => {
    const vehicle = vehicleRef.current;
    if (!vehicle) return;

    _vehiclePos.setFromMatrixPosition(vehicle.matrixWorld);

    for (const cp of track.checkpoints) {
      const { center, halfExtents, rotationY } = cp.volume;
      const inside = isInsideVolume(_vehiclePos, center, halfExtents, rotationY ?? 0);
      const wasInside = insideSetRef.current.has(cp.id);

      if (inside && !wasInside) {
        insideSetRef.current.add(cp.id);

        // Validate crossing using shared anti-cheat logic
        if (isValidNextCheckpoint(track, progressRef.current, cp.id)) {
          const prevLaps = progressRef.current.lapsCompleted;
          const nextProgress = applyCheckpointCrossing(
            progressRef.current,
            cp,
            track.checkpoints.length,
          );
          progressRef.current = nextProgress;

          const isLapComplete = nextProgress.lapsCompleted > prevLaps;
          onCheckpoint?.({ checkpoint: cp, progress: nextProgress, isLapComplete });

          if (isLapComplete) {
            insideSetRef.current.clear();
          }
        }
      } else if (!inside && wasInside) {
        insideSetRef.current.delete(cp.id);
      }
    }
  });

  return null;
}
