import RAPIER from '@dimforge/rapier3d-compat';
import { VehicleDefinition } from '../schemas/vehicle.schema';
import { ClientInputMessage } from '../net/messages';
import { isPointOnRoad } from '../track/grayboxTrack';
import {
  Vec3Obj,
  v3Add,
  v3Scale,
  v3Dot,
  v3Length,
  v3ApplyQuat,
} from './math';

export interface VehicleSimState {
  speedKph: number;
  rpm: number;
  gear: number;
  nitroRemaining: number;
  isDrifting: boolean;
  isOnRoad: boolean;
  wheelSpinAngles: number[]; // radians, size 4
  wheelSteerAngle: number; // radians
}

export class VehicleSimulation {
  readonly body: RAPIER.RigidBody;
  readonly definition: VehicleDefinition;

  // Simulation state
  private gear = 1;
  private rpm = 1000;
  private nitroRemaining: number;
  private isDrifting = false;
  private landingStabilizationTimer = 0;
  private wasAirborne = true;

  // Wheel tracking
  private wheelSpinAngles = [0, 0, 0, 0];
  private wheelSteerAngle = 0;

  // Cached constants
  private readonly wheelRadius = 0.34; // meters
  private readonly finalDriveRatio = 3.42;
  private readonly transmissionEfficiency = 0.92;
  private readonly idleRpm = 1000;
  private readonly redlineRpm = 7500;
  private readonly shiftUpRpm = 6800;
  private readonly shiftDownRpm = 2500;

  constructor(body: RAPIER.RigidBody, definition: VehicleDefinition) {
    this.body = body;
    this.definition = definition;
    this.nitroRemaining = definition.nitro.capacity;
  }

  getState(): VehicleSimState {
    try {
      if (!this.body.isValid()) {
        return this.getFallbackState();
      }
      const vel = this.body.linvel();
      const speedKph = v3Length(vel) * 3.6;

      return {
        speedKph,
        rpm: this.rpm,
        gear: this.gear,
        nitroRemaining: this.nitroRemaining,
        isDrifting: this.isDrifting,
        isOnRoad: isPointOnRoad(this.body.translation()),
        wheelSpinAngles: [...this.wheelSpinAngles],
        wheelSteerAngle: this.wheelSteerAngle,
      };
    } catch (e) {
      return this.getFallbackState();
    }
  }

  private getFallbackState(): VehicleSimState {
    return {
      speedKph: 0,
      rpm: 1000,
      gear: 1,
      nitroRemaining: this.nitroRemaining,
      isDrifting: false,
      isOnRoad: true,
      wheelSpinAngles: [...this.wheelSpinAngles],
      wheelSteerAngle: this.wheelSteerAngle,
    };
  }

  /** Forcefully resets the vehicle position and orientation */
  reset(pos: Vec3Obj, rot: RAPIER.Rotation) {
    try {
      if (!this.body.isValid()) return;
      this.body.setTranslation(pos, true);
      this.body.setRotation(rot, true);
      this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      this.gear = 1;
      this.rpm = 1000;
      this.isDrifting = false;
      this.wasAirborne = true;
      this.landingStabilizationTimer = 0;
    } catch (e) {
      // Ignored
    }
  }

