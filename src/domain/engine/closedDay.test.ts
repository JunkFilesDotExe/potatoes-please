import { describe, expect, it } from 'vitest';
import { BASE_LOADOUT } from '../economy/loadout';
import { reopenClosedDay, tallyClosedDay } from './closedDay';
import { completeCurrentDay } from './shiftDevCommands';
import { judgeCurrentTuber, startDay } from './shiftEngine';

describe('reopenClosedDay', () => {
  it('brings back a finished day with its tally and keeps it over', () => {
    const opened = startDay(3, 11, BASE_LOADOUT).state;
    const shift = completeCurrentDay(judgeCurrentTuber(opened, 'chute').state).state;
    const tally = tallyClosedDay(shift);

    const reopened = reopenClosedDay(3, 11, BASE_LOADOUT, tally);

    expect(reopened.phase).toBe('day_complete');
    expect(reopened.dayNumber).toBe(3);
    expect(tallyClosedDay(reopened)).toEqual(tally);
    expect(judgeCurrentTuber(reopened, 'pot').state).toBe(reopened);
  });

  it('keeps what the line sorted on a line shift', () => {
    const tally = {
      ...tallyClosedDay(startDay(7, 4, BASE_LOADOUT).state),
      quotaCompleted: 30,
      lineJudged: 12,
      elapsedSeconds: 360,
      inspectorMood: 'approving' as const,
    };

    expect(tallyClosedDay(reopenClosedDay(7, 4, BASE_LOADOUT, tally))).toEqual(tally);
  });
});
