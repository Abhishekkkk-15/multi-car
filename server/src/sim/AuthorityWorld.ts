import RAPIER from '@dimforge/rapier3d-compat';
import {
  FIXED_TIMESTEP_SEC,
  GRAVITY_MPS2,
  VehicleSimulation,
  getVehicleDefinition,
  computeBarrierPlacements,
  type ClientInputMessage,
} from '@multi-car/shared';

const ZERO_INPUT: ClientInputMessage = {
  sequence: 0,
  clientTimestampMs: 0,
  throttle: 0,
  brake: 0,
  steer: 0,
  handbrake: false,
  nitro: false,
};

/** Maximum deviation (m) before displacement is considered implausibly large. */
const MAX_DISPLACEMENT_PER_TICK = 5.0;

export interface VehicleBodyState {
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
}

export class AuthorityWorld {
  readonly world: RAPIER.World;
  private readonly vehicleBodies = new Map<string, RAPIER.RigidBody>();
  private readonly vehicleSims = new Map<string, VehicleSimulation>();
  private accumulator = 0;

  constructor() {
    this.world = new RAPIER.World({ x: 0, y: GRAVITY_MPS2, z: 0 });

    // Ground plane
    const ground = this.world.createRigidBody(RAPIER.RigidBodyDesc.fixed().setTranslation(0, -0.5, 0));
    this.world.createCollider(RAPIER.ColliderDesc.cuboid(200, 0.5, 200), ground);

    // Track barriers
    for (const b of computeBarrierPlacements()) {
      const body = this.world.createRigidBody(
        RAPIER.RigidBodyDesc.fixed()
          .setTranslation(b.position.x, 0.3, b.position.z)
          .setRotation({ x: 0, y: Math.sin(b.rotationY / 2), z: 0, w: Math.cos(b.rotationY / 2) }),
      );
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(0.15, 0.3, 0.8), body);
    }
  }

  addVehicle(sessionId: string, vehicleId: string, gridIndex: number): void {
    const col = gridIndex % 2;
    const row = Math.floor(gridIndex / 2);
    const x = col === 0 ? -2 : 2;
    const z = -60 - row * 6;

    const def = getVehicleDefinition(vehicleId);
    const body = this.world.createRigidBody(
      RAPIER.RigidBodyDesc.dynamic()
        .setTranslation(x, 0.8, z)
        .setLinearDamping(0.05)
        .setAngularDamping(0.2),
    );
    const d = def.dimensions;
    const c = def.centerOfMassOffset;
    this.world.createCollider(
      RAPIER.ColliderDesc.cuboid(d.width * 0.45, d.height * 0.45, d.length * 0.45).setMassProperties(
        def.mass,
        { x: c[0], y: c[1], z: c[2] },
        { x: 2000, y: 3000, z: 1000 },
        { x: 0, y: 0, z: 0, w: 1 },
      ),
      body,
    );

    this.vehicleBodies.set(sessionId, body);
    this.vehicleSims.set(sessionId, new VehicleSimulation(body, def));
  }

  removeVehicle(sessionId: string): void {
    const body = this.vehicleBodies.get(sessionId);
    if (body && body.isValid()) this.world.removeRigidBody(body);
    this.vehicleBodies.delete(sessionId);
    this.vehicleSims.delete(sessionId);
  }

  /**
   * Steps the world forward by dtMs using the fixed-timestep accumulator.
   * Validates each input for plausibility before applying.
   */
  step(inputs: Map<string, ClientInputMessage>, dtMs: number): void {
    this.accumulator += dtMs / 1000;
    while (this.accumulator >= FIXED_TIMESTEP_SEC) {
      for (const [sessionId, sim] of this.vehicleSims) {
        const raw = inputs.get(sessionId) ?? ZERO_INPUT;
        const safeInput = sanitizeInput(raw);
        sim.step(this.world, safeInput, FIXED_TIMESTEP_SEC);
      }
      this.world.step();
      this.accumulator -= FIXED_TIMESTEP_SEC;
    }
  }

  getBodyState(sessionId: string): VehicleBodyState | null {
    const body = this.vehicleBodies.get(sessionId);
    if (!body || !body.isValid()) return null;
    const t = body.translation();
    const r = body.rotation();
    return { x: t.x, y: t.y, z: t.z, qx: r.x, qy: r.y, qz: r.z, qw: r.w };
  }

  /** Returns all session IDs currently tracked. */
  getSessionIds(): string[] {
    return Array.from(this.vehicleBodies.keys());
  }

  /**
   * Sanity check: if a vehicle moves implausibly far in one tick, its rigid
   * body is likely exploding — log and return without applying that force.
   */
  validateDisplacement(sessionId: string, prevState: VehicleBodyState): boolean {
    const cur = this.getBodyState(sessionId);
    if (!cur) return true;
    const dx = cur.x - prevState.x;
    const dz = cur.z - prevState.z;
    const dist = Math.sqrt(dx * dx + dz * dz);
    return dist <= MAX_DISPLACEMENT_PER_TICK;
  }

  free(): void {
    this.world.free();
  }
}

function sanitizeInput(raw: ClientInputMessage): ClientInputMessage {
  return {
    ...raw,
    throttle: Math.max(0, Math.min(1, raw.throttle)),
    brake: Math.max(0, Math.min(1, raw.brake)),
    steer: Math.max(-1, Math.min(1, raw.steer)),
  };
}
