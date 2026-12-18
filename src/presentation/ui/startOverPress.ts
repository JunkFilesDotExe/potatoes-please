/** A second press sooner than this after arming is a double-click or a key bounce, not a yes. */
export const START_OVER_SETTLE_MS = 600;

export type StartOverStep = 'arm' | 'start_over' | 'ignore';

/**
 * Decides what a press on "Start over" does. The first press only arms it; the career is dropped
 * on a deliberate second press, never on the tail of a double-click or a quick double tap.
 */
export function startOverStep(
  armedAt: number | null,
  now: number,
  clickCount: number,
): StartOverStep {
  if (clickCount > 1) {
    return 'ignore';
  }
  if (armedAt === null) {
    return 'arm';
  }
  return now - armedAt >= START_OVER_SETTLE_MS ? 'start_over' : 'ignore';
}
