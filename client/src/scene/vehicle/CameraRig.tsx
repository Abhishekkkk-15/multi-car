import { useRef, type RefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export type CameraMode = 'chase' | 'hood' | 'bumper' | 'cinematic';

/**
 * Local-space offset/lookAt convention every strategy shares: target
 * forward is the local -Z axis (Three.js/glTF convention), matching the
 * orientation VehicleRig will use once it exists (Phase 3).
 */
interface CameraStrategy {
  /** Exponential damping rate (higher = snappier, lower = floatier). */
  readonly positionLambda: number;
  readonly lookAtLambda: number;
  computeDesired(
    target: THREE.Object3D,
    elapsedSec: number,
    outPosition: THREE.Vector3,
    outLookAt: THREE.Vector3,
  ): void;
}

const UP = new THREE.Vector3(0, 1, 0);

function localOffsetToWorld(
  target: THREE.Object3D,
  localOffset: THREE.Vector3,
  out: THREE.Vector3,
): THREE.Vector3 {
  return out.copy(localOffset).applyQuaternion(target.quaternion).add(target.position);
}

class ChaseStrategy implements CameraStrategy {
  readonly positionLambda = 4.5;
  readonly lookAtLambda = 6;
  private readonly localOffset = new THREE.Vector3(0, 3.2, 7.5);
  private readonly forwardScratch = new THREE.Vector3();

  computeDesired(
    target: THREE.Object3D,
    _elapsedSec: number,
    outPosition: THREE.Vector3,
    outLookAt: THREE.Vector3,
  ): void {
    localOffsetToWorld(target, this.localOffset, outPosition);
    this.forwardScratch.set(0, 0, -1).applyQuaternion(target.quaternion);
    outLookAt
      .copy(target.position)
      .addScaledVector(this.forwardScratch, 10)
      .addScaledVector(UP, 0.5);
  }
}

class HoodStrategy implements CameraStrategy {
  readonly positionLambda = 14;
  readonly lookAtLambda = 14;
  private readonly localOffset = new THREE.Vector3(0, 1.15, -0.15);
  private readonly forwardScratch = new THREE.Vector3();

  computeDesired(
    target: THREE.Object3D,
    _elapsedSec: number,
    outPosition: THREE.Vector3,
    outLookAt: THREE.Vector3,
  ): void {
    localOffsetToWorld(target, this.localOffset, outPosition);
    this.forwardScratch.set(0, 0, -1).applyQuaternion(target.quaternion);
    outLookAt.copy(target.position).addScaledVector(this.forwardScratch, 15);
  }
}

class BumperStrategy implements CameraStrategy {
  readonly positionLambda = 14;
  readonly lookAtLambda = 14;
  private readonly localOffset = new THREE.Vector3(0, 0.45, -1.9);
  private readonly forwardScratch = new THREE.Vector3();

  computeDesired(
    target: THREE.Object3D,
    _elapsedSec: number,
    outPosition: THREE.Vector3,
    outLookAt: THREE.Vector3,
  ): void {
    localOffsetToWorld(target, this.localOffset, outPosition);
    this.forwardScratch.set(0, 0, -1).applyQuaternion(target.quaternion);
    outLookAt.copy(target.position).addScaledVector(this.forwardScratch, 12);
  }
}

/** Slow orbit around the target — reused later for the Garage showroom (Phase 8). */
class CinematicStrategy implements CameraStrategy {
  readonly positionLambda = 2.5;
  readonly lookAtLambda = 3;
  private readonly radius = 9;
  private readonly height = 3.5;
  private readonly angularSpeed = 0.25;

  computeDesired(
    target: THREE.Object3D,
    elapsedSec: number,
    outPosition: THREE.Vector3,
    outLookAt: THREE.Vector3,
  ): void {
    const angle = elapsedSec * this.angularSpeed;
    outPosition.set(
      target.position.x + Math.sin(angle) * this.radius,
      target.position.y + this.height,
      target.position.z + Math.cos(angle) * this.radius,
    );
    outLookAt.copy(target.position).addScaledVector(UP, 0.8);
  }
}

const STRATEGIES: Record<CameraMode, CameraStrategy> = {
  chase: new ChaseStrategy(),
  hood: new HoodStrategy(),
  bumper: new BumperStrategy(),
  cinematic: new CinematicStrategy(),
};

export interface CameraRigProps {
  targetRef: RefObject<THREE.Object3D | null>;
  mode: CameraMode;
}

/**
 * Modular camera controller (TDD §3, ARCHITECTURE.md §3). Delegates
 * per-mode positioning to an interchangeable CameraStrategy — switching
 * `mode` just changes which strategy's desired transform the rig damps
 * toward, so mode transitions are smooth without extra blend logic.
 */
export function CameraRig({ targetRef, mode }: CameraRigProps): null {
  const desiredPosition = useRef(new THREE.Vector3());
  const desiredLookAt = useRef(new THREE.Vector3());
  const smoothedLookAt = useRef(new THREE.Vector3());
  const initialized = useRef(false);

  useFrame((state, dt) => {
    const target = targetRef.current;
    if (!target) return;

    const strategy = STRATEGIES[mode];
    strategy.computeDesired(
      target,
      state.clock.elapsedTime,
      desiredPosition.current,
      desiredLookAt.current,
    );

    if (!initialized.current) {
      state.camera.position.copy(desiredPosition.current);
      smoothedLookAt.current.copy(desiredLookAt.current);
      initialized.current = true;
    } else {
      const positionAlpha = 1 - Math.exp(-strategy.positionLambda * dt);
      const lookAtAlpha = 1 - Math.exp(-strategy.lookAtLambda * dt);
      state.camera.position.lerp(desiredPosition.current, positionAlpha);
      smoothedLookAt.current.lerp(desiredLookAt.current, lookAtAlpha);
    }

    state.camera.lookAt(smoothedLookAt.current);
  });

  return null;
}
