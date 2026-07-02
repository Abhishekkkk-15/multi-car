import type { RuleSet } from './RuleSet';
import { ClassicRaceRuleSet } from './ClassicRaceRuleSet';
import { TimeTrialRuleSet } from './TimeTrialRuleSet';
import { KnockoutRuleSet } from './KnockoutRuleSet';
import { NitroRushRuleSet } from './NitroRushRuleSet';
import { TeamRaceRuleSet } from './TeamRaceRuleSet';

export type RuleSetFactory = () => RuleSet;

const registry = new Map<string, RuleSetFactory>();

/** Registers a game mode. Called once per mode at server/client startup. */
export function registerRuleSet(id: string, factory: RuleSetFactory): void {
  if (registry.has(id)) {
    throw new Error(`RuleSet already registered for mode id "${id}"`);
  }
  registry.set(id, factory);
}

/** Instantiates a fresh RuleSet for a new race. Throws if the mode id is unknown. */
export function createRuleSet(id: string): RuleSet {
  const factory = registry.get(id);
  if (!factory) {
    throw new Error(`No RuleSet registered for mode id "${id}"`);
  }
  return factory();
}

export function listRegisteredModes(): string[] {
  return Array.from(registry.keys());
}

/** Test/dev-only escape hatch — clears all registrations. */
export function clearRuleSetRegistryForTests(): void {
  registry.clear();
}

// Built-in modes registered at module load — avoids requiring explicit startup calls.
registerRuleSet('classic',    () => new ClassicRaceRuleSet());
registerRuleSet('time_trial', () => new TimeTrialRuleSet());
registerRuleSet('knockout',   () => new KnockoutRuleSet());
registerRuleSet('nitro_rush', () => new NitroRushRuleSet());
registerRuleSet('team_race',  () => new TeamRaceRuleSet());
