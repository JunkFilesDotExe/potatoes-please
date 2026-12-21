/**
 * The Ministry's patience with debt: a worker whose books close a Ministry day more than this far
 * below zero is dismissed, which ends the career. It sits apart from the books so it can be
 * retuned or removed in one place.
 */
export const DISMISSAL_DEBT = 200;

export function dismissedAt(balance: number): boolean {
  return balance < -DISMISSAL_DEBT;
}
