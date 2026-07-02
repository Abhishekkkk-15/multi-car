import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { VehicleRig } from './VehicleRig';
import type { RemotePlayerState } from '../../net/NetworkClient';

const LERP_POSITION = 0.25; // per frame at 60 fps
const LERP_ROTATION = 0.3;

interface RemoteVehicleRigProps {
  state: RemotePlayerState;
}

/**
 * Renders a remote player's vehicle with smooth lerp interpolation toward the
 * last server-authoritative position/rotation snapshot.
 */
export function RemoteVehicleRig({ state }: RemoteVehicleRigProps) {
  const groupRef = useRef<THREE.Group>(null);
  const targetPos = useRef(new THREE.Vector3(state.x, state.y, state.z));
  const targetQuat = useRef(new THREE.Quaternion(state.qx, state.qy, state.qz, state.qw));

  useFrame((_s, dt) => {
    // Update targets from latest state snapshot
    targetPos.current.set(state.x, state.y, state.z);
    targetQuat.current.set(state.qx, state.qy, state.qz, state.qw);

    const group = groupRef.current;
    if (!group) return;

    // Lerp toward server position (60Hz → per-second rate * dt)
    const t = Math.min(1, LERP_POSITION * 60 * dt);
    const r = Math.min(1, LERP_ROTATION * 60 * dt);

    group.position.lerp(targetPos.current, t);
    group.quaternion.slerp(targetQuat.current, r);
  });

  return (
    <group ref={groupRef} position={[state.x, state.y, state.z]}>
      <VehicleRig vehicleId={state.vehicleId} />
      {/* Name label above vehicle (simple sprite text) */}
      <mesh position={[0, 2.2, 0]}>
        <planeGeometry args={[2, 0.35]} />
        <meshBasicMaterial color="#000000" opacity={0.6} transparent />
      </mesh>
    </group>
  );
}
