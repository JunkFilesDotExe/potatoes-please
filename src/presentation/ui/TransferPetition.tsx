import type { LocalizedText } from '../../application/i18n/messages';
import type { CareerState } from '../../domain/economy/career';
import { canPetitionForTransfer, TRANSFER_PRICE } from '../../domain/economy/transfer';
import { useTwoPressConfirm } from './useTwoPressConfirm';

interface TransferPetitionProps {
  readonly text: LocalizedText;
  readonly career: CareerState;
  readonly dayNumber: number;
  readonly onSign: () => void;
}

/**
 * The petition slip on a late evening: the price, and the way off the line. Signing ends the
 * career, so it takes a deliberate second press, like starting over.
 */
export function TransferPetition({ text, career, dayNumber, onSign }: TransferPetitionProps) {
  const affordable = canPetitionForTransfer(career, dayNumber);
  const { confirming, onClick, onKeyDown } = useTwoPressConfirm(onSign);

  const label = !affordable
    ? text.transfer.short(Math.max(0, TRANSFER_PRICE - career.balance))
    : confirming
      ? text.transfer.signConfirm
      : text.transfer.sign;

  return (
    <section class="transfer-slip" aria-labelledby="transfer-heading">
      <h3 class="transfer-heading" id="transfer-heading">
        {text.transfer.heading}
      </h3>
      <p class="transfer-lead">{text.transfer.lead(TRANSFER_PRICE)}</p>
      <button
        type="button"
        class={`action-btn action-neutral transfer-sign-btn${confirming ? ' is-confirming' : ''}`}
        data-testid="transfer-sign-btn"
        aria-label={affordable ? text.transfer.sign : undefined}
        disabled={!affordable}
        onKeyDown={onKeyDown}
        onClick={onClick}
      >
        {label}
      </button>
      <span class="sr-only" role="status">
        {confirming ? text.transfer.signConfirm : ''}
      </span>
    </section>
  );
}
