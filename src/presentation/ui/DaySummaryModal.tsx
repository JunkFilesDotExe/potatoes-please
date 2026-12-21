import { useEffect, useRef, useState } from 'preact/hooks';
import type { LocalizedText } from '../../application/i18n/messages';
import type { EveningState } from '../../application/session/gameSession';
import type { BlueprintId } from '../../domain/economy/blueprints';
import type { CareerState } from '../../domain/economy/career';
import type { ShiftState } from '../../domain/engine/shiftEngine';
import type { InspectorMood } from '../../domain/rules/directives';
import { InspectorPortrait } from '../portraits/InspectorPortrait';
import { RequisitionDesk } from './RequisitionDesk';
import { TransferPetition } from './TransferPetition';
import { DISMISSAL_DEBT } from '../../domain/economy/dismissal';
import { transferOffered } from '../../domain/economy/transfer';

interface DaySummaryModalProps {
  readonly shift: ShiftState;
  readonly evening: EveningState | null;
  readonly career: CareerState;
  readonly text: LocalizedText;
  readonly onRequisition: (blueprint: BlueprintId) => void;
  readonly onTransfer: () => void;
  readonly onNextDay: () => void;
}

interface LedgerLine {
  readonly label: string;
  readonly value: string;
}

function summarizeMood(citationsIssued: number): InspectorMood {
  if (citationsIssued >= 3) {
    return 'furious';
  }
  return citationsIssued > 0 ? 'unimpressed' : 'approving';
}

/**
 * The evening after a Ministry day: the shift's books first, then the requisition desk if the
 * Ministry has blueprints to offer, then the next day.
 */
export function DaySummaryModal({
  shift,
  evening,
  career,
  text,
  onRequisition,
  onTransfer,
  onNextDay,
}: DaySummaryModalProps) {
  const [atDesk, setAtDesk] = useState(false);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const open = shift.phase === 'day_complete' && evening !== null;

  // The books open over the board the player was just working at; start keyboard users there.
  useEffect(() => {
    if (open) {
      titleRef.current?.focus({ preventScroll: true });
    }
  }, [open]);

  if (shift.phase !== 'day_complete' || evening === null) {
    return null;
  }

  const nextDay = shift.dayNumber + 1;
  const { ledger, offer } = evening;

  if (atDesk) {
    // Its own key, so the desk opens at the top rather than wherever the ledger was scrolled.
    return (
      <section class="day-complete-overlay" data-testid="day-summary" key="desk">
        <div class="summary-card is-desk">
          <RequisitionDesk
            text={text}
            nextDay={nextDay}
            offer={offer}
            career={career}
            requisitioned={evening.requisitioned}
            onRequisition={onRequisition}
            onNextDay={onNextDay}
          />
          {transferOffered(shift.dayNumber) ? (
            <TransferPetition
              text={text}
              career={career}
              dayNumber={shift.dayNumber}
              onSign={onTransfer}
            />
          ) : null}
        </div>
      </section>
    );
  }

  const credits = (amount: number, sign: '+' | '-'): string =>
    amount === 0 ? '0' : `${sign}${String(amount)}`;
  const lines: LedgerLine[] = [
    {
      label: text.quotaLabel,
      value: `${String(shift.quotaCompleted)}/${String(shift.directive.quotaTarget)}`,
    },
    { label: text.processedLabel, value: text.formatTubers(shift.tubersJudged) },
    { label: text.earningsLabel, value: credits(ledger.grossPay, '+') },
  ];
  if (ledger.spotlessBonus > 0) {
    lines.push({ label: text.evening.bonusLabel, value: credits(ledger.spotlessBonus, '+') });
  }
  lines.push({ label: text.finesLabel, value: credits(ledger.fines, '-') });
  if (ledger.shortfallFine > 0) {
    lines.push({ label: text.evening.shortfallLabel, value: credits(ledger.shortfallFine, '-') });
  }
  if (ledger.bunkUpkeep > 0) {
    lines.push({ label: text.evening.bunkLabel, value: credits(ledger.bunkUpkeep, '-') });
  }
  if (ledger.machineUpkeep > 0) {
    lines.push({ label: text.evening.machinesLabel, value: credits(ledger.machineUpkeep, '-') });
  }
  const inDebt = ledger.balanceAfter < 0;

  return (
    <section class="day-complete-overlay" data-testid="day-summary" key="ledger">
      <div class="summary-card">
        <div class="summary-header">
          <InspectorPortrait
            inspector={shift.directive.inspector}
            mood={summarizeMood(shift.citationsIssued)}
            size={56}
          />
          <div class="summary-heading-group">
            <h2 class="summary-title" ref={titleRef} tabIndex={-1}>
              <span class="memo-stamp">
                {text.dayLabel} {shift.dayNumber} · {text.dayCompleteHeading}
              </span>
            </h2>
            <p class="summary-verdict">
              {text.shiftVerdict(shift.directive.inspector, shift.citationsIssued)}
            </p>
          </div>
        </div>

        <dl class="ledger-grid">
          {lines.map((line) => (
            <div class="ledger-row" key={line.label}>
              <dt>{line.label}</dt>
              <dd>{line.value}</dd>
            </div>
          ))}
          <div class="ledger-row ledger-total">
            <dt>{text.netPayLabel}</dt>
            <dd>{text.formatCredits(ledger.net)}</dd>
          </div>
          {ledger.balanceBefore !== 0 ? (
            <div class="ledger-row">
              <dt>{text.evening.carriedLabel}</dt>
              <dd>{text.formatCredits(ledger.balanceBefore)}</dd>
            </div>
          ) : null}
          <div class={`ledger-row ledger-balance${inDebt ? ' is-negative' : ''}`}>
            <dt>{text.evening.balanceLabel}</dt>
            <dd data-testid="ledger-balance">{text.formatCredits(ledger.balanceAfter)}</dd>
          </div>
        </dl>
        {inDebt ? <p class="ledger-warning">{text.dismissal.warning(DISMISSAL_DEBT)}</p> : null}

        {transferOffered(shift.dayNumber) ? (
          <TransferPetition
            text={text}
            career={career}
            dayNumber={shift.dayNumber}
            onSign={onTransfer}
          />
        ) : null}

        <div class="summary-actions">
          <button
            type="button"
            class="action-btn action-pot summary-primary-btn"
            data-testid={offer.length > 0 ? 'to-desk-btn' : 'next-day-btn'}
            onClick={() => {
              if (offer.length > 0) {
                setAtDesk(true);
              } else {
                onNextDay();
              }
            }}
          >
            {offer.length > 0 ? text.evening.toDesk : text.startNextDay(nextDay)}
          </button>
        </div>
      </div>
    </section>
  );
}
