import { Detailed } from '@react-three/drei';
import * as THREE from 'three';

export interface TestPropProps {
  position?: [number, number, number];
  rotationY?: number;
}

// Module-scope shared geometries/materials: created once, reused across
// every TestProp instance (no per-instance allocation, TDD §13).
const poleMaterial = new THREE.MeshStandardMaterial({
  color: '#3a3d42',
  metalness: 0.6,
  roughness: 0.4,
});
const headMaterial = new THREE.MeshStandardMaterial({
  color: '#1c1e22',
  metalness: 0.3,
  roughness: 0.6,
});
const glassMaterial = new THREE.MeshStandardMaterial({
  color: '#fff2c2',
  emissive: '#ffdf8a',
  emissiveIntensity: 2.2,
  roughness: 0.2,
});

const highBaseGeo = new THREE.CylinderGeometry(0.16, 0.18, 0.15, 12);
const highPoleGeo = new THREE.CylinderGeometry(0.08, 0.1, 4.2, 12);
const highArmGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8);
const highHeadGeo = new THREE.BoxGeometry(0.5, 0.28, 0.22);
const highGlassGeo = new THREE.SphereGeometry(0.09, 12, 8);

const midPoleGeo = new THREE.CylinderGeometry(0.08, 0.1, 4.2, 6);

const lowGeo = new THREE.BoxGeometry(0.3, 4.4, 0.3);

/**
 * Streetlight-style test prop with three genuinely distinct LOD levels
 * (differing triangle counts, not just visual reskins) — proves the LOD
 * swap system (drei's Detailed, a THREE.LOD wrapper with hysteresis
 * support) on real-shaped geometry rather than a toy cube (MILESTONES
 * Phase 2). Superseded by authored props once real content lands.
 */
export function TestProp({ position = [0, 0, 0], rotationY = 0 }: TestPropProps) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      <Detailed distances={[0, 30, 80]} hysteresis={0.15}>
        <group>
          <mesh
            geometry={highBaseGeo}
            material={poleMaterial}
            position={[0, 0.075, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={highPoleGeo}
            material={poleMaterial}
            position={[0, 2.1, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={highArmGeo}
            material={poleMaterial}
            position={[0.22, 4.05, 0]}
            rotation={[0, 0, Math.PI / 2.4]}
            castShadow
          />
          <mesh
            geometry={highHeadGeo}
            material={headMaterial}
            position={[0.42, 4.15, 0]}
            castShadow
            receiveShadow
          />
          <mesh geometry={highGlassGeo} material={glassMaterial} position={[0.42, 4.02, 0]} />
        </group>
        <group>
          <mesh
            geometry={midPoleGeo}
            material={poleMaterial}
            position={[0, 2.1, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={highHeadGeo}
            material={headMaterial}
            position={[0.42, 4.15, 0]}
            castShadow
            receiveShadow
          />
        </group>
        <mesh
          geometry={lowGeo}
          material={poleMaterial}
          position={[0, 2.2, 0]}
          castShadow
          receiveShadow
        />
      </Detailed>
    </group>
  );
}
