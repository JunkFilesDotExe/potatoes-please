import { useEffect, useRef, useState } from 'preact/hooks';
import { mapDomainEventsToAudioCues } from '../../application/audio/audioCues';
import type { Locale } from '../../application/i18n/messages';
import { createGameSession, type GameSnapshot } from '../../application/session/gameSession';
import type { DomainEvent } from '../../domain/engine/shiftEngine';
import type { ToolId } from '../../domain/tools/peelTool';
import { createAudioEngine, type AudioEngine } from '../audio/audioEngine';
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
  const audioRef = useRef<AudioEngine | null>(null);

  if (audioRef.current === null) {
    audioRef.current = createAudioEngine();
  }

  useEffect(() => {
    const engine = audioRef.current;
    const handleFirstGesture = (): void => {
      engine?.unlock();
    };
    window.addEventListener('pointerdown', handleFirstGesture, { once: true, passive: true });
    window.addEventListener('keydown', handleFirstGesture, { once: true });
    return () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
      engine?.dispose();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    audioRef.current?.setMuted(snapshot.muted);
    audioRef.current?.setVolume(snapshot.volume);
  }, [snapshot.muted, snapshot.volume]);

  useEffect(() => {
    document.documentElement.lang = snapshot.locale;
    document.title = snapshot.text.appTitle;
  }, [snapshot.locale, snapshot.text.appTitle]);

  const emitAudio = (events: readonly DomainEvent[]): void => {
    audioRef.current?.unlock();
    audioRef.current?.dispatchCues(mapDomainEventsToAudioCues(events));
  };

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
        <div class="header-top-row">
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
        </div>

        <div class="audio-controls-row">
          <button
            type="button"
            class={`mute-toggle${snapshot.muted ? ' is-muted' : ''}`}
            data-testid="mute-toggle"
            aria-pressed={snapshot.muted}
            aria-label={snapshot.muted ? text.muteAriaOff : text.muteAriaOn}
            onClick={() => {
              audioRef.current?.unlock();
              setSnapshot(session.toggleMute());
            }}
          >
            {snapshot.muted ? text.soundOffLabel : text.soundOnLabel}
          </button>

          <input
            type="range"
            min="0"
            max="100"
            value={Math.round(snapshot.volume * 100)}
            class="volume-slider"
            data-testid="volume-slider"
            aria-label={text.volumeLabel}
            onInput={(event) => {
              audioRef.current?.unlock();
              const nextPct = Number(event.currentTarget.value);
              setSnapshot(session.setVolume(nextPct / 100));
            }}
          />

          <span class="volume-pct" data-testid="volume-pct">
            {Math.round(snapshot.volume * 100)}%
          </span>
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
            <span data-testid="spots-readout">
              {text.spotsLabel}: {tuberSummary.exposedDefectSpots}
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
              sample.dragId,
            );
            setSnapshot(outcome.snapshot);
            setTuberRevision((prev) => prev + 1);
            emitAudio(outcome.events);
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
            emitAudio(outcome.events);
          }}
          onRestart={() => {
            const outcome = session.restartShiftOne();
            setSnapshot(outcome.snapshot);
            setTuberRevision((prev) => prev + 1);
            setCitationDismissed(false);
            setMemoOpen(false);
            emitAudio(outcome.events);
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
            emitAudio(outcome.events);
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
            emitAudio(outcome.events);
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
            emitAudio(outcome.events);
          }}
        >
          {text.potButton}
        </button>
      </footer>
    </main>
  );
}
