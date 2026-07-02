import RAPIER from '@dimforge/rapier3d-compat';
import {
  FIXED_TIMESTEP_SEC,
  GRAVITY_MPS2,
  VehicleDefinition,
  VehicleSimulation,
  computeBarrierPlacements,
  grayboxSpline,
} from '@multi-car/shared';

export class PredictionWorld {
  readonly world: RAPIER.World;
  readonly vehicleSim: VehicleSimulation;
  readonly vehicleBody: RAPIER.RigidBody;
  private accumulator = 0;

  constructor(vehicleDef: VehicleDefinition) {
    // 1. Create Rapier physics world with custom gravity
    this.world = new RAPIER.World({ x: 0, y: GRAVITY_MPS2, z: 0 });

    // 2. Add ground plane collider
    // A thick static box centered at [0, -0.5, 0] with half-extents [200, 0.5, 200]
    const groundDesc = RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0);
    const groundBody = this.world.createRigidBody(groundDesc);
    const groundColliderDesc = RAPIER.ColliderDesc.cuboid(200, 0.5, 200);
    this.world.createCollider(groundColliderDesc, groundBody);

    // 3. Add static barrier colliders
    // Sourced from shared graybox track definitions to match visuals exactly
    const barriers = computeBarrierPlacements();
    barriers.forEach((b) => {
      // Barrier size is [0.3, 0.6, 1.6], half-extents are [0.15, 0.3, 0.8]
      const barrierDesc = RAPIER.RigidBodyDesc.fixed()
        .setTranslation(b.position.x, 0.3, b.position.z)
        .setRotation({
          x: 0,
          y: Math.sin(b.rotationY / 2),
          z: 0,
          w: Math.cos(b.rotationY / 2),
        });
      const barrierBody = this.world.createRigidBody(barrierDesc);
      const barrierColliderDesc = RAPIER.ColliderDesc.cuboid(0.15, 0.3, 0.8);
      this.world.createCollider(barrierColliderDesc, barrierBody);
    });

    // 4. Create local vehicle body
    // Start grid position is near [0, 0.5, -70]
    const vehicleDesc = RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(0, 0.8, -70)
      .setLinearDamping(0.05)
      .setAngularDamping(0.2);
    
    this.vehicleBody = this.world.createRigidBody(vehicleDesc);

    // Dynamic vehicle collider matching definition dimensions
    const dims = vehicleDef.dimensions;
    const vehicleColliderDesc = RAPIER.ColliderDesc.cuboid(
      dims.width * 0.45,
      dims.height * 0.45,
      dims.length * 0.45
    );

    // Adjust center of mass offset
    const com = vehicleDef.centerOfMassOffset;
    vehicleColliderDesc.setMassProperties(
      vehicleDef.mass,
      { x: com[0], y: com[1], z: com[2] },
      { x: 2000, y: 3000, z: 1000 }, // principal moments of inertia
      { x: 0, y: 0, z: 0, w: 1 }
    );

    this.world.createCollider(vehicleColliderDesc, this.vehicleBody);

    // 5. Initialize the custom raycast physics simulator on top of the Rapier body
    this.vehicleSim = new VehicleSimulation(this.vehicleBody, vehicleDef);
  }

  /** Resets the vehicle back to the nearest track centerline position */
  resetVehicle() {
    const translation = this.vehicleBody.translation();
    const t = grayboxSpline.findClosestT(translation);
    const splinePoint = grayboxSpline.getPoint(t);
    const tangent = grayboxSpline.getTangent(t);

    // Align rotation along spline tangent
    const yaw = Math.atan2(tangent.x, tangent.z);
    const rot = {
      x: 0,
      y: Math.sin(yaw / 2),
      z: 0,
      w: Math.cos(yaw / 2),
    };

    // Position reset 1 meter above the track
    const resetPos = { x: splinePoint.x, y: splinePoint.y + 0.8, z: splinePoint.z };
    this.vehicleSim.reset(resetPos, rot);
  }

  /** Steps the simulation using fixed-timestep accumulation */
  update(inputs: any, dt: number) {
    this.accumulator += dt;

    // Run fixed simulation steps
    while (this.accumulator >= FIXED_TIMESTEP_SEC) {
      this.vehicleSim.step(this.world, inputs, FIXED_TIMESTEP_SEC);
      this.world.step();
      this.accumulator -= FIXED_TIMESTEP_SEC;
    }
  }

  /** Clean up resources */
  destroy() {
    this.world.free();
  }
}
