import { useEffect, useRef, useState } from 'preact/hooks';
import type { Locale } from '../../application/i18n/messages';
import {
  createGameSession,
  type GameSnapshot,
  type SessionActionResult,
} from '../../application/session/gameSession';
import type { SaveStore } from '../../application/session/savedGame';
import { isConscriptionAfter } from '../../domain/rules/directives';
import type { ToolId } from '../../domain/tools/peelTool';
import { CuttingBoardCanvas, type DropZoneId } from '../canvas/CuttingBoardCanvas';
import { BoardControls } from './BoardControls';
import { CitationSlip } from './CitationSlip';
import { ClipboardTab } from './ClipboardTab';
import type { ConscriptionStage } from './ConscriptionScene';
import { CounterStrip } from './CounterStrip';
import { DevTelemetry } from './DevTelemetry';
import type { DeskActionOptions } from './deskAction';
import { DevToolbar } from './DevToolbar';
import { useRoomTheme } from './useRoomTheme';
import { DirectiveMemoDrawer } from './DirectiveMemoDrawer';
import { DropZones } from './DropZones';
import { EveningOverlay } from './EveningOverlay';
import { JamCrank, jammedStation } from './JamCrank';
import { LineStrip } from './LineStrip';
import { SettingsGear } from './SettingsGear';
import { useAcceptedStamp } from './useAcceptedStamp';
import { useDeskAudio } from './useDeskAudio';
import { useLineClock } from './useLineClock';

interface AppProps {
  readonly initialLocale: Locale;
  readonly devMode?: boolean;
  /** Where settings and the career are kept between visits; nothing is kept without one. */
  readonly store?: SaveStore;
  /** Holds the game still: the clock, the desk and the sound (another tab has the career). */
  readonly suspended?: boolean;
}

