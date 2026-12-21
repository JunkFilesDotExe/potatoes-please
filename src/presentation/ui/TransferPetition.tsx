import { useEffect, useRef, useState } from 'preact/hooks';
import type { LocalizedText } from '../../application/i18n/messages';
import type { CareerState } from '../../domain/economy/career';
import { canPetitionForTransfer, TRANSFER_PRICE } from '../../domain/economy/transfer';
import { startOverStep } from './startOverPress';

/** How long the armed petition waits for its second press before it settles back. */
const SIGN_CONFIRM_MS = 4000;

interface TransferPetitionProps {
  readonly text: LocalizedText;
  readonly career: CareerState;
  readonly dayNumber: number;
  readonly onSign: () => void;
}

/**
 * The petition slip under a late evening's books: the price, and the way off the line. Signing
 * ends the career, so it takes a deliberate second press, like starting over.
 */
export function TransferPetition({ text, career, dayNumber, onSign }: TransferPetitionProps) {
  const affordable = canPetitionForTransfer(career, dayNumber);
  const [confirming, setConfirming] = useState(false);
  const armedAtRef = useRef<number | null>(null);

  useEffect(() => {
    if (!confirming) {
      armedAtRef.current = null;
      return undefined;
    }
    const calm = window.setTimeout(() => {
      setConfirming(false);
    }, SIGN_CONFIRM_MS);
    return () => {
      window.clearTimeout(calm);
    };
  }, [confirming]);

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
        onKeyDown={(event) => {
          // A held Enter repeats clicks; only a fresh press counts.
          if (event.repeat) {
            event.preventDefault();
          }
        }}
        onClick={(event) => {
          const step = startOverStep(armedAtRef.current, event.timeStamp);
          if (step === 'arm') {
            armedAtRef.current = event.timeStamp;
            setConfirming(true);
          } else if (step === 'start_over') {
            setConfirming(false);
            onSign();
          }
        }}
      >
        {label}
      </button>
      <span class="sr-only" role="status">
        {confirming ? text.transfer.signConfirm : ''}
      </span>
    </section>
  );
}
