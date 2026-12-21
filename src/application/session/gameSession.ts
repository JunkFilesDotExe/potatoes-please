import {
  cleanCurrentTuberDefects,
  completeCurrentDay,
  spawnVarietyInShift,
  stripCurrentTuberSkin,
} from '../../domain/engine/shiftDevCommands';
import type { BlueprintId } from '../../domain/economy/blueprints';
import {
  closeDayBooks,
  draftBlueprints,
  NEW_CAREER,
  requisitionBlueprint,
  type CareerState,
  type DayLedger,
} from '../../domain/economy/career';
import { petitionForTransfer } from '../../domain/economy/transfer';
import { createLoadout } from '../../domain/economy/loadout';
import { reopenClosedDay, tallyClosedDay } from '../../domain/engine/closedDay';
import { clearLineJam, tickShift } from '../../domain/engine/lineShift';
import { prepareUpcomingTubers } from '../../domain/engine/tuberSpawner';
import {
  applyBoardStroke,
  flipCurrentTuber,
  judgeCurrentTuber,
  selectTool,
  startDay,
  type DomainEvent,
  type ShiftCommandResult,
  type ShiftState,
} from '../../domain/engine/shiftEngine';
import { summarizeTuber, type TuberSummary } from '../../domain/potato/tuberMetrics';
import type { VarietyId } from '../../domain/potato/variety';
import type { JudgmentDecision } from '../../domain/rules/grading';
import type { ToolId } from '../../domain/tools/peelTool';
import { MESSAGES, type Locale, type LocalizedText } from '../i18n/messages';
import {
  CAREER_KEY,
  decodeSavedCareer,
  decodeSavedSettings,
  encodeSavedCareer,
  protectNewerSave,
  encodeSavedSettings,
  kitBeforeTonight,
  offerForEvening,
  SETTINGS_KEY,
  type SaveStore,
  type SavedEvening,
} from './savedGame';

/** The books and the requisition desk after a finished day, until the next day starts. */
export interface EveningState {
  readonly ledger: DayLedger;
  readonly offer: readonly BlueprintId[];
  /** Tonight's requisition, if the player made one (one per evening). */
  readonly requisitioned: BlueprintId | null;
}

export interface GameSnapshot {
  readonly locale: Locale;
  readonly muted: boolean;
  readonly volume: number;
  readonly text: LocalizedText;
  readonly shift: ShiftState;
  readonly tuberSummary: TuberSummary;
  readonly career: CareerState;
  readonly evening: EveningState | null;
}

export interface SessionActionResult {
  readonly snapshot: GameSnapshot;
  readonly events: readonly DomainEvent[];
}

export interface GameSession {
  getSnapshot: () => GameSnapshot;
  toggleLocale: () => GameSnapshot;
  toggleMute: () => GameSnapshot;
  /** Moves the volume live; `keepVolume` remembers it once the slider is let go. */
  setVolume: (volume: number) => GameSnapshot;
  keepVolume: () => void;
  applyStroke: (
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    speedNormalized: number,
    dragId?: number,
  ) => SessionActionResult;
  flipTuber: () => SessionActionResult;
  selectTool: (tool: ToolId) => SessionActionResult;
  judgeTuber: (decision: JudgmentDecision) => SessionActionResult;
  /** Lets real time pass on a line shift; does nothing on days without a clock. */
  tick: (seconds: number) => SessionActionResult;
  /** Clears a jammed machine on the line. */
  clearJam: (nodeId: number) => SessionActionResult;
  /** Uses a quiet moment on a line shift to make the next potatoes before the sack needs them. */
  prepareAhead: () => void;
  /** Buys a blueprint from tonight's offer; a no-op if it isn't allowed. */
  requisition: (blueprint: BlueprintId) => SessionActionResult;
  /** Signs the transfer petition on an evening the player can afford it, ending the career. */
  petitionTransfer: () => SessionActionResult;
  startNextDay: () => SessionActionResult;
  restartShiftOne: () => SessionActionResult;
  jumpToDay: (dayNumber: number) => SessionActionResult;
  spawnVariety: (variety: VarietyId) => SessionActionResult;
  stripSkin: () => SessionActionResult;
  cleanSpots: () => SessionActionResult;
  finishDay: () => SessionActionResult;
}

