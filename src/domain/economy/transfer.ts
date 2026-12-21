import type { CareerState } from './career';

/**
 * The way off the line: a transfer to a desk job, bought with the career's savings. Signing the
 * petition ends the run. It sits outside the blueprint catalog so it can be retuned or removed in
 * one place.
 */
export const TRANSFER_PRICE = 9000;
/** The first evening (by finished day number) on which the petition is on the table. */
export const TRANSFER_FIRST_EVENING = 12;

/** Whether the petition is on the table this evening at all, affordable or not. */
export function transferOffered(dayNumber: number): boolean {
  return dayNumber >= TRANSFER_FIRST_EVENING;
}

export function canPetitionForTransfer(career: CareerState, dayNumber: number): boolean {
  return (
    career.ending === undefined && transferOffered(dayNumber) && career.balance >= TRANSFER_PRICE
  );
}

/** Pays for the transfer and ends the career, or returns it unchanged if it isn't allowed. */
export function petitionForTransfer(career: CareerState, dayNumber: number): CareerState {
  return canPetitionForTransfer(career, dayNumber)
    ? { ...career, balance: career.balance - TRANSFER_PRICE, ending: 'transfer' }
    : career;
}
