import { useFrame } from '@react-three/fiber';
import { useRef, useState, type ReactNode } from 'react';
import type { TrackSector } from './GrayboxLoop';

export interface SectorStreamerProps {
  sectors: TrackSector[];
  activationRadius: number;
  children: (sectorId: string) => ReactNode;
}

function sectorSetsEqual(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const value of a) {
    if (!b.has(value)) return false;
  }
  return true;
}

/**
 * Generic camera-distance-based mount/unmount scaffold (TDD §5/§13).
 * Sectors govern *prop* streaming only — core track/collision geometry
 * is always loaded (see GrayboxLoop). Phase 2 proves the mechanism
 * against synthetic sectors; Phase 5 drives it from real
 * TrackDefinition.sectors and swaps `children` for the real prop bundle
 * loader (TDD §10 asset pipeline).
 */
export function SectorStreamer({ sectors, activationRadius, children }: SectorStreamerProps) {
  const [activeSectorIds, setActiveSectorIds] = useState<string[]>(() => sectors.map((s) => s.id));
  const activeSetRef = useRef(new Set(activeSectorIds));

  useFrame((state) => {
    const cameraPos = state.camera.position;
    const nextActive = new Set<string>();
    for (const sector of sectors) {
      if (cameraPos.distanceTo(sector.center) <= activationRadius + sector.radius) {
        nextActive.add(sector.id);
      }
    }
    if (!sectorSetsEqual(nextActive, activeSetRef.current)) {
      activeSetRef.current = nextActive;
      setActiveSectorIds(Array.from(nextActive));
    }
  });

  return (
    <>
      {activeSectorIds.map((id) => (
        <group key={id}>{children(id)}</group>
      ))}
    </>
  );
}
