import { z } from 'zod';
import { vec3Schema } from './primitives.schema';
import { surfaceTypeSchema } from './surface.schema';

export const vehicleClassSchema = z.enum(['sports', 'muscle', 'super', 'hyper', 'offroad']);
export type VehicleClass = z.infer<typeof vehicleClassSchema>;

export const vehicleUnlockSchema = z.object({
  type: z.enum(['level', 'coins', 'default']),
  value: z.number().nonnegative(),
});

/**
 * Data-driven vehicle definition (TDD §4). Adding a new vehicle of an
 * existing class should require only a new record satisfying this schema
 * plus an asset bundle — never an engine code change.
 */
export const vehicleDefinitionSchema = z.object({
  id: z.string().min(1),
  displayName: z.string().min(1),
  class: vehicleClassSchema,
  unlock: vehicleUnlockSchema,

  // Physical
  mass: z.number().positive(),
  dimensions: z.object({
    length: z.number().positive(),
    width: z.number().positive(),
    height: z.number().positive(),
  }),
  centerOfMassOffset: vec3Schema,

  // Performance curves (sampled, not single scalars, for authored feel)
  enginePowerCurveRpm: z
    .array(z.object({ rpm: z.number().nonnegative(), torqueNm: z.number() }))
    .min(2),
  topSpeedKph: z.number().positive(),
  gearRatios: z.array(z.number().positive()).min(1),

  // Handling
  steeringCurve: z
    .array(z.object({ speedKph: z.number().nonnegative(), maxSteerDeg: z.number().positive() }))
    .min(2),
  gripBySurface: z.record(surfaceTypeSchema, z.number().positive()),
  driftThreshold: z.object({
    entrySlipAngleDeg: z.number().positive(),
    exitSlipAngleDeg: z.number().positive(),
  }),
  suspension: z.object({
    stiffness: z.number().positive(),
    damping: z.number().positive(),
    travel: z.number().positive(),
  }),

  // Resources
  nitro: z.object({
    capacity: z.number().positive(),
    regenPerSecond: z.number().nonnegative(),
    boostForceN: z.number().positive(),
    drainPerSecond: z.number().positive(),
  }),
  braking: z.object({
    maxForceN: z.number().positive(),
    balanceFrontRear: z.number().min(0).max(1),
  }),

  // Presentation
  assets: z.object({
    modelPath: z.string().min(1),
    lodPaths: z.tuple([z.string().min(1), z.string().min(1)]),
    wheelBoneNames: z.array(z.string().min(1)).length(4),
    /** Stock/showroom paint color (hex). Player customization overrides live in PlayerProfile, not here. */
    defaultPaintHex: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    /** Node/material name in the model whose base color is tinted to defaultPaintHex / player paint. */
    paintMaterialName: z.string().min(1),
  }),
  audio: z.object({
    engineProfile: z.string().min(1),
  }),
  customizationSlots: z.object({
    paint: z.boolean(),
    wheels: z.array(z.string()),
    decalZones: z.array(z.string()),
    neon: z.boolean(),
    plate: z.boolean(),
  }),
});

export type VehicleDefinition = z.infer<typeof vehicleDefinitionSchema>;