  /** Steps the vehicle simulation by a fixed timestep dt */
  step(world: RAPIER.World, inputs: ClientInputMessage, dt: number) {
    try {
      if (!this.body.isValid()) return;
      const pos = this.body.translation();
      const rot = this.body.rotation(); // {x, y, z, w}
      const mass = this.body.mass();

    // Directions
    const localDown = { x: 0, y: -1, z: 0 };
    const localForward = { x: 0, y: 0, z: -1 };

    const worldDown = v3ApplyQuat(localDown, rot);
    const worldForward = v3ApplyQuat(localForward, rot);
    const worldUp = v3Scale(worldDown, -1);

    // Compute wheel local positions dynamically based on vehicle dimensions
    const dims = this.definition.dimensions;
    const xOff = dims.width * 0.32;
    const zOffFront = dims.length * -0.32;
    const zOffRear = dims.length * 0.30;
    const yOff = dims.height * -0.2;

    const wheelAttachments = [
      { x: -xOff, y: yOff, z: zOffFront }, // Front Left
      { x: xOff, y: yOff, z: zOffFront },  // Front Right
      { x: -xOff, y: yOff, z: zOffRear },  // Rear Left
      { x: xOff, y: yOff, z: zOffRear },   // Rear Right
    ];

    let wheelsGroundedCount = 0;
    const maxRayLength = this.definition.suspension.travel + this.wheelRadius;

    // Velocity vectors
    const chassisLinvel = this.body.linvel();

    // 1. Raycast suspension loop
    wheelAttachments.forEach((localAttach, index) => {
      // Attachment point in world space
      const attachWorld = v3Add(pos, v3ApplyQuat(localAttach, rot));

      // Raycast query against the physics world
      const ray = new RAPIER.Ray(attachWorld, worldDown);

      // Filter out this vehicle's body from raycast hits
      const hit = world.castRayAndGetNormal(
        ray,
        maxRayLength,
        true,
        undefined,
        undefined,
        undefined,
        this.body
      ) as { toi: number; normal: { x: number; y: number; z: number } } | null;

      if (hit && hit.toi <= maxRayLength) {
        wheelsGroundedCount++;

        // Determine surface type at contact point
        const contactPoint = v3Add(attachWorld, v3Scale(worldDown, hit.toi));
        const onRoad = isPointOnRoad(contactPoint);
        const surfaceGrip = onRoad
          ? (this.definition.gripBySurface.asphalt ?? 1.0)
          : (this.definition.gripBySurface.grass ?? 0.45);

        // Compression calculation
        const compression = Math.max(0, this.definition.suspension.travel + this.wheelRadius - hit.toi);
        const clampedCompression = Math.min(this.definition.suspension.travel, compression);

        // Relative velocity at attachment point along raycast axis
        const pointVel = this.body.velocityAtPoint(attachWorld);
        const suspVelocity = v3Dot(pointVel, worldDown); // compression speed (positive if compressing)

        // Suspension force (spring-damper)
        const springForce = clampedCompression * this.definition.suspension.stiffness;
        const damperForce = suspVelocity * this.definition.suspension.damping;
        const totalSuspForce = Math.max(0, springForce - damperForce);

        // Apply suspension force pointing UP along local axis
        this.body.addForceAtPoint(v3Scale(worldUp, totalSuspForce), attachWorld, true);

        // Steering angle for this wheel (front wheels only)
        const isFrontWheel = index < 2;
        let steerAngle = 0;
        if (isFrontWheel) {
          const speedKph = v3Length(chassisLinvel) * 3.6;
          const maxSteerDeg = this.interpolateSteerCurve(speedKph);
          steerAngle = inputs.steer * maxSteerDeg * (Math.PI / 180);
          this.wheelSteerAngle = steerAngle; // track front steering
        }

        // Wheel coordinate vectors in world space
        const localWheelForward = { x: Math.sin(steerAngle), y: 0, z: -Math.cos(steerAngle) };
        const localWheelRight = { x: Math.cos(steerAngle), y: 0, z: Math.sin(steerAngle) };

        const wheelForwardWorld = v3ApplyQuat(localWheelForward, rot);
        const wheelRightWorld = v3ApplyQuat(localWheelRight, rot);

        // Project velocity onto wheel vectors
        const vLong = v3Dot(pointVel, wheelForwardWorld);
        const vLat = v3Dot(pointVel, wheelRightWorld);

        // Slip angle
        const slipAngle = Math.atan2(vLat, Math.abs(vLong));

        // 2. Cornering / Lateral Grip Force (Pacejka-like linear/sliding curve)
        // Handbrake or large slip angle triggers drifting
        const slipAngleDeg = Math.abs(slipAngle) * (180 / Math.PI);
        if (inputs.handbrake) {
          this.isDrifting = true;
        } else if (slipAngleDeg > this.definition.driftThreshold.entrySlipAngleDeg) {
          this.isDrifting = true;
        } else if (slipAngleDeg < this.definition.driftThreshold.exitSlipAngleDeg) {
          this.isDrifting = false;
        }

        const lateralGripScale = this.isDrifting ? 0.45 : 1.0;
        const gripCoeff = surfaceGrip * lateralGripScale;

        // Peak grip force clamped by suspension load
        const maxLateralForce = totalSuspForce * gripCoeff;
        const lateralStiffness = mass * 6; // stiffness scale
        const fLat = -Math.sign(vLat) * Math.min(maxLateralForce, Math.abs(vLat) * lateralStiffness);

        this.body.addForceAtPoint(v3Scale(wheelRightWorld, fLat), attachWorld, true);

        // 3. Engine Drive & Braking Longitudinal Forces
        let fLong = 0;

        // Drive Force (AWD 40/60 split)
        const driveSplit = isFrontWheel ? 0.4 : 0.6;
        if (inputs.throttle > 0) {
          // Estimate wheel RPM
          const wheelRpm = (vLong / this.wheelRadius) * (60 / (2 * Math.PI));
          const currentRatio = this.definition.gearRatios[this.gear - 1] ?? 1.0;
          this.rpm = Math.max(
            this.idleRpm,
            Math.min(this.redlineRpm, Math.abs(wheelRpm) * currentRatio * this.finalDriveRatio)
          );

          // Shift logic
          if (this.rpm > this.shiftUpRpm && this.gear < this.definition.gearRatios.length) {
            this.gear++;
          } else if (this.rpm < this.shiftDownRpm && this.gear > 1) {
            this.gear--;
          }

          // Sample engine curve
          const torque = this.sampleTorqueCurve(this.rpm);
          const driveForce =
            (torque * currentRatio * this.finalDriveRatio * this.transmissionEfficiency) /
            this.wheelRadius;

          // Apply throttle and grip constraints
          fLong += driveForce * inputs.throttle * driveSplit * surfaceGrip;
        } else {
          // Engine braking / drag when off-throttle
          this.rpm = Math.max(this.idleRpm, this.rpm - 1500 * dt);
          fLong -= Math.sign(vLong) * Math.min(250, Math.abs(vLong) * 80);
        }

        // Braking Force
        if (inputs.brake > 0) {
          const brakeBalance = isFrontWheel
            ? this.definition.braking.balanceFrontRear
            : 1.0 - this.definition.braking.balanceFrontRear;
          const maxBrake = this.definition.braking.maxForceN * inputs.brake * brakeBalance;
          fLong -= Math.sign(vLong) * Math.min(maxBrake, (mass * Math.abs(vLong)) / dt / 4);
        }

        // Handbrake (Rear wheels only)
        if (inputs.handbrake && !isFrontWheel) {
          const handbrakeBraking = this.definition.braking.maxForceN * 1.5;
          fLong -= Math.sign(vLong) * Math.min(handbrakeBraking, (mass * Math.abs(vLong)) / dt / 2);
        }

        this.body.addForceAtPoint(v3Scale(wheelForwardWorld, fLong), attachWorld, true);

        // Update visual wheel spin angle
        const spinAngle = this.wheelSpinAngles[index] ?? 0;
        this.wheelSpinAngles[index] = spinAngle + (vLong / this.wheelRadius) * dt;
      } else {
        // Wheel in the air: spins down towards idle
        const spinAngle = this.wheelSpinAngles[index] ?? 0;
        this.wheelSpinAngles[index] = spinAngle + (inputs.throttle * 40) * dt;
      }
    });

    const isAirborne = wheelsGroundedCount === 0;

    // 4. Nitro Boost Impulse
    if (inputs.nitro && this.nitroRemaining > 0) {
      this.nitroRemaining = Math.max(0, this.nitroRemaining - this.definition.nitro.drainPerSecond * dt);
      const nitroForce = this.definition.nitro.boostForceN;
      this.body.addForce(v3Scale(worldForward, nitroForce), true);
    } else {
      this.nitroRemaining = Math.min(
        this.definition.nitro.capacity,
        this.nitroRemaining + this.definition.nitro.regenPerSecond * dt
      );
    }

    // 5. Air Control Torque (pitch/yaw authority)
    if (isAirborne) {
      const yawTorque = -inputs.steer * mass * 8.0 * 0.35; // AIR_CONTROL_AUTHORITY = 0.35
      const pitchTorque = (inputs.throttle - inputs.brake) * mass * 8.0 * 0.35;
      const torqueImpulseLocal = { x: pitchTorque, y: yawTorque, z: 0 };
      const torqueImpulseWorld = v3ApplyQuat(torqueImpulseLocal, rot);

      this.body.applyTorqueImpulse(v3Scale(torqueImpulseWorld, dt), true);
      this.wasAirborne = true;
    }

    // 6. Landing Stabilization
    if (!isAirborne && this.wasAirborne) {
      // Just landed! Trigger stabilization window
      this.landingStabilizationTimer = 0.35; // LANDING_STABILIZATION_WINDOW_SEC = 0.35
      this.wasAirborne = false;
    }

    if (this.landingStabilizationTimer > 0) {
      this.landingStabilizationTimer -= dt;
      // Damp angular velocity to prevent wild tumbling
      const angvel = this.body.angvel();
      this.body.setAngvel(v3Scale(angvel, 1.0 - 0.6), true); // LANDING_STABILIZATION_DAMPING = 0.6

      // Extra downforce to stick landing
      this.body.addForce(v3Scale(worldUp, -mass * 12.0), true);
    }

    // 7. Extra downforce proportional to speed for high-speed stability
    const speed = v3Length(chassisLinvel);
    const downforce = speed * speed * 0.65; // downforce coefficient
    this.body.addForce(v3Scale(worldUp, -downforce), true);

    // 8. Lateral/rolling drag to damp rotation at rest
    if (speed < 0.1 && wheelsGroundedCount > 0) {
      this.body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      this.body.setAngvel({ x: 0, y: 0, z: 0 }, true);
    }
    } catch (e) {
      // Ignored
    }
  }

