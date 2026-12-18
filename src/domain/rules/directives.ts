import type { VarietyId } from '../potato/variety';
import type { ToolId } from '../tools/peelTool';

export type InspectorKind = 'babushka' | 'ministry';
export type DirectiveCode = 'clean_skin' | 'buried_eyes' | 'strict_audit';
export type InspectorMood = 'approving' | 'unimpressed' | 'suspicious' | 'furious';

export interface DirectiveSet {
  readonly dayNumber: number;
  readonly inspector: InspectorKind;
  readonly code: DirectiveCode;
  readonly quotaTarget: number;
  readonly unlockedTools: readonly ToolId[];
  readonly varietyPool: readonly VarietyId[];
  readonly maxDirtRemainingRatio: number;
  readonly maxSkinRemainingRatio: number;
  readonly maxExposedEyeSpots: number;
  readonly maxExposedBruiseSpots: number;
  readonly enforceSolanineBan: boolean;
  readonly maxFleshWasteRatio: number | null;
  readonly payPerCleanTuber: number;
  readonly penaltyPerCitation: number;
  readonly contrabandPenalty: number;
  /** Length of a line shift on the wall clock, or null when the day runs until the quota is met. */
  readonly shiftSeconds: number | null;
}

type DirectiveTemplate = Omit<DirectiveSet, 'dayNumber' | 'quotaTarget' | 'shiftSeconds'>;

const DAY_ONE_DIRECTIVE: DirectiveTemplate = {
  inspector: 'babushka',
  code: 'clean_skin',
  unlockedTools: ['paring_knife'],
  varietyPool: ['young_yellow', 'russet', 'sprouted'],
  maxDirtRemainingRatio: 0.1,
  maxSkinRemainingRatio: 0.08,
  maxExposedEyeSpots: 1,
  maxExposedBruiseSpots: 1,
  enforceSolanineBan: false,
  maxFleshWasteRatio: null,
  payPerCleanTuber: 10,
  penaltyPerCitation: 4,
  contrabandPenalty: 10,
};

const DAY_TWO_DIRECTIVE: DirectiveTemplate = {
  inspector: 'ministry',
  code: 'buried_eyes',
  unlockedTools: ['paring_knife'],
  varietyPool: ['russet', 'red_import', 'sprouted', 'green_contraband'],
  maxDirtRemainingRatio: 0.05,
  maxSkinRemainingRatio: 0.04,
  maxExposedEyeSpots: 0,
  maxExposedBruiseSpots: 1,
  enforceSolanineBan: true,
  maxFleshWasteRatio: null,
  payPerCleanTuber: 12,
  penaltyPerCitation: 6,
  contrabandPenalty: 14,
};

const DAY_THREE_PLUS_DIRECTIVE: DirectiveTemplate = {
  inspector: 'ministry',
  code: 'strict_audit',
  unlockedTools: ['paring_knife'],
  varietyPool: ['russet', 'red_import', 'sprouted', 'green_contraband'],
  maxDirtRemainingRatio: 0.04,
  maxSkinRemainingRatio: 0.03,
  maxExposedEyeSpots: 0,
  maxExposedBruiseSpots: 0,
  enforceSolanineBan: true,
  maxFleshWasteRatio: 0.22,
  payPerCleanTuber: 15,
  penaltyPerCitation: 8,
  contrabandPenalty: 18,
};

/** Babushka's kitchen is a short warm-up: three potatoes, then the knock at the door. */
const DAY_ONE_QUOTA = 3;

/** From this day on the Ministry runs the canteen as a line shift against the clock. */
export const LINE_SHIFT_FIRST_DAY = 6;
/** A line shift lasts this many seconds of real time: eight hours on the canteen clock. */
export const LINE_SHIFT_SECONDS = 360;

function quotaForDay(dayNumber: number): number {
  return dayNumber === 1 ? DAY_ONE_QUOTA : 6 + (dayNumber - 1) * 4;
}

/**
 * Returns the deterministic Ministry/Babushka directive set for a shift day.
 */
export function getDayDirective(dayNumber: number): DirectiveSet {
  const normalizedDay = Math.max(1, Math.floor(dayNumber));
  const quotaTarget = quotaForDay(normalizedDay);
  const shiftSeconds = normalizedDay >= LINE_SHIFT_FIRST_DAY ? LINE_SHIFT_SECONDS : null;
  const base = { dayNumber: normalizedDay, quotaTarget, shiftSeconds };

  if (normalizedDay === 1) {
    return { ...base, ...DAY_ONE_DIRECTIVE };
  }
  if (normalizedDay === 2) {
    return { ...base, ...DAY_TWO_DIRECTIVE };
  }
  return { ...base, ...DAY_THREE_PLUS_DIRECTIVE };
}

/**
 * Whether finishing this day ends Babushka's kitchen and drafts the player into the Ministry, i.e.
 * the day is followed by the conscription scene instead of an ordinary day summary.
 */
export function isConscriptionAfter(dayNumber: number): boolean {
  return (
    getDayDirective(dayNumber).inspector === 'babushka' &&
    getDayDirective(dayNumber + 1).inspector === 'ministry'
  );
}
