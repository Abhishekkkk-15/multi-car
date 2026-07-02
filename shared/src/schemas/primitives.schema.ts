import { z } from 'zod';

export const vec3Schema = z.tuple([z.number(), z.number(), z.number()]);
export type Vec3 = z.infer<typeof vec3Schema>;

/** Axis-aligned-with-optional-yaw box volume, used for checkpoints/boundaries/sectors. */
export const boxVolumeSchema = z.object({
  center: vec3Schema,
  halfExtents: vec3Schema,
  rotationY: z.number().optional(),
});
export type BoxVolume = z.infer<typeof boxVolumeSchema>;
