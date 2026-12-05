import { useEffect, useState } from 'preact/hooks';
import type { Locale } from '../../application/i18n/messages';
import { createGameSession, type GameSnapshot } from '../../application/session/gameSession';
import type { ToolId } from '../../domain/tools/peelTool';
import { CuttingBoardCanvas } from '../canvas/CuttingBoardCanvas';
import { InspectorPortrait } from '../portraits/InspectorPortrait';
import { CitationSlip } from './CitationSlip';
import { DaySummaryModal } from './DaySummaryModal';
import { DirectiveMemoDrawer } from './DirectiveMemoDrawer';

interface AppProps {
  readonly initialLocale: Locale;
}

export function App({ initialLocale }: AppProps) {
  const [session] = useState(() => createGameSession(initialLocale));
  const [snapshot, setSnapshot] = useState<GameSnapshot>(() => session.getSnapshot());
  const [tuberRevision, setTuberRevision] = useState(0);
  const [memoOpen, setMemoOpen] = useState(false);
  const [citationDismissed, setCitationDismissed] = useState(false);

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

  const passBadge =
    shift.lastJudgment !== null && shift.lastJudgment.passed
      ? text.passBanner(shift.lastJudgment.payDelta)
      : null;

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

      <section class="inspector-strip" aria-label={text.memoHeading}>
        <InspectorPortrait
          inspector={shift.directive.inspector}
          mood={shift.inspectorMood}
          size={52}
        />

        <div class="inspector-strip-body">
          <div class="strip-top-row">
            <span class="strip-inspector-name">
              {text.inspectorNames[shift.directive.inspector]}
            </span>
            <span class="strip-variety">{text.varietyNames[shift.currentTuber.variety]}</span>
          </div>

          <p class="strip-quip">
            {text.inspectorQuips[shift.directive.inspector][shift.inspectorMood]}
          </p>

          <div class="memo-telemetry">
            <span data-testid="skin-readout">
              {text.skinLabel}: {skinPct}%
            </span>
            <span data-testid="waste-readout">
              {text.wasteLabel}: {wastePct}%
            </span>
            {passBadge !== null ? (
              <span class="status-chip status-pass" data-testid="judgment-status">
                {passBadge}
              </span>
            ) : null}
          </div>
        </div>

        <button
          type="button"
          class={`memo-toggle-btn${memoOpen ? ' is-open' : ''}`}
          data-testid="memo-toggle"
          aria-expanded={memoOpen}
          onClick={() => {
            setMemoOpen((prev) => !prev);
          }}
        >
          {text.memoButton}
        </button>
      </section>

      <div class="board-wrapper">
        <CuttingBoardCanvas
          tuber={shift.currentTuber}
          tuberRevision={tuberRevision}
          activeTool={shift.activeTool}
          sideLabel={text.sideNames[shift.currentTuber.activeSide]}
          hintText={text.boardHint}
          disabled={shift.phase !== 'active' || memoOpen}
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

        <CitationSlip
          judgment={shift.lastJudgment}
          inspector={shift.directive.inspector}
          dismissed={citationDismissed}
          text={text}
          onDismiss={() => {
            setCitationDismissed(true);
          }}
        />

        <DirectiveMemoDrawer
          open={memoOpen}
          directive={shift.directive}
          text={text}
          onClose={() => {
            setMemoOpen(false);
          }}
        />

        <DaySummaryModal
          shift={shift}
          text={text}
          onNextDay={() => {
            const outcome = session.startNextDay();
            setSnapshot(outcome.snapshot);
            setTuberRevision((prev) => prev + 1);
            setCitationDismissed(false);
            setMemoOpen(false);
          }}
          onRestart={() => {
            const outcome = session.restartShiftOne();
            setSnapshot(outcome.snapshot);
            setTuberRevision((prev) => prev + 1);
            setCitationDismissed(false);
            setMemoOpen(false);
          }}
        />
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
            setCitationDismissed(false);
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
            setCitationDismissed(false);
          }}
        >
          {text.potButton}
        </button>
      </footer>
    </main>
  );
}
