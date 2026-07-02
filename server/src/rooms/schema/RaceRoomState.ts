import { Schema, type, MapSchema } from '@colyseus/schema';

export class PlayerSchema extends Schema {
  @type('string') sessionId = '';
  @type('string') vehicleId = '';
  @type('string') displayName = '';
  // Authoritative physics position/rotation
  @type('number') x = 0;
  @type('number') y = 0.8;
  @type('number') z = -70;
  @type('number') qx = 0;
  @type('number') qy = 0;
  @type('number') qz = 0;
  @type('number') qw = 1;
  // Race progress
  @type('number') lapsCompleted = 0;
  @type('number') lastCheckpointIndex = -1;
  @type('boolean') finished = false;
  @type('number') finishTimeMs = 0;
  @type('number') racePosition = 1;
}

export class RaceRoomState extends Schema {
  @type('string') phase = 'lobby';
  @type('number') elapsedMs = 0;
  @type('number') phaseElapsedMs = 0;
  @type('string') trackId = 'city_circuit_01';
  @type('number') totalLaps = 3;
  @type({ map: PlayerSchema }) players = new MapSchema<PlayerSchema>();
}
