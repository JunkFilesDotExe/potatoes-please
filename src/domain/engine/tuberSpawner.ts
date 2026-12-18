import type { TuberState } from '../potato/tuberBuffer';
import { generateTuber } from '../potato/tuberGenerator';
import type { VarietyId } from '../potato/variety';
import type { DirectiveSet } from '../rules/directives';
import { createSeededRng, nextSeededInt } from './prng';

/** Seed of the potato at a given place in a day, so a shift replays the same line of potatoes. */
export function tuberSeedFor(seed: number, dayNumber: number, tuberIndex: number): number {
  return seed + dayNumber * 1009 + tuberIndex * 131;
}

/** Generates a potato of the given variety, straight out of the sack. */
export function spawnTuberOfVariety(variety: VarietyId, tuberSeed: number): TuberState {
  return generateTuber(variety, tuberSeed);
}

/** Draws the potato at a place in the day's sack from the day's variety pool. */
export function spawnNextTuber(
  seed: number,
  dayNumber: number,
  tuberIndex: number,
  directive: DirectiveSet,
): TuberState {
  const tuberSeed = tuberSeedFor(seed, dayNumber, tuberIndex);
  const rng = createSeededRng(tuberSeed);
  const poolIndex = nextSeededInt(rng, 0, directive.varietyPool.length);
  const variety = directive.varietyPool[poolIndex] ?? 'russet';
  return spawnTuberOfVariety(variety, tuberSeed);
}
