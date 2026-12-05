import {
  cleanCurrentTuberDefects,
  completeCurrentDay,
  spawnVarietyInShift,
  stripCurrentTuberSkin,
} from '../../domain/engine/shiftDevCommands';
import {
  applyBoardStroke,
  flipCurrentTuber,
  judgeCurrentTuber,
  selectTool,
  startDay,
  type DomainEvent,
  type ShiftState,
} from '../../domain/engine/shiftEngine';
import { summarizeTuber, type TuberSummary } from '../../domain/potato/tuberMetrics';
import type { VarietyId } from '../../domain/potato/variety';
import type { JudgmentDecision } from '../../domain/rules/grading';
import type { ToolId } from '../../domain/tools/peelTool';
import { MESSAGES, type Locale, type LocalizedText } from '../i18n/messages';

export interface GameSnapshot {
  readonly locale: Locale;
  readonly muted: boolean;
  readonly volume: number;
  readonly text: LocalizedText;
  readonly shift: ShiftState;
  readonly tuberSummary: TuberSummary;
}

export interface SessionActionResult {
  readonly snapshot: GameSnapshot;
  readonly events: readonly DomainEvent[];
}

export interface GameSession {
  getSnapshot: () => GameSnapshot;
  toggleLocale: () => GameSnapshot;
  toggleMute: () => GameSnapshot;
  setVolume: (volume: number) => GameSnapshot;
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

/**
 * Orchestrates live shift state, localization, and domain commands without touching DOM or UI.
 */
export function createGameSession(initialLocale: Locale, seed = 2026): GameSession {
  let locale: Locale = initialLocale;
  let muted = false;
  let volume = 0.75;
  let shift = startDay(1, seed).state;

  const getSnapshot = (): GameSnapshot => ({
    locale,
    muted,
    volume,
    text: MESSAGES[locale],
    shift,
    tuberSummary: summarizeTuber(shift.currentTuber),
  });

  return {
    getSnapshot,
    toggleLocale: () => {
      locale = locale === 'en' ? 'ru' : 'en';
      return getSnapshot();
    },
    toggleMute: () => {
      muted = !muted;
      return getSnapshot();
    },
    setVolume: (nextVolume: number) => {
      volume = Math.max(0, Math.min(1, nextVolume));
      return getSnapshot();
    },
    applyStroke: (fromX, fromY, toX, toY, speedNormalized, dragId) => {
      const outcome = applyBoardStroke(shift, {
        fromX,
        fromY,
        toX,
        toY,
        speedNormalized,
        dragId,
      });
      shift = outcome.state;
      return { snapshot: getSnapshot(), events: outcome.events };
    },
    flipTuber: () => {
      const outcome = flipCurrentTuber(shift);
      shift = outcome.state;
      return { snapshot: getSnapshot(), events: outcome.events };
    },
    selectTool: (tool) => {
      const outcome = selectTool(shift, tool);
      shift = outcome.state;
      return { snapshot: getSnapshot(), events: outcome.events };
    },
    judgeTuber: (decision) => {
      const outcome = judgeCurrentTuber(shift, decision);
      shift = outcome.state;
      return { snapshot: getSnapshot(), events: outcome.events };
    },
    startNextDay: () => {
      const outcome = startDay(shift.dayNumber + 1, seed);
      shift = outcome.state;
      return { snapshot: getSnapshot(), events: outcome.events };
    },
    restartShiftOne: () => {
      const outcome = startDay(1, seed);
      shift = outcome.state;
      return { snapshot: getSnapshot(), events: outcome.events };
    },
    jumpToDay: (dayNumber: number) => {
      const outcome = startDay(dayNumber, seed);
      shift = outcome.state;
      return { snapshot: getSnapshot(), events: outcome.events };
    },
    spawnVariety: (variety: VarietyId) => {
      const outcome = spawnVarietyInShift(shift, variety);
      shift = outcome.state;
      return { snapshot: getSnapshot(), events: outcome.events };
    },
    stripSkin: () => {
      const outcome = stripCurrentTuberSkin(shift);
      shift = outcome.state;
      return { snapshot: getSnapshot(), events: outcome.events };
    },
    cleanSpots: () => {
      const outcome = cleanCurrentTuberDefects(shift);
      shift = outcome.state;
      return { snapshot: getSnapshot(), events: outcome.events };
    },
    finishDay: () => {
      const outcome = completeCurrentDay(shift);
      shift = outcome.state;
      return { snapshot: getSnapshot(), events: outcome.events };
    },
  };
}