export function App({ initialLocale, devMode = false, store, suspended = false }: AppProps) {
  const [session] = useState(() => createGameSession(initialLocale, undefined, store));
  const [snapshot, setSnapshot] = useState<GameSnapshot>(() => session.getSnapshot());
  const [tuberRevision, setTuberRevision] = useState(0);
  const [memoOpen, setMemoOpen] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const [citationDismissed, setCitationDismissed] = useState(false);
  const [hoveredZone, setHoveredZone] = useState<DropZoneId | null>(null);
  const [carrying, setCarrying] = useState(false);
  const [conscriptionStage, setConscriptionStage] = useState<ConscriptionStage | null>(null);
  const [shaking, setShaking] = useState(false);
  const [jamNode, setJamNode] = useState<number | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const [accepted, stampAccepted] = useAcceptedStamp();
  const audio = useDeskAudio(session, snapshot.muted || suspended, snapshot.volume);

  useRoomTheme(snapshot.shift.directive.inspector);

  useEffect(() => {
    document.documentElement.lang = snapshot.locale;
    document.title = snapshot.text.appTitle;
  }, [snapshot.locale, snapshot.text.appTitle]);

  const applyAction = (outcome: SessionActionResult, options: DeskActionOptions = {}): void => {
    setSnapshot(outcome.snapshot);
    if (options.bumpRevision ?? true) {
      setTuberRevision((prev) => prev + 1);
    }
    if (options.resetOverlays || options.clearCitation) {
      setCitationDismissed(false);
    }
    if (options.resetOverlays) {
      setMemoOpen(false);
      setDevOpen(false);
      setJamNode(null);
    }
    if (options.refocusDesk) {
      headingRef.current?.focus({ preventScroll: true });
    }
    audio.emit(outcome.events);
  };

  const { text, shift, tuberSummary } = snapshot;
  const peelerUnlocked = shift.availableTools.includes('bourgeois_peeler');
  const jamKind = jammedStation(shift, jamNode);
  const ended = snapshot.career.ending !== undefined;
  const paused = ended || suspended;
  const deskBusy =
    paused || shift.phase !== 'active' || shift.deskEmpty || memoOpen || devOpen || !!jamKind;
  const conscription = shift.phase === 'day_complete' && isConscriptionAfter(shift.dayNumber);
  const counterQuip =
    !conscription || conscriptionStage === null || conscriptionStage === 'pause'
      ? null
      : conscriptionStage === 'knock' || conscriptionStage === 'doorway'
        ? text.conscription.knockQuip
        : text.conscription.farewellQuip;
  const untouched = tuberSummary.skinRemainingRatio >= 0.999 && tuberSummary.fleshWasteRatio === 0;
  const firstPotato =
    shift.dayNumber === 1 && shift.quotaCompleted === 0 && shift.lastJudgment === null;
  const handHint = !firstPotato || carrying ? null : untouched ? text.boardHint : text.carryHint;

  useLineClock(
    !paused &&
      shift.phase === 'active' &&
      shift.directive.shiftSeconds !== null &&
      !memoOpen &&
      !devOpen,
    (seconds) => {
      const outcome = session.tick(seconds);
      const bumpRevision = outcome.events.some((event) => event.type === 'TuberArrived');
      applyAction(outcome, { bumpRevision });
    },
    session.prepareAhead,
  );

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
    applyAction(outcome, { clearCitation: true });
    const judgment = outcome.snapshot.shift.lastJudgment;
    stampAccepted(judgment?.passed === true ? text.passBanner(judgment.payDelta) : null);
  };

  return (
    <main
      class={`desk-shell desk-${shift.directive.inspector}${shaking ? ' is-shaking' : ''}`}
      onAnimationEnd={(event) => {
        if (event.animationName === 'desk-shake') {
          setShaking(false);
        }
      }}
    >
      <h1 class="sr-only" ref={headingRef} tabIndex={-1}>
        {text.appTitle}
      </h1>
      <CounterStrip
        text={text}
        inspector={shift.directive.inspector}
        mood={shift.inspectorMood}
        quip={counterQuip}
      >
        <SettingsGear
          session={session}
          snapshot={snapshot}
          devMode={devMode}
          onSettings={setSnapshot}
          onUnlockAudio={audio.unlock}
          onOpenDev={() => {
            setMemoOpen(false);
            setDevOpen(true);
          }}
          onStartOver={() => {
            applyAction(session.restartShiftOne(), { resetOverlays: true, refocusDesk: true });
          }}
        />
      </CounterStrip>

      <LineStrip
        text={text}
        shift={shift}
        disabled={
          paused || memoOpen || devOpen || carrying || shift.phase !== 'active' || jamKind !== null
        }
        onOpenJam={setJamNode}
      />

      <div class="board-wrapper">
        <CuttingBoardCanvas
          tuber={shift.currentTuber}
          tuberRevision={tuberRevision}
          tuberVisible={shift.phase === 'active' && !shift.deskEmpty}
          surface={shift.directive.inspector === 'ministry' ? 'steel' : 'wood'}
          lampLit={shift.loadout.inspectionLamp}
          activeTool={shift.activeTool}
          hintText={handHint}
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
            audio.emit(outcome.events);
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
            if (carrying || conscription || ended) {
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
            audio.emit(outcome.events);
          }}
          onToggleTool={toggleTool}
        />

        {devMode ? <DevTelemetry text={text} summary={tuberSummary} /> : null}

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
          peelerUnlocked={peelerUnlocked}
          kit={shift.directive.inspector === 'ministry' ? snapshot.career.blueprints : []}
          text={text}
          onClose={() => {
            setMemoOpen(false);
          }}
        />

        {devMode ? (
          <DevToolbar
            open={devOpen}
            session={session}
            boardActive={shift.phase === 'active'}
            activeDay={shift.dayNumber}
            activeVariety={shift.currentTuber.variety}
            onClose={() => {
              setDevOpen(false);
            }}
            onAction={applyAction}
          />
        ) : null}

        {jamNode !== null && jamKind !== null ? (
          <JamCrank
            text={text}
            kind={jamKind}
            onCues={audio.play}
            onCleared={() => {
              applyAction(session.clearJam(jamNode), { bumpRevision: false });
              setJamNode(null);
            }}
            onClose={() => {
              setJamNode(null);
            }}
            onFocusLost={() => {
              headingRef.current?.focus({ preventScroll: true });
            }}
          />
        ) : null}

        {ended || shift.phase === 'day_complete' ? (
          <EveningOverlay
            session={session}
            snapshot={snapshot}
            audio={audio}
            conscription={conscription}
            onShake={() => {
              setShaking(true);
            }}
            onStageChange={setConscriptionStage}
            onAction={applyAction}
          />
        ) : null}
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
