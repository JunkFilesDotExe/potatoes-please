import { useEffect, useRef, useState } from 'preact/hooks';
import { createConscriptionCues, type AudioCueCommand } from '../../application/audio/audioCues';
import type { LocalizedText } from '../../application/i18n/messages';

/**
 * The beats of the scene, in order: a breath after the last potato lands, the knock (music cut
 * dead), the officer at the door, the notice slammed on the board, and the player's stamp on it.
 */
export type ConscriptionStage = 'pause' | 'knock' | 'doorway' | 'notice' | 'stamped';

/** Breath between the third potato landing in the pot and the first knock. */
const KNOCK_AT_MS = 650;
/** The three knocks take about 1.15 s; the door opens once they've stopped. */
const DOORWAY_AT_MS = KNOCK_AT_MS + 1250;
/** How long the officer stands in the doorway before the notice hits the board. */
const DOORWAY_HOLD_MS = 2700;
/** The notice ignores presses this long after landing, so a tap meant for the door can't stamp it. */
const NOTICE_ARM_MS = 700;
/**
 * The Ministry day starts when the stamped notice's exit animation ends; this only covers a browser
 * that never fires `animationend` (animations switched off).
 */
const STAMPED_FALLBACK_MS = 1600;
/** Keys that send the officer's notice down early, like a tap on the doorway. */
const SKIP_KEYS: ReadonlySet<string> = new Set(['Enter', ' ', 'Escape']);

interface ConscriptionSceneProps {
  readonly text: LocalizedText;
  readonly onCues: (cues: readonly AudioCueCommand[]) => void;
  /** The notice has landed: shake the desk. */
  readonly onSlam: () => void;
  /** Reports each beat, and null once the scene is gone. */
  readonly onStageChange: (stage: ConscriptionStage | null) => void;
  /**
   * The player stamped the notice and has seen it: start the Ministry day. `hadFocus` says the
   * scene held keyboard focus, which leaves with it.
   */
  readonly onReport: (hadFocus: boolean) => void;
}

function OfficerInDoorway() {
  return (
    <svg class="doorway-art" viewBox="0 0 200 280" aria-hidden="true">
      <defs>
        <linearGradient id="hall-light" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#d8cfa8" />
          <stop offset="1" stop-color="#6f6a55" />
        </linearGradient>
        <linearGradient id="greatcoat" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stop-color="#2a2e22" />
          <stop offset="0.5" stop-color="#454b37" />
          <stop offset="1" stop-color="#23271d" />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="200" height="280" fill="#0f0c0a" />
      <rect x="42" y="20" width="116" height="260" fill="url(#hall-light)" />
      {/* The officer: greatcoat, shoulder boards, peaked cap with a red band, face in shadow. */}
      <path
        d="M64 280 L70 168 Q74 140 100 136 Q126 140 130 168 L136 280 Z"
        fill="url(#greatcoat)"
      />
      <rect x="70" y="146" width="20" height="6" rx="2" fill="#a8873a" />
      <rect x="110" y="146" width="20" height="6" rx="2" fill="#a8873a" />
      <path d="M100 150 L100 280" stroke="#1a1d15" stroke-width="2" />
      <circle cx="100" cy="176" r="2.2" fill="#a8873a" />
      <circle cx="100" cy="200" r="2.2" fill="#a8873a" />
      <circle cx="100" cy="224" r="2.2" fill="#a8873a" />
      <rect x="92" y="122" width="16" height="16" fill="#3a3026" />
      <ellipse cx="100" cy="110" rx="17" ry="20" fill="#4a3b30" />
      <path d="M83 112 Q100 126 117 112 L117 120 Q100 134 83 120 Z" fill="#2c231c" />
      <path d="M74 94 Q100 78 126 94 L122 100 L78 100 Z" fill="#2f3527" />
      <rect x="78" y="98" width="44" height="6" fill="#9f2d24" />
      <path d="M78 104 Q100 112 122 104 L120 108 Q100 116 80 108 Z" fill="#14120f" />
      <circle cx="100" cy="90" r="3" fill="#c9a24e" />
      {/* The folded notice in his glove. */}
      <path d="M128 196 L148 190 L152 204 L132 210 Z" fill="#efe3c4" stroke="#8d7b5a" />
      {/* Door leaf swung inward, and the frame. */}
      <path d="M42 20 L18 32 L18 270 L42 280 Z" fill="#4a3424" stroke="#2a1d13" stroke-width="2" />
      <rect x="36" y="14" width="128" height="8" fill="#3a2a1d" />
      <rect x="34" y="14" width="8" height="266" fill="#3a2a1d" />
      <rect x="158" y="14" width="8" height="266" fill="#3a2a1d" />
    </svg>
  );
}

function MinistrySeal() {
  return (
    <svg class="notice-seal" viewBox="0 0 48 48" aria-hidden="true">
      <circle cx="24" cy="24" r="21" fill="none" stroke="#5b4a33" stroke-width="2" />
      <circle cx="24" cy="24" r="16" fill="none" stroke="#5b4a33" stroke-width="1" />
      <ellipse cx="24" cy="25" rx="7" ry="9" fill="#8a6a3f" stroke="#5b4a33" stroke-width="1.2" />
      <path d="M24 16 L22 10 M24 16 L27 11 M24 16 L24 9" stroke="#4f6b37" stroke-width="1.6" />
      <circle cx="21.5" cy="22.5" r="0.9" fill="#3d2e1c" />
      <circle cx="26" cy="27.5" r="0.9" fill="#3d2e1c" />
    </svg>
  );
}