  private sampleTorqueCurve(rpm: number): number {
    const curve = this.definition.enginePowerCurveRpm;
    if (curve.length === 0) return 0;
    if (rpm <= curve[0]!.rpm) return curve[0]!.torqueNm;
    if (rpm >= curve[curve.length - 1]!.rpm) return curve[curve.length - 1]!.torqueNm;

    for (let i = 0; i < curve.length - 1; i++) {
      const pA = curve[i]!;
      const pB = curve[i + 1]!;
      if (rpm >= pA.rpm && rpm <= pB.rpm) {
        const factor = (rpm - pA.rpm) / (pB.rpm - pA.rpm);
        return pA.torqueNm + factor * (pB.torqueNm - pA.torqueNm);
      }
    }
    return 0;
  }

  private interpolateSteerCurve(speedKph: number): number {
    const curve = this.definition.steeringCurve;
    if (curve.length === 0) return 30;
    if (speedKph <= curve[0]!.speedKph) return curve[0]!.maxSteerDeg;
    if (speedKph >= curve[curve.length - 1]!.speedKph) return curve[curve.length - 1]!.maxSteerDeg;

    for (let i = 0; i < curve.length - 1; i++) {
      const pA = curve[i]!;
      const pB = curve[i + 1]!;
      if (speedKph >= pA.speedKph && speedKph <= pB.speedKph) {
        const factor = (speedKph - pA.speedKph) / (pB.speedKph - pA.speedKph);
        return pA.maxSteerDeg + factor * (pB.maxSteerDeg - pA.maxSteerDeg);
      }
    }
    return 30;
  }
}
