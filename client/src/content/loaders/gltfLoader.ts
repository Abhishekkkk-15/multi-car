import { useGLTF } from '@react-three/drei';
import type { GLTF } from 'three-stdlib';
import { getVehicleDefinition } from '../vehicles/manifest';

export type VehicleLodLevel = 0 | 1 | 2;

function resolveVehicleModelPath(vehicleId: string, lod: VehicleLodLevel): string {
  const def = getVehicleDefinition(vehicleId);
  if (lod === 0) return def.assets.modelPath;
  return lod === 1 ? def.assets.lodPaths[0] : def.assets.lodPaths[1];
}

/** Suspense-friendly GLTF load for a vehicle at a given LOD level, cached by drei. */
export function useVehicleGLTF(vehicleId: string, lod: VehicleLodLevel): GLTF {
  return useGLTF(resolveVehicleModelPath(vehicleId, lod)) as GLTF;
}

/** Warms drei's GLTF cache for all three LOD levels — call from a loading screen/garage preload step. */
export function preloadVehicle(vehicleId: string): void {
  const def = getVehicleDefinition(vehicleId);
  useGLTF.preload(def.assets.modelPath);
  useGLTF.preload(def.assets.lodPaths[0]);
  useGLTF.preload(def.assets.lodPaths[1]);
}