/**
 * Normalizes a browser or user language tag to a supported game locale.
 */
export function resolveLocale(languageTag: string | undefined): Locale {
  if (languageTag !== undefined && languageTag.toLowerCase().startsWith('ru')) {
    return 'ru';
  }
  return 'en';
}

/** A store that keeps nothing, for sessions that shouldn't outlive the page. */
const NO_STORE: SaveStore = {
  read: () => null,
  write: () => undefined,
  remove: () => undefined,
};

/**
 * Orchestrates live shift state, localization, and domain commands without touching DOM or UI.
 * Settings and the Ministry career are kept in `store` and picked up again on the next visit: a
 * day in progress starts over, a finished day's evening comes back as it was left.
 */
export function createGameSession(
  initialLocale: Locale,
  initialSeed = 2026,
  given: SaveStore = NO_STORE,
): GameSession {
  const store = protectNewerSave(given);
  const settings = decodeSavedSettings(store.read(SETTINGS_KEY));
  const saved = decodeSavedCareer(store.read(CAREER_KEY));
  let locale: Locale = settings?.locale ?? initialLocale;
  let muted = settings?.muted ?? false;
  let volume = settings?.volume ?? 0.75;
  const seed = saved?.seed ?? initialSeed;
  let career: CareerState = saved?.career ?? NEW_CAREER;
  let evening: EveningState | null = null;
  let tally = saved?.evening?.tally ?? null;
  let shift = startDay(1, seed).state;
  if (saved !== null) {
    const { dayNumber, evening: savedEvening } = saved;
    if (savedEvening === null) {
      shift = startDay(dayNumber, seed, createLoadout(career.blueprints)).state;
    } else {
      const kitThatDay = kitBeforeTonight(career, savedEvening.requisitioned).blueprints;
      shift = reopenClosedDay(dayNumber, seed, createLoadout(kitThatDay), savedEvening.tally);
      evening = {
        ledger: savedEvening.ledger,
        offer: offerForEvening(saved, savedEvening),
        requisitioned: savedEvening.requisitioned,
      };
    }
  }

  const saveSettings = (): void => {
    store.write(SETTINGS_KEY, encodeSavedSettings({ locale, muted, volume }));
  };

  /** Keeps where the career stands; Babushka's kitchen and its evening are never kept. */
  const saveCareer = (): void => {
    if (shift.directive.inspector !== 'ministry') {
      store.remove(CAREER_KEY);
      return;
    }
    const keptEvening: SavedEvening | null =
      shift.phase === 'day_complete' && evening !== null && tally !== null
        ? { ledger: evening.ledger, requisitioned: evening.requisitioned, tally }
        : null;
    if (shift.phase === 'day_complete' && keptEvening === null) {
      return;
    }
    store.write(
      CAREER_KEY,
      encodeSavedCareer({ seed, dayNumber: shift.dayNumber, career, evening: keptEvening }),
    );
  };

  const getSnapshot = (): GameSnapshot => ({
    locale,
    muted,
    volume,
    text: MESSAGES[locale],
    shift,
    tuberSummary: summarizeTuber(shift.currentTuber),
    career,
    evening,
  });

  /** Takes a command's new shift, closing the day's books the moment the shift ends. */
  const advance = (outcome: ShiftCommandResult): SessionActionResult => {
    const endedNow = shift.phase === 'active' && outcome.state.phase === 'day_complete';
    shift = outcome.state;
    if (endedNow) {
      const closed = closeDayBooks(
        {
          dayNumber: shift.dayNumber,
          inspector: shift.directive.inspector,
          grossPay: shift.earningsTotal,
          fines: shift.penaltiesTotal,
          citationsIssued: shift.citationsIssued,
          payPerCleanTuber: shift.directive.payPerCleanTuber,
          shortfallFine: shift.shortfallFine,
        },
        career,
      );
      career = closed.career;
      evening = {
        ledger: closed.ledger,
        offer: draftBlueprints(seed, shift.dayNumber, career),
        requisitioned: null,
      };
      tally = tallyClosedDay(shift);
      saveCareer();
    }
    return { snapshot: getSnapshot(), events: outcome.events };
  };

  /** Dev shortcuts only touch a potato on the board, so they can't reopen a day once it's booked. */
  const runOnActiveDay = (command: () => ShiftCommandResult): SessionActionResult =>
    shift.phase === 'active' ? advance(command()) : { snapshot: getSnapshot(), events: [] };

  const beginDay = (dayNumber: number): SessionActionResult => {
    const outcome = startDay(dayNumber, seed, createLoadout(career.blueprints));
    evening = null;
    tally = null;
    shift = outcome.state;
    saveCareer();
    return { snapshot: getSnapshot(), events: outcome.events };
  };

  return {
    getSnapshot,
    toggleLocale: () => {
      locale = locale === 'en' ? 'ru' : 'en';
      saveSettings();
      return getSnapshot();
    },
    toggleMute: () => {
      muted = !muted;
      saveSettings();
      return getSnapshot();
    },
    setVolume: (nextVolume: number) => {
      volume = Math.max(0, Math.min(1, nextVolume));
      return getSnapshot();
    },
    keepVolume: saveSettings,
    applyStroke: (fromX, fromY, toX, toY, speedNormalized, dragId) =>
      advance(
        applyBoardStroke(shift, {
          fromX,
          fromY,
          toX,
          toY,
          speedNormalized,
          dragId,
        }),
      ),
    flipTuber: () => advance(flipCurrentTuber(shift)),
    selectTool: (tool) => advance(selectTool(shift, tool)),
    judgeTuber: (decision) => advance(judgeCurrentTuber(shift, decision)),
    tick: (seconds) => advance(tickShift(shift, seconds)),
    clearJam: (nodeId) => advance(clearLineJam(shift, nodeId)),
    prepareAhead: () => {
      if (shift.phase === 'active' && shift.directive.shiftSeconds !== null) {
        const { seed: shiftSeed, dayNumber, line, directive } = shift;
        prepareUpcomingTubers(shiftSeed, dayNumber, line.nextIndex, directive);
      }
    },
    requisition: (blueprint) => {
      if (evening !== null && evening.requisitioned === null) {
        const next = requisitionBlueprint(career, evening.offer, blueprint);
        if (next !== career) {
          career = next;
          evening = { ...evening, requisitioned: blueprint };
          saveCareer();
        }
      }
      return { snapshot: getSnapshot(), events: [] };
    },
    petitionTransfer: () => {
      const next = evening === null ? career : petitionForTransfer(career, shift.dayNumber);
      if (next !== career) {
        career = next;
        saveCareer();
      }
      return { snapshot: getSnapshot(), events: [] };
    },
    // An ended career has no next shift; only starting over leaves the ending.
    startNextDay: () =>
      career.ending !== undefined
        ? { snapshot: getSnapshot(), events: [] }
        : beginDay(shift.dayNumber + 1),
    restartShiftOne: () => {
      career = NEW_CAREER;
      return beginDay(1);
    },
    // A dev jump leaves any ending behind, so the tools can keep testing a finished career.
    jumpToDay: (dayNumber: number) => {
      career = { balance: career.balance, blueprints: career.blueprints };
      return beginDay(dayNumber);
    },
    spawnVariety: (variety: VarietyId) => runOnActiveDay(() => spawnVarietyInShift(shift, variety)),
    stripSkin: () => runOnActiveDay(() => stripCurrentTuberSkin(shift)),
    cleanSpots: () => runOnActiveDay(() => cleanCurrentTuberDefects(shift)),
    finishDay: () => runOnActiveDay(() => completeCurrentDay(shift)),
  };
}
