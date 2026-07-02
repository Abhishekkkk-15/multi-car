import type { VehicleDefinition } from '@multi-car/shared';

const MODEL_BASE = '/assets/vehicles/car_concept';

/**
 * Sports-class starter vehicle. Mesh sourced from KhronosGroup's CC-BY-4.0
 * "Car Concept" sample asset (assets-source/vehicles/car_concept/CREDITS.md)
 * — a temporary stand-in for licensed art per ROADMAP.md's content plan.
 */
export const sportsConcept01: VehicleDefinition = {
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
  customizationSlots: {
    paint: true,
    wheels: ['stock'],
    decalZones: ['hood', 'doors', 'rear'],
    neon: true,
    plate: true,
  },
};
