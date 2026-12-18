import type { LocalizedText } from '../../application/i18n/messages';
import type { ShiftState } from '../../domain/engine/shiftEngine';
import type { InspectorMood } from '../../domain/rules/directives';
import { InspectorPortrait } from '../portraits/InspectorPortrait';

interface DaySummaryModalProps {
  readonly shift: ShiftState;
  readonly text: LocalizedText;
  readonly onNextDay: () => void;
  readonly onRestart: () => void;
  /** Kept off screen while another scene ends the day. */
  readonly hidden?: boolean;
}

/**
 * End-of-day tally ledger with pay/fines breakdown and Day 1 -> 2 -> 3 progression controls.
 */
export function DaySummaryModal({
  shift,
  text,
  onNextDay,
  onRestart,
  hidden = false,
}: DaySummaryModalProps) {
  if (shift.phase !== 'day_complete' || hidden) {
    return null;
  }

  const netPay = shift.earningsTotal - shift.penaltiesTotal;
  let summaryMood: InspectorMood = 'approving';
  if (shift.citationsIssued >= 3) {
    summaryMood = 'furious';
  } else if (shift.citationsIssued > 0) {
    summaryMood = 'unimpressed';
  }

  return (
    <section class="day-complete-overlay" data-testid="day-summary">
      <div class="summary-card">
        <div class="summary-header">
          <InspectorPortrait inspector={shift.directive.inspector} mood={summaryMood} size={56} />
          <div class="summary-heading-group">
            <span class="memo-stamp">
              {text.dayLabel} {shift.dayNumber} · {text.dayCompleteHeading}
            </span>
            <p class="summary-verdict">
              {text.shiftVerdict(shift.directive.inspector, shift.citationsIssued)}
            </p>
          </div>
        </div>

        <dl class="ledger-grid">
          <div class="ledger-row">
            <dt>{text.quotaLabel}</dt>
            <dd>
              {shift.quotaCompleted}/{shift.directive.quotaTarget}
            </dd>
          </div>
          <div class="ledger-row">
            <dt>{text.processedLabel}</dt>
            <dd>{text.formatTubers(shift.tubersJudged)}</dd>
          </div>
          <div class="ledger-row">
            <dt>{text.earningsLabel}</dt>
            <dd>+{shift.earningsTotal}</dd>
          </div>
          <div class="ledger-row">
            <dt>{text.finesLabel}</dt>
            <dd>-{shift.penaltiesTotal}</dd>
          </div>
          <div class="ledger-row ledger-total">
            <dt>{text.netPayLabel}</dt>
            <dd>{text.formatCredits(netPay)}</dd>
          </div>
        </dl>

        <div class="summary-actions">
          <button
            type="button"
            class="action-btn action-pot summary-primary-btn"
            data-testid="next-day-btn"
            onClick={onNextDay}
          >
            {text.startNextDay(shift.dayNumber + 1)}
          </button>

          {shift.dayNumber > 1 ? (
            <button
              type="button"
              class="action-btn action-neutral summary-secondary-btn"
              data-testid="restart-btn"
              onClick={onRestart}
            >
              {text.restartDayOne}
            </button>
          ) : null}
        </div>
      </div>
    </section>
  );
}
