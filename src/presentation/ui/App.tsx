import { useEffect, useRef, useState } from 'preact/hooks';
import { createDayMusicCue, mapDomainEventsToAudioCues } from '../../application/audio/audioCues';
import type { Locale } from '../../application/i18n/messages';
import {
  createGameSession,
  type GameSnapshot,
  type SessionActionResult,
} from '../../application/session/gameSession';
import type { DomainEvent } from '../../domain/engine/shiftEngine';
import type { ToolId } from '../../domain/tools/peelTool';
import { createAudioEngine, type AudioEngine } from '../audio/audioEngine';
import { CuttingBoardCanvas, type DropZoneId } from '../canvas/CuttingBoardCanvas';
import { BoardControls } from './BoardControls';
import { CitationSlip } from './CitationSlip';
import { ClipboardTab } from './ClipboardTab';
import { CounterStrip } from './CounterStrip';
import { DaySummaryModal } from './DaySummaryModal';
import { DevToolbar } from './DevToolbar';
import { DirectiveMemoDrawer } from './DirectiveMemoDrawer';
import { DropZones } from './DropZones';
import { SettingsGear } from './SettingsGear';
import { useAcceptedStamp } from './useAcceptedStamp';

interface AppProps {
  readonly initialLocale: Locale;
  readonly devMode?: boolean;
}

