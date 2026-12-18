import { describe, expect, it } from 'vitest';
import { START_OVER_SETTLE_MS, startOverStep } from './startOverPress';

describe('startOverStep', () => {
  it('arms on the first press and starts over on a deliberate second one', () => {
    expect(startOverStep(null, 1000, 1)).toBe('arm');
    expect(startOverStep(1000, 1000 + START_OVER_SETTLE_MS, 1)).toBe('start_over');
    // Keyboard presses report no click count.
    expect(startOverStep(1000, 1000 + START_OVER_SETTLE_MS + 50, 0)).toBe('start_over');
  });

  it('ignores a double-click, a quick double tap and the second click of a pair', () => {
    expect(startOverStep(1000, 1150, 1)).toBe('ignore');
    expect(startOverStep(1000, 1000 + START_OVER_SETTLE_MS * 2, 2)).toBe('ignore');
    expect(startOverStep(null, 1000, 2)).toBe('ignore');
  });
});