/**
 * The end of the kitchen day: three knocks cut the music dead, an officer stands in the doorway,
 * and a draft notice is slammed onto the board. The player stamps it to report for the Ministry.
 */
export function ConscriptionScene({
  text,
  onCues,
  onSlam,
  onStageChange,
  onReport,
}: ConscriptionSceneProps) {
  const [stage, setStage] = useState<ConscriptionStage>('pause');
  const [noticeArmed, setNoticeArmed] = useState(false);
  const callbacksRef = useRef({ onCues, onSlam, onStageChange, onReport });
  callbacksRef.current = { onCues, onSlam, onStageChange, onReport };
  const doorwayTimerRef = useRef<number | null>(null);
  const doorwayRef = useRef<HTMLElement | null>(null);
  const noticeRef = useRef<HTMLElement | null>(null);
  const stampRef = useRef<HTMLButtonElement | null>(null);
  const landedRef = useRef(false);
  const reportedRef = useRef(false);

  const landNotice = (): void => {
    // The hold timer, a tap and a key can all arrive before the doorway is gone.
    if (landedRef.current) {
      return;
    }
    landedRef.current = true;
    if (doorwayTimerRef.current !== null) {
      window.clearTimeout(doorwayTimerRef.current);
      doorwayTimerRef.current = null;
    }
    setStage('notice');
    callbacksRef.current.onCues(createConscriptionCues('slam'));
    callbacksRef.current.onSlam();
  };

  const report = (): void => {
    if (reportedRef.current) {
      return;
    }
    reportedRef.current = true;
    const hadFocus = noticeRef.current?.contains(document.activeElement) ?? false;
    callbacksRef.current.onReport(hadFocus);
  };

  useEffect(() => {
    callbacksRef.current.onCues(createConscriptionCues('arrive'));
    const timers = [
      window.setTimeout(() => {
        setStage('knock');
        callbacksRef.current.onCues(createConscriptionCues('knock'));
      }, KNOCK_AT_MS),
      window.setTimeout(() => {
        setStage('doorway');
        doorwayTimerRef.current = window.setTimeout(landNotice, DOORWAY_HOLD_MS);
      }, DOORWAY_AT_MS),
    ];
    return () => {
      timers.forEach((timer) => {
        window.clearTimeout(timer);
      });
      if (doorwayTimerRef.current !== null) {
        window.clearTimeout(doorwayTimerRef.current);
      }
      callbacksRef.current.onStageChange(null);
    };
    // The scene runs once per mount; callbacks are read through the ref.
  }, []);

  useEffect(() => {
    callbacksRef.current.onStageChange(stage);
    if (stage === 'notice') {
      const timer = window.setTimeout(() => {
        setNoticeArmed(true);
        // Keyboard and screen-reader users land on the one thing to do.
        stampRef.current?.focus();
      }, NOTICE_ARM_MS);
      return () => {
        window.clearTimeout(timer);
      };
    }
    if (stage === 'doorway') {
      // Take focus off the controls the doorway now covers, so keys reach the doorway.
      doorwayRef.current?.focus({ preventScroll: true });
    }
    if (stage === 'stamped') {
      const timer = window.setTimeout(report, STAMPED_FALLBACK_MS);
      return () => {
        window.clearTimeout(timer);
      };
    }
    return undefined;
  }, [stage]);

  const stamp = (): void => {
    if (stage !== 'notice' || !noticeArmed) {
      return;
    }
    setStage('stamped');
    callbacksRef.current.onCues([{ kind: 'sfx', sfx: 'citation_stamp', gain: 0.9 }]);
  };

  return (
    <>
      {stage === 'doorway' ? (
        <section
          ref={doorwayRef}
          class="doorway"
          data-testid="conscription-doorway"
          aria-label={text.conscription.doorwayAria}
          tabIndex={-1}
          onClick={landNotice}
          onKeyDown={(event) => {
            if (SKIP_KEYS.has(event.key)) {
              event.preventDefault();
              landNotice();
            }
          }}
        >
          <OfficerInDoorway />
          <p class="doorway-line" role="alert">
            {text.conscription.officerLine}
          </p>
        </section>
      ) : null}

      {stage === 'notice' || stage === 'stamped' ? (
        <article
          ref={noticeRef}
          class={`draft-notice${stage === 'stamped' ? ' is-stamped' : ''}`}
          data-testid="draft-notice"
          aria-labelledby="draft-notice-title"
          onAnimationEnd={(event) => {
            if (stage === 'stamped' && event.target === event.currentTarget) {
              report();
            }
          }}
        >
          <header class="notice-header">
            <MinistrySeal />
            <p class="notice-issuer">{text.conscription.noticeIssuer}</p>
          </header>
          <h2 id="draft-notice-title" class="notice-title">
            {text.conscription.noticeTitle}
          </h2>
          <p id="draft-notice-body" class="notice-body">
            {text.conscription.noticeBody}
          </p>
          <button
            type="button"
            ref={stampRef}
            class="notice-stamp-box"
            data-testid="notice-stamp"
            aria-label={text.conscription.stampAria}
            aria-describedby="draft-notice-title draft-notice-body"
            aria-disabled={!noticeArmed || stage === 'stamped'}
            onClick={stamp}
            onKeyDown={(event) => {
              // A key still held from skipping the doorway must not stamp the notice on repeat.
              if (event.repeat) {
                event.preventDefault();
              }
            }}
          >
            {stage === 'stamped' ? (
              <span class="notice-stamp-mark">{text.conscription.stampedMark}</span>
            ) : (
              <span class="notice-stamp-caption">{text.conscription.stampBoxLabel}</span>
            )}
          </button>
        </article>
      ) : null}
    </>
  );
}
