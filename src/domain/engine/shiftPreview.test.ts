import { describe, expect, it } from 'vitest';
import { createShiftPreview, DEFAULT_BOARD_RESOLUTION } from './shiftPreview';

describe('createShiftPreview', () => {
  it('runs deterministically in a DOM-free domain environment', () => {
    expect(typeof (globalThis as Record<string, unknown>).window).toBe('undefined');

    const first = createShiftPreview(42, 1);
    const second = createShiftPreview(42, 1);

    expect(first).toEqual(second);
    expect(first.dayNumber).toBe(1);
    expect(first.inspector).toBe('babushka');
    expect(first.quotaTarget).toBe(6);
    expect(first.boardResolution).toBe(DEFAULT_BOARD_RESOLUTION);
  });

  it('escalates inspector and quota on later days', () => {
    const dayThree = createShiftPreview(42, 3);

    expect(dayThree.dayNumber).toBe(3);
    expect(dayThree.inspector).toBe('ministry');
    expect(dayThree.quotaTarget).toBe(14);
    expect(dayThree.activeDirective).toBe('buried_eyes');
  });
});
