import { describe, expect, it } from 'vitest';
import { closeDayBooks, NEW_CAREER, type DayResult } from './career';
import { DISMISSAL_DEBT } from './dismissal';

const badDay: DayResult = {
  dayNumber: 7,
  inspector: 'ministry',
  grossPay: 0,
  fines: 40,
  citationsIssued: 4,
  payPerCleanTuber: 15,
  shortfallFine: 0,
};

describe('dismissal', () => {
  it('dismisses a worker whose books close past the debt limit', () => {
    const near = { ...NEW_CAREER, balance: -DISMISSAL_DEBT + 52 };
    const kept = closeDayBooks(badDay, near).career;
    expect(kept.balance).toBe(-DISMISSAL_DEBT);
    expect(kept.ending).toBeUndefined();
    const gone = closeDayBooks(badDay, kept).career;
    expect(gone.ending).toBe('dismissal');
  });

  it("never dismisses in Babushka's kitchen or after a transfer", () => {
    const deep = { ...NEW_CAREER, balance: -DISMISSAL_DEBT * 3 };
    expect(closeDayBooks({ ...badDay, inspector: 'babushka' }, deep).career.ending).toBeUndefined();
    expect(closeDayBooks(badDay, { ...deep, ending: 'transfer' }).career.ending).toBe('transfer');
  });
});
