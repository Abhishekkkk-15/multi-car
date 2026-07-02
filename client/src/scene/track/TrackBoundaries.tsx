import { useEffect } from 'react';
import RAPIER from '@dimforge/rapier3d-compat';
import type { TrackDefinition } from '@multi-car/shared';
import type { PredictionWorld } from '../../sim/PredictionWorld';

export interface TrackBoundariesProps {
  track: TrackDefinition;
  physics: PredictionWorld;
}

/**
 * Creates Rapier static colliders from a TrackDefinition's hard boundary
 * volumes, and registers soft boundary zones with PredictionWorld for
 * drag-based slow-down.  Colliders are removed on unmount / track change.
 */
export function TrackBoundaries({ track, physics }: TrackBoundariesProps) {
  useEffect(() => {
    const world = physics.world;
    const hardBodies: RAPIER.RigidBody[] = [];
    const softZones: Array<{ center: [number, number, number]; halfExtents: [number, number, number] }> = [];

    for (const boundary of track.boundaries) {
      const { center, halfExtents, rotationY } = boundary.volume;
      const rot = rotationY ?? 0;

      if (boundary.type === 'hard') {
        const body = world.createRigidBody(
          RAPIER.RigidBodyDesc.fixed()
            .setTranslation(center[0], center[1], center[2])
            .setRotation({ x: 0, y: Math.sin(rot / 2), z: 0, w: Math.cos(rot / 2) }),
        );
        world.createCollider(RAPIER.ColliderDesc.cuboid(halfExtents[0], halfExtents[1], halfExtents[2]), body);
        hardBodies.push(body);
      } else {
        // Soft boundaries are handled via AABB position tests in PredictionWorld
        softZones.push({ center, halfExtents });
      }
    }

    physics.setSoftZones(softZones);

    return () => {
      physics.setSoftZones([]);
      for (const body of hardBodies) {
        if (body.isValid()) world.removeRigidBody(body);
      }
    };
  }, [track, physics]);

  return null;
}
