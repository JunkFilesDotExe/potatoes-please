import { useEffect, useRef } from 'preact/hooks';
import type { LocalizedText } from '../../application/i18n/messages';
import type { CareerEnding as Ending, CareerState } from '../../domain/economy/career';
import { InspectorPortrait } from '../portraits/InspectorPortrait';

interface CareerEndingProps {
  readonly text: LocalizedText;
  readonly ending: Ending;
  readonly career: CareerState;
  /** The last day worked; day 1 was Babushka's kitchen, not the line. */
  readonly lastDay: number;
  /** The last day's net, when its books are still at hand. */
  readonly lastNet: number | null;
  readonly onNewCareer: () => void;
}

/** The end of a career, by transfer or by dismissal: the desk is cleared for good. */
export function CareerEnding({
  text,
  ending,
  career,
  lastDay,
  lastNet,
  onNewCareer,
}: CareerEndingProps) {
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, []);
  const daysOnLine = Math.max(0, lastDay - 1);
  const transferred = ending === 'transfer';
  return (
    <section class="day-complete-overlay" data-testid="career-ending">
      <div class="summary-card career-ending">
        <div class="summary-header">
          <InspectorPortrait
            inspector="ministry"
            mood={transferred ? 'approving' : 'furious'}
            size={56}
          />
          <h2 class="summary-title" ref={titleRef} tabIndex={-1}>
            <span class="memo-stamp">
              {transferred ? text.transfer.endingHeading : text.dismissal.heading}
            </span>
          </h2>
        </div>
        <p class="transfer-lead">{transferred ? text.transfer.endingBody : text.dismissal.body}</p>
        {!transferred && lastNet !== null ? (
          <p class="transfer-lead">{text.dismissal.lastBooks(lastNet)}</p>
        ) : null}
        <p class="transfer-lead">
          {transferred
            ? text.transfer.endingStats(daysOnLine, career.balance)
            : text.dismissal.stats(daysOnLine, -career.balance)}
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
