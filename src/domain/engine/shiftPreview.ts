import { DEFAULT_TUBER_GRID_SIZE } from '../potato/tuberBuffer';
import { type VarietyId } from '../potato/variety';
import { getDayDirective, type DirectiveCode, type InspectorKind } from '../rules/directives';
import { createSeededRng, nextSeededInt } from './prng';

export type { DirectiveCode, InspectorKind };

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
  const directive = getDayDirective(dayNumber);
  const rng = createSeededRng(seed + directive.dayNumber * 97);
  const varietyIndex = nextSeededInt(rng, 0, directive.varietyPool.length);
  const openingVariety = directive.varietyPool[varietyIndex] ?? 'russet';

  return {
    dayNumber: directive.dayNumber,
    inspector: directive.inspector,
    quotaTarget: directive.quotaTarget,
    activeDirective: directive.code,
    boardResolution: DEFAULT_TUBER_GRID_SIZE,
    openingVariety,
  };
}
