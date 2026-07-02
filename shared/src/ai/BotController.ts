import type { ClientInputMessage } from '../net/messages';

export type BotDifficulty = 'easy' | 'medium' | 'hard' | 'insane';

export interface BotParams {
  lookAheadDistance: number;
  speedMultiplier: number;
  steerSmoothness: number;
  brakeAngleThresholdDeg: number;
  nitroStrategy: 'never' | 'straight' | 'aggressive';
  crashRecoveryMs: number;
  overtakeAggression: number;
  waypointReachRadius: number;
}

export const BOT_PARAMS: Record<BotDifficulty, BotParams> = {
  easy: {
    lookAheadDistance: 12,
    speedMultiplier: 0.62,
    steerSmoothness: 0.55,
    brakeAngleThresholdDeg: 22,
    nitroStrategy: 'never',
    crashRecoveryMs: 3500,
    overtakeAggression: 0,
    waypointReachRadius: 12,
  },
  medium: {
    lookAheadDistance: 18,
    speedMultiplier: 0.78,
    steerSmoothness: 0.38,
    brakeAngleThresholdDeg: 32,
    nitroStrategy: 'straight',
    crashRecoveryMs: 2200,
    overtakeAggression: 0.2,
    waypointReachRadius: 10,
  },
  hard: {
    lookAheadDistance: 26,
    speedMultiplier: 0.90,
    steerSmoothness: 0.22,
    brakeAngleThresholdDeg: 42,
    nitroStrategy: 'aggressive',
    crashRecoveryMs: 1400,
    overtakeAggression: 0.65,
    waypointReachRadius: 8,
  },
  insane: {
    lookAheadDistance: 36,
    speedMultiplier: 1.0,
    steerSmoothness: 0.10,
    brakeAngleThresholdDeg: 55,
    nitroStrategy: 'aggressive',
    crashRecoveryMs: 900,
    overtakeAggression: 1.0,
    waypointReachRadius: 6,
  },
};

export interface BotVehicleState {
  position: { x: number; y: number; z: number };
  velocityKph: number;
  forwardX: number;
  forwardZ: number;
  nitroRemaining: number;
  nitroCapacity: number;
}

export interface OtherVehicle {
  position: { x: number; y: number; z: number };
  isPlayer: boolean;
}

type BotInternalState = 'following' | 'recovering';

export class BotController {
  private params: BotParams;
  private waypointIndex = 0;
  private prevSteer = 0;
  private internalState: BotInternalState = 'following';
  private stuckTimer = 0;
  private recoveringTimer = 0;
  private seq = 0;

  constructor(
    public readonly id: string,
    public readonly difficulty: BotDifficulty,
    private readonly waypoints: Array<{ x: number; z: number }>,
  ) {
    this.params = BOT_PARAMS[difficulty];
  }

