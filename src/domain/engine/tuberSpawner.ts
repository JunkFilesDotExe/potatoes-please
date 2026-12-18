import { cloneTuber, type TuberState } from '../potato/tuberBuffer';
import { generateTuber } from '../potato/tuberGenerator';
import type { VarietyId } from '../potato/variety';
import type { DirectiveSet } from '../rules/directives';
import { createSeededRng, nextSeededInt } from './prng';

/** Seed of the potato at a given place in a day, so a shift replays the same line of potatoes. */
export function tuberSeedFor(seed: number, dayNumber: number, tuberIndex: number): number {
  return seed + dayNumber * 1009 + tuberIndex * 131;
}

/** Potatoes generated lately, kept so one made ahead of time isn't made again. */
const recentlyGenerated = new Map<string, TuberState>();
const RECENT_LIMIT = 8;

/**
 * Generates a potato of the given variety, straight out of the sack. Generating is the slow part
 * of a line shift, so the result is remembered and each caller gets its own copy: the same seed
 * always gives the same potato, however it was reached.
 */
export function spawnTuberOfVariety(variety: VarietyId, tuberSeed: number): TuberState {
  return cloneTuber(rememberedTuber(variety, tuberSeed));
}

/** The remembered original, never handed out, so no tool can carve it. */
function rememberedTuber(variety: VarietyId, tuberSeed: number): TuberState {
  const key = `${variety}:${String(tuberSeed)}`;
  let tuber = recentlyGenerated.get(key);
  if (tuber === undefined) {
    tuber = generateTuber(variety, tuberSeed);
    recentlyGenerated.set(key, tuber);
    const oldest = recentlyGenerated.keys().next().value;
    if (recentlyGenerated.size > RECENT_LIMIT && oldest !== undefined) {
      recentlyGenerated.delete(oldest);
    }
  }
  return tuber;
}

function varietyAt(
  seed: number,
  dayNumber: number,
  tuberIndex: number,
  directive: DirectiveSet,
): VarietyId {
  const rng = createSeededRng(tuberSeedFor(seed, dayNumber, tuberIndex));
  const poolIndex = nextSeededInt(rng, 0, directive.varietyPool.length);
  return directive.varietyPool[poolIndex] ?? 'russet';
}

/** Draws the potato at a place in the day's sack from the day's variety pool. */
export function spawnNextTuber(
  seed: number,
  dayNumber: number,
  tuberIndex: number,
  directive: DirectiveSet,
): TuberState {
  const variety = varietyAt(seed, dayNumber, tuberIndex, directive);
  return spawnTuberOfVariety(variety, tuberSeedFor(seed, dayNumber, tuberIndex));
}

/**
 * Generates the potatoes about to leave the sack ahead of time, so that the line doesn't have to
 * while the player is working. It changes nothing a shift can see.
 */
export function prepareUpcomingTubers(
  seed: number,
  dayNumber: number,
  nextIndex: number,
  directive: DirectiveSet,
  count = 2,
): void {
  for (let i = nextIndex; i < nextIndex + count; i += 1) {
    rememberedTuber(varietyAt(seed, dayNumber, i, directive), tuberSeedFor(seed, dayNumber, i));
  }
}
