import { DEFAULT_TUBER_GRID_SIZE } from '../potato/tuberBuffer';
import { DAY_ONE_VARIETY_POOL, type VarietyId } from '../potato/variety';
import { createSeededRng, nextSeededInt } from './prng';

export type InspectorKind = 'babushka' | 'ministry';
export type DirectiveCode = 'clean_skin' | 'buried_eyes';

export interface ShiftPreviewSnapshot {
  readonly dayNumber: number;
  readonly inspector: InspectorKind;
  readonly quotaTarget: number;
  readonly activeDirective: DirectiveCode;
  readonly boardResolution: number;
  readonly openingVariety: VarietyId;
}

/**
 * Builds the deterministic opening shift state for a given seed and day.
 */
export function createShiftPreview(seed: number, dayNumber = 1): ShiftPreviewSnapshot {
  const normalizedDay = Math.max(1, Math.floor(dayNumber));
  const rng = createSeededRng(seed + normalizedDay * 97);
  const varietyIndex = nextSeededInt(rng, 0, DAY_ONE_VARIETY_POOL.length);
  const openingVariety = DAY_ONE_VARIETY_POOL[varietyIndex] ?? 'russet';

  return {
    dayNumber: normalizedDay,
    inspector: normalizedDay <= 2 ? 'babushka' : 'ministry',
    quotaTarget: 6 + (normalizedDay - 1) * 4,
    activeDirective: normalizedDay === 1 ? 'clean_skin' : 'buried_eyes',
    boardResolution: DEFAULT_TUBER_GRID_SIZE,
    openingVariety,
  };
}
