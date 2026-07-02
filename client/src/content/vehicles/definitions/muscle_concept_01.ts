import type { VehicleDefinition } from '@multi-car/shared';

const MODEL_BASE = '/assets/vehicles/car_concept';

/**
 * Muscle-class vehicle. Deliberately reuses the same "Car Concept" mesh
 * as sports_concept_01 (assets-source/vehicles/car_concept/CREDITS.md) —
 * disclosed placeholder duplication pending dedicated Muscle-class art
 * (see ROADMAP.md content plan). Every value below that differs from
 * sports_concept_01 is real content-manifest data, not engine code —
 * this pair is the Phase 3 proof that the vehicle pipeline is genuinely
 * data-driven (MILESTONES.md Phase 3 exit criteria).
 */
export const muscleConcept01: VehicleDefinition = {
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
  customizationSlots: {
    paint: true,
    wheels: ['stock'],
    decalZones: ['hood', 'doors', 'rear'],
    neon: true,
    plate: true,
  },
};
