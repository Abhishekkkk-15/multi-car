import { trackDefinitionSchema, type TrackDefinition } from '@multi-car/shared';
import { cityCircuit01 } from './city_circuit_01';

const rawTracks: TrackDefinition[] = [cityCircuit01];

/** Validated at module-load time — malformed track data fails here, never mid-race. */
export const TRACK_DEFINITIONS: TrackDefinition[] = rawTracks.map((raw, i) => {
  const result = trackDefinitionSchema.safeParse(raw);
  if (!result.success) {
    throw new Error(
      `Track definition at index ${i} ("${raw.id}") failed validation:\n${result.error.message}`,
    );
  }
  return result.data;
});

export function getTrackDefinition(id: string): TrackDefinition {
  const def = TRACK_DEFINITIONS.find((t) => t.id === id);
  if (!def) throw new Error(`Track definition not found: "${id}"`);
  return def;
}

export function listTrackDefinitions(): TrackDefinition[] {
  return TRACK_DEFINITIONS;
}
