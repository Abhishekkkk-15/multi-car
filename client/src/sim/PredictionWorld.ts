import RAPIER from '@dimforge/rapier3d-compat';
import {
  FIXED_TIMESTEP_SEC,
  GRAVITY_MPS2,
  VehicleDefinition,
  VehicleSimulation,
  computeBarrierPlacements,
  grayboxSpline,
  type ClientInputMessage,
} from '@multi-car/shared';

interface SoftZone {
  center: [number, number, number];
  halfExtents: [number, number, number];
}

export class PredictionWorld {
  readonly world: RAPIER.World;
  readonly vehicleSim: VehicleSimulation;
  readonly vehicleBody: RAPIER.RigidBody;
  private accumulator = 0;
  private softZones: SoftZone[] = [];

  constructor(vehicleDef: VehicleDefinition) {
    this.world = new RAPIER.World({ x: 0, y: GRAVITY_MPS2, z: 0 });

    // Ground plane
    const groundBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0),
    );
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(200, 0.5, 200), groundBody);

    // Track edge barriers (derived from graybox spline — matches CityTrackRenderer geometry)
    for (const b of computeBarrierPlacements()) {
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed()
          .setTranslation(b.position.x, 0.3, b.position.z)
          .setRotation({ x: 0, y: Math.sin(b.rotationY / 2), z: 0, w: Math.cos(b.rotationY / 2) }),
      );
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(0.15, 0.3, 0.8), body);
    }

    // Vehicle body
    this.vehicleBody = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(0, 0.8, -70)
        .setLinearDamping(0.05)
        .setAngularDamping(0.2),
    );

    const dims = vehicleDef.dimensions;
    const com = vehicleDef.centerOfMassOffset;
    const vehicleColliderDesc = RAPIER.ColliderDesc.cuboid(
      dims.width * 0.45,
      dims.height * 0.45,
      dims.length * 0.45,
    ).setMassProperties(
      vehicleDef.mass,
      { x: com[0], y: com[1], z: com[2] },
      { x: 2000, y: 3000, z: 1000 },
      { x: 0, y: 0, z: 0, w: 1 },
    );
    this.world.createCollider(vehicleColliderDesc, this.vehicleBody);

    this.vehicleSim = new VehicleSimulation(this.vehicleBody, vehicleDef);
  }

  /** Called by TrackBoundaries with the soft zones from the track definition. */
  setSoftZones(zones: SoftZone[]) {
    this.softZones = zones;
  }

  teleportTo(x: number, y: number, z: number, rotY = 0): void {
    this.vehicleBody.setTranslation({ x, y: y + 0.8, z }, true);
    this.vehicleBody.setRotation({ x: 0, y: Math.sin(rotY / 2), z: 0, w: Math.cos(rotY / 2) }, true);
    this.vehicleBody.setLinvel({ x: 0, y: 0, z: 0 }, true);
    this.vehicleBody.setAngvel({ x: 0, y: 0, z: 0 }, true);
  }

  resetVehicle() {
    const translation = this.vehicleBody.translation();
    const t = grayboxSpline.findClosestT(translation);
    const pt = grayboxSpline.getPoint(t);
    const tangent = grayboxSpline.getTangent(t);
    const yaw = Math.atan2(tangent.x, tangent.z);
    this.vehicleSim.reset(
      { x: pt.x, y: pt.y + 0.8, z: pt.z },
      { x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) },
    );
  }

  update(inputs: ClientInputMessage, dt: number) {
    this.accumulator += dt;
    while (this.accumulator >= FIXED_TIMESTEP_SEC) {
      this.vehicleSim.step(this.world, inputs, FIXED_TIMESTEP_SEC);
      this.world.step();
      this.applySoftBoundaryDrag();
      this.accumulator -= FIXED_TIMESTEP_SEC;
    }
  }

  /**
   * AABB overlap test for soft run-off zones — applies drag proportional to
   * penetration depth without a hard collision stop.
   */
  private applySoftBoundaryDrag() {
    if (this.softZones.length === 0) return;
    try {
      if (!this.vehicleBody.isValid()) return;
      const pos = this.vehicleBody.translation();
      for (const zone of this.softZones) {
        const [cx, cy, cz] = zone.center;
        const [hx, hy, hz] = zone.halfExtents;
        if (
          Math.abs(pos.x - cx) <= hx &&
          Math.abs(pos.y - cy) <= hy &&
          Math.abs(pos.z - cz) <= hz
        ) {
          const vel = this.vehicleBody.linvel();
          this.vehicleBody.addForce({ x: -vel.x * 20, y: 0, z: -vel.z * 20 }, true);
          break;
        }
      }
    } catch {
      // Mid-cleanup guard
    }
  }

  destroy() {
    this.world.free();
  }
}
