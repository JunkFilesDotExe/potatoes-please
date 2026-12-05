import { useEffect, useState } from 'preact/hooks';
import type { Locale } from '../../application/i18n/messages';
import { createGameSession, type GameSnapshot } from '../../application/session/gameSession';
import type { ToolId } from '../../domain/tools/peelTool';
import { CuttingBoardCanvas } from '../canvas/CuttingBoardCanvas';

interface AppProps {
  readonly initialLocale: Locale;
}

export function App({ initialLocale }: AppProps) {
  const [session] = useState(() => createGameSession(initialLocale));
  const [snapshot, setSnapshot] = useState<GameSnapshot>(() => session.getSnapshot());
  const [tuberRevision, setTuberRevision] = useState(0);

  useEffect(() => {
    document.documentElement.lang = snapshot.locale;
    document.title = snapshot.text.appTitle;
  }, [snapshot.locale, snapshot.text.appTitle]);

  const { text, shift, tuberSummary } = snapshot;
  const skinPct = Math.round(tuberSummary.skinRemainingRatio * 100);
  const wastePct = Math.round(tuberSummary.fleshWasteRatio * 100);
  const peelerUnlocked = shift.directive.unlockedTools.includes('bourgeois_peeler');

  const toggleTool = (): void => {
    const nextTool: ToolId =
      shift.activeTool === 'paring_knife' ? 'bourgeois_peeler' : 'paring_knife';
    const outcome = session.selectTool(nextTool);
    setSnapshot(outcome.snapshot);
  };

  const lastCitation = shift.lastJudgment?.citations[0];
  let statusBanner: string | null = null;
  let statusTone: 'pass' | 'fail' = 'pass';
  if (shift.lastJudgment !== null) {
    if (shift.lastJudgment.passed) {
      statusBanner = text.passBanner(shift.lastJudgment.payDelta);
      statusTone = 'pass';
    } else if (lastCitation !== undefined) {
      statusBanner = text.citationLabels[lastCitation.code];
      statusTone = 'fail';
    }
  }

  return (
    <main class="desk-shell">
      <header class="desk-header">
        <div class="brand-block">
          <h1 class="brand-title" data-testid="app-title">
            {text.appTitle}
          </h1>
          <p class="brand-subtitle">{text.terminalSubtitle}</p>
        </div>

        <div class="header-controls">
          <span class="day-pill" data-testid="quota-pill">
            {text.dayLabel} {shift.dayNumber} · {shift.quotaCompleted}/{shift.directive.quotaTarget}
          </span>
          <button
            type="button"
            class="lang-toggle"
            data-testid="lang-toggle"
            aria-label={text.switchLanguageAria}
            onClick={() => {
              setSnapshot(session.toggleLocale());
            }}
          >
            {text.toggleButtonText}
          </button>
        </div>
      </header>

      <section class="directive-memo" aria-label={text.memoHeading}>
        <div class="memo-top">
          <span class="memo-stamp">
            {text.memoHeading} · {text.inspectorNames[shift.directive.inspector]}
          </span>
          <span class="memo-quota">
            {text.varietyNames[shift.currentTuber.variety]}
          </span>
        </div>
        <p class="memo-rule">{text.directiveDescriptions[shift.directive.code]}</p>
        <div class="memo-telemetry">
          <span data-testid="skin-readout">
            {text.skinLabel}: {skinPct}%
          </span>
          <span data-testid="waste-readout">
            {text.wasteLabel}: {wastePct}%
          </span>
          {statusBanner !== null ? (
            <span
              class={`status-chip status-${statusTone}`}
              data-testid="judgment-status"
            >
              {statusBanner}
            </span>
          ) : null}
        </div>
      </section>

      <div class="board-wrapper">
        <CuttingBoardCanvas
          tuber={shift.currentTuber}
          tuberRevision={tuberRevision}
          activeTool={shift.activeTool}
          sideLabel={text.sideNames[shift.currentTuber.activeSide]}
          hintText={text.boardHint}
          disabled={shift.phase !== 'active'}
          onStrokeSegment={(sample) => {
            const outcome = session.applyStroke(
              sample.fromX,
              sample.fromY,
              sample.toX,
              sample.toY,
              sample.speedNormalized,
            );
            setSnapshot(outcome.snapshot);
            setTuberRevision((prev) => prev + 1);
            const ev = outcome.events[0];
            return ev?.type === 'StrokeApplied' ? ev.result : null;
          }}
        />

        {shift.phase === 'day_complete' ? (
          <div class="day-complete-overlay" data-testid="day-complete-card">
            <h2 class="day-complete-title">{text.dayCompleteHeading}</h2>
            <p class="day-complete-stats">
              {text.quotaLabel}: {shift.quotaCompleted}/{shift.directive.quotaTarget} ·{' '}
              {text.citationsLabel}: {shift.citationsIssued} · {text.netPayLabel}:{' '}
              {shift.earningsTotal - shift.penaltiesTotal}
            </p>
            <button
              type="button"
              class="action-btn action-pot"
              data-testid="next-day-btn"
              onClick={() => {
                const outcome = session.startNextDay();
                setSnapshot(outcome.snapshot);
                setTuberRevision((prev) => prev + 1);
              }}
            >
              {text.startNextDay(shift.dayNumber + 1)}
            </button>
          </div>
        ) : null}
      </div>

      <footer class="desk-actions">
        <button
          type="button"
          class="action-btn action-neutral"
          data-testid="flip-btn"
          disabled={shift.phase !== 'active'}
          onClick={() => {
            const outcome = session.flipTuber();
            setSnapshot(outcome.snapshot);
          }}
        >
          {text.flipButton}
        </button>

        <button
          type="button"
          class={`action-btn action-tool${shift.activeTool === 'bourgeois_peeler' ? ' is-peeler' : ''}`}
          data-testid="tool-btn"
          disabled={!peelerUnlocked || shift.phase !== 'active'}
          onClick={toggleTool}
        >
          {peelerUnlocked
            ? text.toolNames[shift.activeTool]
            : `${text.toolNames.paring_knife} (${text.lockedDayTwo})`}
        </button>

        <button
          type="button"
          class="action-btn action-chute"
          data-testid="chute-btn"
          disabled={shift.phase !== 'active'}
          onClick={() => {
            const outcome = session.judgeTuber('chute');
            setSnapshot(outcome.snapshot);
            setTuberRevision((prev) => prev + 1);
          }}
        >
          {text.chuteButton}
        </button>

        <button
          type="button"
          class="action-btn action-pot"
          data-testid="pot-btn"
          disabled={shift.phase !== 'active'}
          onClick={() => {
            const outcome = session.judgeTuber('pot');
            setSnapshot(outcome.snapshot);
            setTuberRevision((prev) => prev + 1);
          }}
        >
          {text.potButton}
        </button>
      </footer>
    </main>
  );
}