export function App({ initialLocale, devMode = false }: AppProps) {
  const [session] = useState(() => createGameSession(initialLocale));
  const [snapshot, setSnapshot] = useState<GameSnapshot>(() => session.getSnapshot());
  const [tuberRevision, setTuberRevision] = useState(0);
  const [memoOpen, setMemoOpen] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const [citationDismissed, setCitationDismissed] = useState(false);
  const [hoveredZone, setHoveredZone] = useState<DropZoneId | null>(null);
  const [carrying, setCarrying] = useState(false);
  const [accepted, stampAccepted] = useAcceptedStamp();
  const audioRef = useRef<AudioEngine | null>(null);

  if (audioRef.current === null) {
    audioRef.current = createAudioEngine();
  }

  useEffect(() => {
    const engine = audioRef.current;
    const handleFirstGesture = (): void => {
      // Either listener may fire first; the other must not start the music a second time.
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
      engine?.unlock();
      engine?.dispatchCues([createDayMusicCue(session.getSnapshot().shift.directive.inspector)]);
    };
    window.addEventListener('pointerdown', handleFirstGesture, {
      once: true,
      passive: true,
    });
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

  const applyAction = (
    outcome: SessionActionResult,
    options: {
      readonly bumpRevision?: boolean;
      readonly resetOverlays?: boolean;
    } = {},
  ): void => {
    setSnapshot(outcome.snapshot);
    if (options.bumpRevision ?? true) {
      setTuberRevision((prev) => prev + 1);
    }
    if (options.resetOverlays) {
      setCitationDismissed(false);
      setMemoOpen(false);
      setDevOpen(false);
    }
    emitAudio(outcome.events);
  };

  const { text, shift, tuberSummary } = snapshot;
  const peelerUnlocked = shift.directive.unlockedTools.includes('bourgeois_peeler');
  const deskBusy = shift.phase !== 'active' || memoOpen || devOpen;
  const untouched = tuberSummary.skinRemainingRatio >= 0.999 && tuberSummary.fleshWasteRatio === 0;
  const firstPotato =
    shift.dayNumber === 1 && shift.quotaCompleted === 0 && shift.lastJudgment === null;
  const hintText = !firstPotato || carrying ? null : untouched ? text.boardHint : text.carryHint;

  const toggleTool = (): void => {
    const nextTool: ToolId =
      shift.activeTool === 'paring_knife' ? 'bourgeois_peeler' : 'paring_knife';
    const outcome = session.selectTool(nextTool);
    setSnapshot(outcome.snapshot);
  };

  const sendTuber = (zone: DropZoneId): void => {
    if (deskBusy) {
      return;
    }
    const outcome = session.judgeTuber(zone);
    applyAction(outcome);
    setCitationDismissed(false);
    const judgment = outcome.snapshot.shift.lastJudgment;
    stampAccepted(judgment?.passed === true ? text.passBanner(judgment.payDelta) : null);
  };

  return (
    <main class={`desk-shell desk-${shift.directive.inspector}`}>
      <h1 class="sr-only">{text.appTitle}</h1>
      <CounterStrip text={text} inspector={shift.directive.inspector} mood={shift.inspectorMood}>
        <SettingsGear
          text={text}
          muted={snapshot.muted}
          volume={snapshot.volume}
          devMode={devMode}
          onToggleMute={() => {
            audioRef.current?.unlock();
            setSnapshot(session.toggleMute());
          }}
          onChangeVolume={(nextVolume) => {
            audioRef.current?.unlock();
            setSnapshot(session.setVolume(nextVolume));
          }}
          onToggleLocale={() => {
            setSnapshot(session.toggleLocale());
          }}
          onOpenDev={() => {
            setMemoOpen(false);
            setDevOpen(true);
          }}
        />
      </CounterStrip>

      <div class="board-wrapper">
        <CuttingBoardCanvas
          tuber={shift.currentTuber}
          tuberRevision={tuberRevision}
          tuberVisible={shift.phase === 'active'}
          surface={shift.directive.inspector === 'ministry' ? 'steel' : 'wood'}
          activeTool={shift.activeTool}
          hintText={hintText}
          disabled={deskBusy}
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
          onCarryHover={setHoveredZone}
          onCarryDrop={sendTuber}
          onCarryChange={setCarrying}
        />

        <ClipboardTab
          text={text}
          dayNumber={shift.dayNumber}
          quotaCompleted={shift.quotaCompleted}
          quotaTarget={shift.directive.quotaTarget}
          open={memoOpen}
          onToggle={() => {
            if (carrying) {
              return;
            }
            setDevOpen(false);
            setMemoOpen((prev) => !prev);
          }}
        />

        <BoardControls
          text={text}
          disabled={deskBusy}
          inHand={carrying}
          side={shift.currentTuber.activeSide}
          activeTool={shift.activeTool}
          peelerUnlocked={peelerUnlocked}
          onFlip={() => {
            const outcome = session.flipTuber();
            setSnapshot(outcome.snapshot);
            emitAudio(outcome.events);
          }}
          onToggleTool={toggleTool}
        />

        {devMode ? (
          <div class="dev-telemetry" aria-hidden="true">
            <span data-testid="skin-readout">
              {text.skinLabel} {Math.round(tuberSummary.skinRemainingRatio * 100)}%
            </span>
            <span data-testid="waste-readout">
              {text.wasteLabel} {Math.round(tuberSummary.fleshWasteRatio * 100)}%
            </span>
            <span data-testid="spots-readout">
              {text.spotsLabel} {tuberSummary.exposedDefectSpots}
            </span>
          </div>
        ) : null}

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

        {devMode ? (
          <DevToolbar
            open={devOpen}
            activeDay={shift.dayNumber}
            activeVariety={shift.currentTuber.variety}
            onClose={() => {
              setDevOpen(false);
            }}
            onJumpDay={(day) => {
              applyAction(session.jumpToDay(day), { resetOverlays: true });
            }}
            onSpawnVariety={(variety) => {
              applyAction(session.spawnVariety(variety));
              setCitationDismissed(false);
            }}
            onStripSkin={() => {
              applyAction(session.stripSkin());
            }}
            onCleanSpots={() => {
              applyAction(session.cleanSpots());
            }}
            onFinishDay={() => {
              applyAction(session.finishDay(), {
                bumpRevision: false,
                resetOverlays: true,
              });
            }}
          />
        ) : null}

        <DaySummaryModal
          shift={shift}
          text={text}
          onNextDay={() => {
            applyAction(session.startNextDay(), { resetOverlays: true });
          }}
          onRestart={() => {
            applyAction(session.restartShiftOne(), { resetOverlays: true });
          }}
        />
      </div>

      <DropZones
        text={text}
        disabled={deskBusy}
        hovered={hoveredZone}
        acceptedLabel={accepted.label}
        acceptedKey={accepted.key}
        onSend={(zone) => {
          if (!carrying) {
            sendTuber(zone);
          }
        }}
      />
      <p class="sr-only" role="status">
        {accepted.label}
      </p>
    </main>
  );
}
