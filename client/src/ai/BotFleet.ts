import type { VehicleDefinition } from '@multi-car/shared';
import { BotController, type BotDifficulty, type OtherVehicle } from '@multi-car/shared';
import { CITY_CIRCUIT_RACING_LINE } from '@multi-car/shared';
import { PredictionWorld } from '../sim/PredictionWorld';

export interface BotState {
  id: string;
  vehicleId: string;
  difficulty: BotDifficulty;
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  lapsCompleted: number;
}

const DIFFICULTIES: BotDifficulty[] = ['easy', 'easy', 'medium', 'medium', 'hard', 'hard', 'insane'];

const BOT_VEHICLE_IDS = [
  'sports_concept_01', 'muscle_concept_01', 'sports_concept_01',
  'muscle_concept_01', 'sports_concept_01', 'muscle_concept_01', 'sports_concept_01',
];

export class BotFleet {
  private bots: Array<{
    id: string;
    controller: BotController;
    world: PredictionWorld;
    vehicleId: string;
    difficulty: BotDifficulty;
  }> = [];

  private playerPos = { x: 0, y: 0, z: 0 };

  constructor(count: number, vehicleDefinitions: Map<string, VehicleDefinition>) {
    const gridPositions: Array<[number, number, number]> = [
      [-2, 0, -60], [2, 0, -60],
      [-2, 0, -54], [2, 0, -54],
      [-2, 0, -48], [2, 0, -48],
      [-2, 0, -42],
    ];

    for (let i = 0; i < Math.min(count, 7); i++) {
      const vehicleId = BOT_VEHICLE_IDS[i] ?? 'sports_concept_01';
      const def = vehicleDefinitions.get(vehicleId);
      if (!def) continue;

      const id = `bot_${i}`;
      const difficulty = DIFFICULTIES[i] ?? 'medium';
      const controller = new BotController(id, difficulty, CITY_CIRCUIT_RACING_LINE);

      const world = new PredictionWorld(def);
      const gridPos = gridPositions[i] ?? [0, 0, -60];
      world.teleportTo(gridPos[0], gridPos[1], gridPos[2]);

      this.bots.push({ id, controller, world, vehicleId, difficulty });
    }
  }

  setPlayerPosition(x: number, y: number, z: number): void {
    this.playerPos = { x, y, z };
  }

  tick(dtMs: number): void {
    const dtSec = dtMs / 1000;

    // Collect all vehicle positions for obstacle avoidance
    const others: OtherVehicle[] = [
      { position: this.playerPos, isPlayer: true },
      ...this.bots.map((b) => {
        const body = b.world.vehicleBody;
        if (!body || !body.isValid()) return null;
        const t = body.translation();
        return { position: { x: t.x, y: t.y, z: t.z }, isPlayer: false };
      }).filter(Boolean) as OtherVehicle[],
    ];

    for (const bot of this.bots) {
      const body = bot.world.vehicleBody;
      if (!body || !body.isValid()) continue;

      const translation = body.translation();
      const linvel = body.linvel();
      const rot = body.rotation();

      // Forward direction from quaternion (assuming forward is +Z in vehicle local space)
      const qy = rot.y;
      const qw = rot.w;
      const sinHalf = 2 * (qw * qy);
      const cosHalf = 1 - 2 * (qy * qy);
      const forwardX = Math.sin(Math.atan2(sinHalf, cosHalf));
      const forwardZ = Math.cos(Math.atan2(sinHalf, cosHalf));

      const speedMs = Math.sqrt(linvel.x * linvel.x + linvel.z * linvel.z);
      const simState = bot.world.vehicleSim.getState();

      const vehicleState = {
        position: { x: translation.x, y: translation.y, z: translation.z },
        velocityKph: speedMs * 3.6,
        forwardX,
        forwardZ,
        nitroRemaining: simState.nitroRemaining,
        nitroCapacity: bot.world.vehicleSim.definition.nitro.capacity,
      };

      // Filter out self from others list
      const otherVehicles = others.filter(
        (o) => o !== others.find((oo) => oo.position === vehicleState.position),
      );

      const input = bot.controller.tick(dtMs, vehicleState, otherVehicles);
      bot.world.update(input, Math.min(dtSec, 0.1));
    }
  }

  getStates(): BotState[] {
    return this.bots.map((bot) => {
      const body = bot.world.vehicleBody;
      if (!body || !body.isValid()) {
        return {
          id: bot.id,
          vehicleId: bot.vehicleId,
          difficulty: bot.difficulty,
          x: 0, y: 0.8, z: 0,
          qx: 0, qy: 0, qz: 0, qw: 1,
          lapsCompleted: 0,
        };
      }
      const t = body.translation();
      const r = body.rotation();
      return {
        id: bot.id,
        vehicleId: bot.vehicleId,
        difficulty: bot.difficulty,
        x: t.x, y: t.y, z: t.z,
        qx: r.x, qy: r.y, qz: r.z, qw: r.w,
        lapsCompleted: 0,
      };
    });
  }

  destroy(): void {
    for (const bot of this.bots) {
      bot.world.destroy();
    }
    this.bots = [];
  }
}
