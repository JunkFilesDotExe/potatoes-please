import type {
  GameSession,
  GameSnapshot,
  SessionActionResult,
} from '../../application/session/gameSession';
import { prefersReducedMotion } from '../canvas/boardPickup';
import { ConscriptionScene, type ConscriptionStage } from './ConscriptionScene';
import { CareerEnding } from './CareerEnding';
import { DaySummaryModal } from './DaySummaryModal';
import { hasFocusInEveningOverlay, type DeskActionOptions } from './deskAction';
import type { DeskAudio } from './useDeskAudio';

interface EveningOverlayProps {
  readonly session: GameSession;
  readonly snapshot: GameSnapshot;
  readonly audio: DeskAudio;
  /** The day just finished ends Babushka's kitchen: play the knock instead of the books. */
  readonly conscription: boolean;
  readonly onShake: () => void;
  readonly onStageChange: (stage: ConscriptionStage | null) => void;
  readonly onAction: (outcome: SessionActionResult, options?: DeskActionOptions) => void;
}

/**
 * What covers the desk once a day is done: the conscription scene, or the evening books; and,
 * once the career has ended by transfer or dismissal, the ending, whatever the day.
 */
export function EveningOverlay({
  session,
  snapshot,
  audio,
  conscription,
  onShake,
  onStageChange,
  onAction,
}: EveningOverlayProps) {
  const { text, shift } = snapshot;
  if (snapshot.career.ending !== undefined) {
    return (
      <CareerEnding
        text={text}
        ending={snapshot.career.ending}
        lastNet={snapshot.evening?.ledger.net ?? null}
        career={snapshot.career}
        lastDay={shift.dayNumber}
        onNewCareer={() => {
          onAction(session.restartShiftOne(), { resetOverlays: true, refocusDesk: true });
        }}
      />
    );
  }
  if (conscription) {
    return (
      <ConscriptionScene
        text={text}
        onCues={audio.play}
        onSlam={() => {
          if (!prefersReducedMotion()) {
            onShake();
          }
        }}
        onStageChange={onStageChange}
        onReport={(hadFocus) => {
          onAction(session.startNextDay(), { resetOverlays: true, refocusDesk: hadFocus });
        }}
      />
    );
  }
  return (
    <DaySummaryModal
      key={shift.dayNumber}
      shift={shift}
      evening={snapshot.evening}
      career={snapshot.career}
      text={text}
      onRequisition={(blueprint) => {
        const outcome = session.requisition(blueprint);
        if (outcome.snapshot.career !== snapshot.career) {
          audio.play([{ kind: 'sfx', sfx: 'citation_stamp', gain: 0.9 }]);
        }
        onAction(outcome, { bumpRevision: false });
      }}
      onTransfer={() => {
        const outcome = session.petitionTransfer();
        if (outcome.snapshot.career.ending === 'transfer') {
          audio.play([{ kind: 'sfx', sfx: 'citation_stamp', gain: 0.9 }]);
        }
        onAction(outcome, { resetOverlays: true });
      }}
      onNextDay={() => {
        const refocusDesk = hasFocusInEveningOverlay();
        onAction(session.startNextDay(), { resetOverlays: true, refocusDesk });
      }}
    />
  );
}
