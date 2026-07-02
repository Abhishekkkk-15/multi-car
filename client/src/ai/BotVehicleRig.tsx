import { useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { VehicleRig } from '../scene/vehicle/VehicleRig';
import type { BotState } from './BotFleet';
import type { BotDifficulty } from '@multi-car/shared';

const LERP_POSITION = 0.3;
const LERP_ROTATION = 0.3;

const DIFFICULTY_COLORS: Record<BotDifficulty, string> = {
  easy: '#00ff88',
  medium: '#ffcc00',
  hard: '#ff6600',
  insane: '#ff0044',
};

interface BotVehicleRigProps {
  state: BotState;
}

export function BotVehicleRig({ state }: BotVehicleRigProps) {
  const groupRef = useRef<THREE.Group>(null);
  const targetPos = useRef(new THREE.Vector3(state.x, state.y, state.z));
  const targetQuat = useRef(new THREE.Quaternion(state.qx, state.qy, state.qz, state.qw));

  useFrame(() => {
    if (!groupRef.current) return;
    targetPos.current.set(state.x, state.y, state.z);
    targetQuat.current.set(state.qx, state.qy, state.qz, state.qw);

    groupRef.current.position.lerp(targetPos.current, LERP_POSITION);
    groupRef.current.quaternion.slerp(targetQuat.current, LERP_ROTATION);
  });

  const color = DIFFICULTY_COLORS[state.difficulty];

  return (
    <group ref={groupRef} position={[state.x, state.y, state.z]}>
      <VehicleRig vehicleId={state.vehicleId} paintHex={color} />
    </group>
  );
}