  tick(
    dtMs: number,
    vehicle: BotVehicleState,
    others: OtherVehicle[],
  ): ClientInputMessage {
    const p = this.params;
    const pos = vehicle.position;

    // ── Stuck detection ────────────────────────────────────────────────────
    if (vehicle.velocityKph < 4) {
      this.stuckTimer += dtMs;
    } else {
      this.stuckTimer = Math.max(0, this.stuckTimer - dtMs * 2);
    }
    if (this.stuckTimer > p.crashRecoveryMs && this.internalState !== 'recovering') {
      this.internalState = 'recovering';
      this.recoveringTimer = 1200;
      this.stuckTimer = 0;
    }
    if (this.internalState === 'recovering') {
      this.recoveringTimer -= dtMs;
      if (this.recoveringTimer <= 0) {
        this.internalState = 'following';
      }
      return this.makeInput(-0.4, 0.0, 0.6, false, false); // reverse
    }

    // ── Waypoint advancement ───────────────────────────────────────────────
    const wp = this.waypoints[this.waypointIndex]!;
    const dx = wp.x - pos.x;
    const dz = wp.z - pos.z;
    const distToWp = Math.sqrt(dx * dx + dz * dz);

    if (distToWp < p.waypointReachRadius) {
      this.waypointIndex = (this.waypointIndex + 1) % this.waypoints.length;
    }

    // Look-ahead: target a point further along the racing line
    const lookWp = this.getLookAheadWaypoint(pos, p.lookAheadDistance);

    // ── Steering ───────────────────────────────────────────────────────────
    const targetDx = lookWp.x - pos.x;
    const targetDz = lookWp.z - pos.z;
    const angleToTarget = Math.atan2(targetDx, targetDz); // atan2(x,z) for XZ plane
    const forwardAngle = Math.atan2(vehicle.forwardX, vehicle.forwardZ);
    let steerError = angleToTarget - forwardAngle;

    // Normalize to [-PI, PI]
    while (steerError > Math.PI) steerError -= Math.PI * 2;
    while (steerError < -Math.PI) steerError += Math.PI * 2;

    const rawSteer = Math.max(-1, Math.min(1, steerError / (Math.PI / 4)));
    const steer = rawSteer * (1 - p.steerSmoothness) + this.prevSteer * p.steerSmoothness;
    this.prevSteer = steer;

    // ── Obstacle avoidance ─────────────────────────────────────────────────
    let avoidSteer = 0;
    if (p.overtakeAggression > 0) {
      for (const other of others) {
        const odx = other.position.x - pos.x;
        const odz = other.position.z - pos.z;
        const dist = Math.sqrt(odx * odx + odz * odz);
        if (dist < 8 && dist > 0.5) {
          // Steer away from nearby vehicles
          const perpDot = vehicle.forwardX * odz - vehicle.forwardZ * odx;
          avoidSteer -= Math.sign(perpDot) * p.overtakeAggression * (1 - dist / 8);
        }
      }
    }

    // ── Throttle / Brake ───────────────────────────────────────────────────
    const cornerSharpnessDeg = Math.abs(steerError * (180 / Math.PI));
    const isCorner = cornerSharpnessDeg > p.brakeAngleThresholdDeg;
    const targetSpeed = vehicle.nitroCapacity > 0 ? vehicle.velocityKph : 0;
    const speedFraction = Math.min(1, vehicle.velocityKph / 180);

    let throttle = p.speedMultiplier * (isCorner ? (1 - speedFraction * 0.5) : 1.0);
    let brake = isCorner && vehicle.velocityKph > 60 ? 0.5 : 0.0;

    // Hard braking on sharp corners
    if (cornerSharpnessDeg > p.brakeAngleThresholdDeg * 1.5) {
      brake = 0.85;
      throttle = 0.1;
    }

    void targetSpeed;

    // ── Nitro ─────────────────────────────────────────────────────────────
    let useNitro = false;
    if (p.nitroStrategy !== 'never' && vehicle.nitroRemaining > vehicle.nitroCapacity * 0.3) {
      if (p.nitroStrategy === 'aggressive') {
        useNitro = !isCorner;
      } else {
        useNitro = !isCorner && vehicle.velocityKph > 80;
      }
    }

    // ── Handbrake (drift on sharp corners for Hard/Insane) ────────────────
    const useHandbrake = p.overtakeAggression > 0.5 && cornerSharpnessDeg > 65 && vehicle.velocityKph > 50;

    const finalSteer = Math.max(-1, Math.min(1, steer + avoidSteer));
    return this.makeInput(throttle, finalSteer, brake, useHandbrake, useNitro);
  }

  private getLookAheadWaypoint(pos: { x: number; z: number }, distance: number): { x: number; z: number } {
    let accumulated = 0;
    let idx = this.waypointIndex;
    let prev = pos;

    for (let i = 0; i < this.waypoints.length; i++) {
      const wp = this.waypoints[idx]!;
      const ddx = wp.x - prev.x;
      const ddz = wp.z - prev.z;
      const d = Math.sqrt(ddx * ddx + ddz * ddz);
      accumulated += d;
      if (accumulated >= distance) {
        return wp;
      }
      prev = wp;
      idx = (idx + 1) % this.waypoints.length;
    }

    return this.waypoints[idx]!;
  }

  private makeInput(
    throttle: number,
    steer: number,
    brake: number,
    handbrake: boolean,
    nitro: boolean,
  ): ClientInputMessage {
    return {
      sequence: this.seq++,
      clientTimestampMs: Date.now(),
      throttle: Math.max(0, Math.min(1, throttle)),
      steer: Math.max(-1, Math.min(1, steer)),
      brake: Math.max(0, Math.min(1, brake)),
      handbrake,
      nitro,
    };
  }

  reset(startWaypointIndex = 0): void {
    this.waypointIndex = startWaypointIndex;
    this.prevSteer = 0;
    this.internalState = 'following';
    this.stuckTimer = 0;
    this.recoveringTimer = 0;
    this.seq = 0;
  }
}
