import { vehicleDefinitionSchema, type VehicleDefinition } from '@multi-car/shared';
import { sportsConcept01 } from './definitions/sports_concept_01';
import { muscleConcept01 } from './definitions/muscle_concept_01';

const rawDefinitions: VehicleDefinition[] = [sportsConcept01, muscleConcept01];

/**
 * Every content record is zod-validated at module load — malformed
 * vehicle data fails here, at content-load time, never mid-race
 * (TDD §14). Adding a vehicle is exactly: add a definition file, import
 * it here. No other engine code changes (MILESTONES.md Phase 3).
 */
function validateAll(definitions: VehicleDefinition[]): Map<string, VehicleDefinition> {
  const map = new Map<string, VehicleDefinition>();
  for (const def of definitions) {
    const result = vehicleDefinitionSchema.safeParse(def);
    if (!result.success) {
      throw new Error(
        `Invalid VehicleDefinition "${def.id}": ${result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`,
      );
    }
    if (map.has(def.id)) {
      throw new Error(`Duplicate vehicle id "${def.id}" in content manifest`);
    }
    map.set(def.id, result.data);
  }
  return map;
}

const vehicleManifest = validateAll(rawDefinitions);

export function getVehicleDefinition(id: string): VehicleDefinition {
  const def = vehicleManifest.get(id);
  if (!def) {
    throw new Error(`No vehicle registered with id "${id}"`);
  }
  return def;
}

export function listVehicleDefinitions(): VehicleDefinition[] {
  return Array.from(vehicleManifest.values());
}
