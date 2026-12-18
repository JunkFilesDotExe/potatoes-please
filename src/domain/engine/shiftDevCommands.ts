import { DEFECT_KIND } from '../potato/tuberBuffer';
import type { VarietyId } from '../potato/variety';
import type { ShiftCommandResult, ShiftState } from './shiftEngine';
import { spawnTuberOfVariety, tuberSeedFor } from './tuberSpawner';

/**
 * Puts the sack's next potato on the desk as a variety of choice, straight from the sack, for
 * dev/QA testing.
 */
export function spawnVarietyInShift(state: ShiftState, variety: VarietyId): ShiftCommandResult {
  const index = state.line.nextIndex;
  const tuberSeed = tuberSeedFor(state.seed, state.dayNumber, index);
  return {
    state: {
      ...state,
      phase: 'active',
      currentTuber: spawnTuberOfVariety(variety, tuberSeed),
      deskEmpty: false,
      line: { ...state.line, nextIndex: index + 1 },
    },
    events: [],
  };
}

/**
 * Strips all dirt and skin layers on both sides of the active tuber without touching flesh.
 */
export function stripCurrentTuberSkin(state: ShiftState): ShiftCommandResult {
  const { front, back } = state.currentTuber.sides;
  front.dirtDepth.fill(0);
  front.skinDepth.fill(0);
  back.dirtDepth.fill(0);
  back.skinDepth.fill(0);
  return {
    state: { ...state },
    events: [],
  };
}

/**
 * Clears all defects on both sides of the active tuber for dev/QA verification.
 */
export function cleanCurrentTuberDefects(state: ShiftState): ShiftCommandResult {
  const { front, back } = state.currentTuber.sides;
  front.defectKind.fill(DEFECT_KIND.None);
  front.defectDepth.fill(0);
  back.defectKind.fill(DEFECT_KIND.None);
  back.defectDepth.fill(0);
  return {
    state: { ...state },
    events: [],
  };
}

/**
 * Marks the current day complete and emits DayCompleted for testing the shift summary.
 */
export function completeCurrentDay(state: ShiftState): ShiftCommandResult {
  const quotaCompleted = Math.max(state.quotaCompleted, state.directive.quotaTarget);
  return {
    state: {
      ...state,
      phase: 'day_complete',
      quotaCompleted,
    },
    events: [
      {
        type: 'DayCompleted',
        dayNumber: state.dayNumber,
        quotaCompleted,
        citationsIssued: state.citationsIssued,
        netEarnings: state.earningsTotal - state.penaltiesTotal,
        shortfall: 0,
      },
    ],
  };
}
