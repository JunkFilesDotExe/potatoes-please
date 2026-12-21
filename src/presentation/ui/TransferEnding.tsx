import { useEffect, useRef } from 'preact/hooks';
import type { LocalizedText } from '../../application/i18n/messages';
import type { CareerState } from '../../domain/economy/career';
import { InspectorPortrait } from '../portraits/InspectorPortrait';

interface TransferEndingProps {
  readonly text: LocalizedText;
  readonly career: CareerState;
  /** The last day worked; day 1 was Babushka's kitchen, not the line. */
  readonly lastDay: number;
  readonly onNewCareer: () => void;
}

/** The end of a career: the transfer is approved and the desk is cleared for good. */
export function TransferEnding({ text, career, lastDay, onNewCareer }: TransferEndingProps) {
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);
  return (
    <section class="day-complete-overlay" data-testid="transfer-ending">
      <div class="summary-card transfer-ending">
        <div class="summary-header">
          <InspectorPortrait inspector="ministry" mood="approving" size={56} />
          <h2 class="summary-title" ref={titleRef} tabIndex={-1}>
            <span class="memo-stamp">{text.transfer.endingHeading}</span>
          </h2>
        </div>
        <p class="transfer-lead">{text.transfer.endingBody}</p>
        <p class="transfer-lead">
          {text.transfer.endingStats(Math.max(0, lastDay - 1), career.balance)}
        </p>
        <div class="summary-actions">
          <button
            type="button"
            class="action-btn action-pot summary-primary-btn"
            data-testid="new-career-btn"
            onClick={onNewCareer}
          >
            {text.transfer.newCareer}
          </button>
        </div>
      </div>
    </section>
  );
}
