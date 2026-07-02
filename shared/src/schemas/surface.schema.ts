import { z } from 'zod';

export const surfaceTypeSchema = z.enum(['asphalt', 'dirt', 'sand', 'ice', 'grass', 'snow']);
export type SurfaceType = z.infer<typeof surfaceTypeSchema>;
