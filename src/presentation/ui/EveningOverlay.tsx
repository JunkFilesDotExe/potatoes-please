import type {
  GameSession,
  GameSnapshot,
  SessionActionResult,
} from '../../application/session/gameSession';
import { prefersReducedMotion } from '../canvas/boardPickup';
import { ConscriptionScene, type ConscriptionStage } from './ConscriptionScene';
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

/** What covers the desk once a day is done: the conscription scene, or the evening books. */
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
      onNextDay={() => {
        const refocusDesk = hasFocusInEveningOverlay();
        onAction(session.startNextDay(), { resetOverlays: true, refocusDesk });
      }}
      onRestart={() => {
        const refocusDesk = hasFocusInEveningOverlay();
        onAction(session.restartShiftOne(), { resetOverlays: true, refocusDesk });
      }}
    />
  );
}
