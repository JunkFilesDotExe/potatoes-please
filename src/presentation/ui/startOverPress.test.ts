import { describe, expect, it } from 'vitest';
import { START_OVER_SETTLE_MS, startOverStep } from './startOverPress';

describe('startOverStep', () => {
  it('arms on the first press and starts over on a deliberate second one', () => {
    expect(startOverStep(null, 1000)).toBe('arm');
    expect(startOverStep(1000, 1000 + START_OVER_SETTLE_MS)).toBe('start_over');
    expect(startOverStep(1000, 1000 + START_OVER_SETTLE_MS * 3)).toBe('start_over');
  });

  it('ignores the second click of a double-click or a quick double tap', () => {
    expect(startOverStep(1000, 1150)).toBe('ignore');
    expect(startOverStep(1000, 1000 + START_OVER_SETTLE_MS - 1)).toBe('ignore');
  });
});
