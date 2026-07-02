import type { VehicleDefinition } from '../schemas/vehicle.schema';

// Canonical physics + presentation data shared between client and server.
// The server uses physics fields only; client additionally uses assets/audio.
const MODEL_BASE = '/assets/vehicles/car_concept';

const SPORTS_CONCEPT_01: VehicleDefinition = {
  id: 'sports_concept_01',
  displayName: 'Concept GT',
  class: 'sports',
  unlock: { type: 'default', value: 0 },
  mass: 1380,
  dimensions: { length: 4.357, width: 2.542, height: 1.149 },
  centerOfMassOffset: [0, 0.35, 0],
  enginePowerCurveRpm: [
    { rpm: 1000, torqueNm: 220 },
    { rpm: 3000, torqueNm: 380 },
    { rpm: 5000, torqueNm: 420 },
    { rpm: 6500, torqueNm: 400 },
    { rpm: 7500, torqueNm: 320 },
  ],
  topSpeedKph: 260,
  gearRatios: [3.5, 2.4, 1.8, 1.4, 1.1, 0.9],
  steeringCurve: [
    { speedKph: 0, maxSteerDeg: 35 },
    { speedKph: 80, maxSteerDeg: 22 },
    { speedKph: 160, maxSteerDeg: 12 },
    { speedKph: 250, maxSteerDeg: 7 },
  ],
  gripBySurface: { asphalt: 1.0, dirt: 0.55, sand: 0.35, ice: 0.15, grass: 0.45, snow: 0.25 },
  driftThreshold: { entrySlipAngleDeg: 12, exitSlipAngleDeg: 6 },
  suspension: { stiffness: 55000, damping: 4200, travel: 0.18 },
  nitro: { capacity: 100, regenPerSecond: 4, boostForceN: 9000, drainPerSecond: 25 },
  braking: { maxForceN: 14000, balanceFrontRear: 0.6 },
  assets: {
    modelPath: `${MODEL_BASE}/lod0.glb`,
    lodPaths: [`${MODEL_BASE}/lod1.glb`, `${MODEL_BASE}/lod2.glb`],
    wheelBoneNames: ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR'],
    defaultPaintHex: '#C41E2B',
    paintMaterialName: 'Paint 1 Carmine',
  },
  audio: { engineProfile: 'sports_v6' },
  customizationSlots: { paint: true, wheels: ['stock'], decalZones: ['hood', 'doors', 'rear'], neon: true, plate: true },
};

const MUSCLE_CONCEPT_01: VehicleDefinition = {
  id: 'muscle_concept_01',
  displayName: 'Torque Reaper',
  class: 'muscle',
  unlock: { type: 'level', value: 5 },
  mass: 1720,
  dimensions: { length: 4.357, width: 2.542, height: 1.149 },
  centerOfMassOffset: [0, 0.32, 0],
  enginePowerCurveRpm: [
    { rpm: 900, torqueNm: 340 },
    { rpm: 2500, torqueNm: 520 },
    { rpm: 4000, torqueNm: 560 },
    { rpm: 5500, torqueNm: 500 },
    { rpm: 6500, torqueNm: 400 },
  ],
  topSpeedKph: 240,
  gearRatios: [3.8, 2.6, 1.9, 1.5, 1.2],
  steeringCurve: [
    { speedKph: 0, maxSteerDeg: 30 },
    { speedKph: 80, maxSteerDeg: 18 },
    { speedKph: 160, maxSteerDeg: 9 },
    { speedKph: 230, maxSteerDeg: 5 },
  ],
  gripBySurface: { asphalt: 0.95, dirt: 0.5, sand: 0.3, ice: 0.12, grass: 0.4, snow: 0.2 },
  driftThreshold: { entrySlipAngleDeg: 16, exitSlipAngleDeg: 9 },
  suspension: { stiffness: 62000, damping: 4800, travel: 0.16 },
  nitro: { capacity: 90, regenPerSecond: 3, boostForceN: 11000, drainPerSecond: 30 },
  braking: { maxForceN: 13000, balanceFrontRear: 0.55 },
  assets: {
    modelPath: `${MODEL_BASE}/lod0.glb`,
    lodPaths: [`${MODEL_BASE}/lod1.glb`, `${MODEL_BASE}/lod2.glb`],
    wheelBoneNames: ['WheelFrontL', 'WheelFrontR', 'WheelRearL', 'WheelRearR'],
    defaultPaintHex: '#14213D',
    paintMaterialName: 'Paint 1 Carmine',
  },
  audio: { engineProfile: 'muscle_v8' },
  customizationSlots: { paint: true, wheels: ['stock'], decalZones: ['hood', 'doors', 'rear'], neon: true, plate: true },
};

const REGISTRY: Record<string, VehicleDefinition> = {
  sports_concept_01: SPORTS_CONCEPT_01,
  muscle_concept_01: MUSCLE_CONCEPT_01,
};

export function getVehicleDefinition(id: string): VehicleDefinition {
  return REGISTRY[id] ?? REGISTRY['sports_concept_01']!;
}

export function listVehicleDefinitions(): VehicleDefinition[] {
  return Object.values(REGISTRY);
}
