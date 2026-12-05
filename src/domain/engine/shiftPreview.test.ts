import { describe, expect, it } from 'vitest';
import { DEFAULT_TUBER_GRID_SIZE } from '../potato/tuberBuffer';
import { createShiftPreview } from './shiftPreview';

describe('createShiftPreview', () => {
  it('runs deterministically in a DOM-free domain environment', () => {
    expect(typeof (globalThis as Record<string, unknown>).window).toBe('undefined');

    const first = createShiftPreview(42, 1);
    const second = createShiftPreview(42, 1);

    expect(first).toEqual(second);
    expect(first.dayNumber).toBe(1);
    expect(first.inspector).toBe('babushka');
    expect(first.quotaTarget).toBe(6);
    expect(first.boardResolution).toBe(DEFAULT_TUBER_GRID_SIZE);
  });

  it('escalates inspector and quota on later days', () => {
    const dayTwo = createShiftPreview(42, 2);
    const dayThree = createShiftPreview(42, 3);

    expect(dayTwo.dayNumber).toBe(2);
    expect(dayTwo.inspector).toBe('ministry');
    expect(dayTwo.quotaTarget).toBe(10);
    expect(dayTwo.activeDirective).toBe('buried_eyes');

    expect(dayThree.dayNumber).toBe(3);
    expect(dayThree.inspector).toBe('ministry');
    expect(dayThree.quotaTarget).toBe(14);
    expect(dayThree.activeDirective).toBe('strict_audit');
  });
});
