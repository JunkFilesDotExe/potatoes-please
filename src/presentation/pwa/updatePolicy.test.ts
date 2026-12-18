import { describe, expect, it } from 'vitest';
import { reloadsAfterTakeover, takesOverAtStart } from './updatePolicy';

describe('update policy', () => {
  it('lets only a version that was already waiting take over a running copy', () => {
    expect(takesOverAtStart(true, true)).toBe(true);
    expect(takesOverAtStart(false, true)).toBe(false);
    expect(takesOverAtStart(true, false)).toBe(false);
  });

  it('reloads only after asking, and never once the player has touched the game', () => {
    expect(reloadsAfterTakeover(true, false)).toBe(true);
    expect(reloadsAfterTakeover(true, true)).toBe(false);
    expect(reloadsAfterTakeover(false, false)).toBe(false);
  });
});
