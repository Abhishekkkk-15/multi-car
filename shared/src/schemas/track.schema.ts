import { z } from 'zod';
import { boxVolumeSchema, vec3Schema } from './primitives.schema';
import { surfaceTypeSchema } from './surface.schema';

export const trackBiomeSchema = z.enum(['city', 'desert', 'snow', 'mountain', 'night_city']);
export type TrackBiome = z.infer<typeof trackBiomeSchema>;

export const routeNodeSchema = z.object({
  id: z.string().min(1),
  position: vec3Schema,
});

export const routeEdgeSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  isShortcut: z.boolean(),
});

export const checkpointSchema = z.object({
  id: z.string().min(1),
  orderIndex: z.number().int().nonnegative(),
  volume: boxVolumeSchema,
  routeNodeId: z.string().min(1),
});
export type Checkpoint = z.infer<typeof checkpointSchema>;

export const startGridSlotSchema = z.object({
  position: vec3Schema,
  rotationY: z.number(),
});

export const boundarySchema = z.object({
  volume: boxVolumeSchema,
  type: z.enum(['soft', 'hard']),
});

export const trackSectorSchema = z.object({
  id: z.string().min(1),
  bounds: boxVolumeSchema,
  propBundlePath: z.string().min(1),
});

export const surfaceZoneSchema = z.object({
  volume: boxVolumeSchema,
  surface: surfaceTypeSchema,
});

/**
 * Data-driven track definition (TDD §5). The route graph (not a single
 * spline) is what allows multiple routes/shortcuts without new systems
 * per track.
 */
export const trackDefinitionSchema = z.object({
  id: z.string().min(1),
  displayName: z.string().min(1),
  biome: trackBiomeSchema,
  sceneAssetPath: z.string().min(1),
  hdriPath: z.string().min(1),
  routeGraph: z.object({
    nodes: z.array(routeNodeSchema).min(2),
    edges: z.array(routeEdgeSchema).min(1),
  }),
  checkpoints: z.array(checkpointSchema).min(2),
  startGrid: z.array(startGridSlotSchema).min(1),
  boundaries: z.array(boundarySchema),
  sectors: z.array(trackSectorSchema),
  surfaceZones: z.array(surfaceZoneSchema),
});

export type TrackDefinition = z.infer<typeof trackDefinitionSchema>;
export type RouteGraph = TrackDefinition['routeGraph'];
