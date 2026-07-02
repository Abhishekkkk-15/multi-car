import { useMemo, useRef } from 'react';
import { Detailed } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { getVehicleDefinition } from '../../content/vehicles/manifest';
import { useVehicleGLTF, type VehicleLodLevel } from '../../content/loaders/gltfLoader';

export type WheelPosition = 'frontLeft' | 'frontRight' | 'rearLeft' | 'rearRight';
export type WheelBindings = Record<WheelPosition, THREE.Object3D | null>;

const WHEEL_POSITIONS: WheelPosition[] = ['frontLeft', 'frontRight', 'rearLeft', 'rearRight'];

function preparePaintedClone(source: THREE.Object3D, paintMaterialName: string, paintHex: string): THREE.Object3D {
  const clone = source.clone(true);
  const paintColor = new THREE.Color(paintHex);

  clone.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.castShadow = true;
    child.receiveShadow = true;

    const materials = Array.isArray(child.material) ? child.material : [child.material];
    const nextMaterials = materials.map((mat) => {
      if (mat.name !== paintMaterialName || !(mat instanceof THREE.MeshStandardMaterial)) return mat;
      const painted = mat.clone();
      painted.color.copy(paintColor);
      return painted;
    });
    child.material = Array.isArray(child.material) ? nextMaterials : (nextMaterials[0] ?? child.material);
  });

  return clone;
}

/** Locates each wheel's root object by name (TDD §4 wheelBoneNames). Missing bones warn, never crash or fake a bone. */
function resolveWheelBindings(scene: THREE.Object3D, wheelBoneNames: string[]): WheelBindings {
  const bindings = {} as WheelBindings;
  WHEEL_POSITIONS.forEach((position, i) => {
    const name = wheelBoneNames[i];
    const found = name ? scene.getObjectByName(name) : undefined;
    if (!found) {
      console.warn(`[VehicleRig] wheel bone "${name}" not found in model for position "${position}"`);
    }
    bindings[position] = found ?? null;
  });
  return bindings;
}

interface VehicleLodMeshProps {
  vehicleId: string;
  lod: VehicleLodLevel;
  paintHex: string;
  paintMaterialName: string;
  onWheelsResolved?: (wheels: WheelBindings) => void;
}

function VehicleLodMesh({ vehicleId, lod, paintHex, paintMaterialName, onWheelsResolved }: VehicleLodMeshProps) {
  const gltf = useVehicleGLTF(vehicleId, lod);

  const prepared = useMemo(() => {
    const clone = preparePaintedClone(gltf.scene, paintMaterialName, paintHex);
    if (lod === 0) {
      const def = getVehicleDefinition(vehicleId);
      onWheelsResolved?.(resolveWheelBindings(clone, def.assets.wheelBoneNames));
    }
    return clone;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onWheelsResolved is a stable callback by convention here; re-running per identity change would re-clone unnecessarily
  }, [gltf.scene, paintMaterialName, paintHex, lod, vehicleId]);

  return <primitive object={prepared} />;
}

import { VehicleSimulation } from '@multi-car/shared';

export interface VehicleRigProps {
  vehicleId: string;
  position?: [number, number, number];
  rotationY?: number;
  sim?: VehicleSimulation;
  /** Override paint color (hex). Falls back to vehicleDef.assets.defaultPaintHex if omitted. */
  paintHex?: string;
  /** Called once LOD0 loads, with each wheel's resolved object (or null if unbound) — Phase 4 hooks wheel-spin here. */
  onWheelsResolved?: (wheels: WheelBindings) => void;
}

/**
 * Renders a data-driven vehicle (TDD §4) with real LOD swapping (TDD §3)
 * and a data-driven paint override. Adding a new vehicle never touches
 * this component — only the content manifest (MILESTONES.md Phase 3).
 */
export function VehicleRig({
  vehicleId,
  position = [0, 0, 0],
  rotationY = 0,
  sim,
  paintHex: paintHexOverride,
  onWheelsResolved,
}: VehicleRigProps) {
  const def = getVehicleDefinition(vehicleId);
  const { defaultPaintHex, paintMaterialName } = def.assets;
  const paintHex = paintHexOverride ?? defaultPaintHex;

  const localWheelsRef = useRef<WheelBindings>({
    frontLeft: null,
    frontRight: null,
    rearLeft: null,
    rearRight: null,
  });

  const handleWheelsResolved = (resolved: WheelBindings) => {
    localWheelsRef.current = resolved;
    onWheelsResolved?.(resolved);
  };

  useFrame(() => {
    try {
      const wheels = localWheelsRef.current;
      if (!wheels || !sim) return;

      const state = sim.getState();

      // Apply steering to front wheels (around local Y axis)
      if (wheels.frontLeft) wheels.frontLeft.rotation.y = state.wheelSteerAngle;
      if (wheels.frontRight) wheels.frontRight.rotation.y = state.wheelSteerAngle;

      // Apply rolling spin to all wheels (around local X axis)
      if (wheels.frontLeft) wheels.frontLeft.rotation.x = state.wheelSpinAngles[0] ?? 0;
      if (wheels.frontRight) wheels.frontRight.rotation.x = state.wheelSpinAngles[1] ?? 0;
      if (wheels.rearLeft) wheels.rearLeft.rotation.x = state.wheelSpinAngles[2] ?? 0;
      if (wheels.rearRight) wheels.rearRight.rotation.x = state.wheelSpinAngles[3] ?? 0;
    } catch (e) {
      // Ignored during physics cleanup transition
    }
  });

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <Detailed distances={[0, 30, 80]}>
        <VehicleLodMesh
          vehicleId={vehicleId}
          lod={0}
          paintHex={paintHex}
          paintMaterialName={paintMaterialName}
          onWheelsResolved={handleWheelsResolved}
        />
        <VehicleLodMesh vehicleId={vehicleId} lod={1} paintHex={paintHex} paintMaterialName={paintMaterialName} />
        <VehicleLodMesh vehicleId={vehicleId} lod={2} paintHex={paintHex} paintMaterialName={paintMaterialName} />
      </Detailed>
    </group>
  );
}
