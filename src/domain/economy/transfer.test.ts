import { describe, expect, it } from 'vitest';
import { NEW_CAREER } from './career';
import {
  canPetitionForTransfer,
  petitionForTransfer,
  TRANSFER_FIRST_EVENING,
  TRANSFER_PRICE,
} from './transfer';

describe('transfer petition', () => {
  const saved = { ...NEW_CAREER, balance: TRANSFER_PRICE + 40 };

  it('opens on its evening and only for a player who can pay', () => {
    expect(canPetitionForTransfer(saved, TRANSFER_FIRST_EVENING - 1)).toBe(false);
    expect(canPetitionForTransfer(saved, TRANSFER_FIRST_EVENING)).toBe(true);
    const short = { ...saved, balance: TRANSFER_PRICE - 1 };
    expect(canPetitionForTransfer(short, TRANSFER_FIRST_EVENING)).toBe(false);
    expect(petitionForTransfer(short, TRANSFER_FIRST_EVENING)).toBe(short);
  });

  it('takes the price once and ends the career', () => {
    const done = petitionForTransfer(saved, TRANSFER_FIRST_EVENING);
    expect(done.balance).toBe(40);
    expect(done.ending).toBe('transfer');
    expect(petitionForTransfer(done, TRANSFER_FIRST_EVENING + 1)).toBe(done);
  });
});
