import type { ShiftLoadout } from '../economy/loadout';
import type { InspectorMood } from '../rules/directives';
import { startDay, type ShiftState } from './shiftEngine';

/** What a finished day leaves on its evening books besides the ledger. */
export interface ClosedDayTally {
  readonly quotaCompleted: number;
  readonly tubersJudged: number;
  readonly citationsIssued: number;
  readonly earningsTotal: number;
  readonly penaltiesTotal: number;
  readonly shortfall: number;
  readonly shortfallFine: number;
  readonly elapsedSeconds: number;
  readonly lineJudged: number;
  readonly inspectorMood: InspectorMood;
}

/** Reads the tally off a finished day. */
export function tallyClosedDay(shift: ShiftState): ClosedDayTally {
  return {
    quotaCompleted: shift.quotaCompleted,
    tubersJudged: shift.tubersJudged,
    citationsIssued: shift.citationsIssued,
    earningsTotal: shift.earningsTotal,
    penaltiesTotal: shift.penaltiesTotal,
    shortfall: shift.shortfall,
    shortfallFine: shift.shortfallFine,
    elapsedSeconds: shift.elapsedSeconds,
    lineJudged: shift.lineJudged,
    inspectorMood: shift.inspectorMood,
  };
}

/**
 * Rebuilds a day that has already ended from its tally, so its evening can be shown again. The
 * day stays over: nothing on it can be worked.
 */
export function reopenClosedDay(
  dayNumber: number,
  seed: number,
  loadout: ShiftLoadout,
  tally: ClosedDayTally,
): ShiftState {
  const opened = startDay(dayNumber, seed, loadout).state;
  return { ...opened, ...tally, phase: 'day_complete', deskEmpty: true, lastJudgment: null };
}
