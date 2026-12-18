import { BASE_LOADOUT, type ShiftLoadout } from '../economy/loadout';
import { flipTuber, type TuberSide, type TuberState } from '../potato/tuberBuffer';
import { generateTuber } from '../potato/tuberGenerator';
import { summarizeTuber, type TuberSummary } from '../potato/tuberMetrics';
import type { VarietyId } from '../potato/variety';
import { getDayDirective, type DirectiveSet, type InspectorMood } from '../rules/directives';
import {
  evaluateTuberJudgment,
  type CitationDetail,
  type JudgmentDecision,
  type TuberJudgment,
} from '../rules/grading';
import {
  applyToolStroke,
  type StrokeResult,
  type ToolId,
  type ToolStroke,
} from '../tools/peelTool';
import { createSeededRng, nextSeededInt } from './prng';

export type ShiftPhase = 'active' | 'day_complete';

export type DomainEvent =
  | {
      readonly type: 'DayStarted';
      readonly dayNumber: number;
      readonly directive: DirectiveSet;
      readonly variety: VarietyId;
    }
  | {
      readonly type: 'ToolSelected';
      readonly tool: ToolId;
    }
  | {
      readonly type: 'StrokeApplied';
      readonly tool: ToolId;
      readonly side: TuberSide;
      readonly result: StrokeResult;
      readonly summary: TuberSummary;
    }
  | {
      readonly type: 'TuberFlipped';
      readonly activeSide: TuberSide;
    }
  | {
      readonly type: 'TuberJudged';
      readonly dayNumber: number;
      readonly judgment: TuberJudgment;
      readonly quotaCompleted: number;
      readonly quotaTarget: number;
    }
  | {
      readonly type: 'CitationIssued';
      readonly citation: CitationDetail;
      readonly totalCitations: number;
    }
  | {
      readonly type: 'DayCompleted';
      readonly dayNumber: number;
      readonly quotaCompleted: number;
      readonly citationsIssued: number;
      readonly netEarnings: number;
    };

export interface ShiftState {
  readonly phase: ShiftPhase;
  readonly seed: number;
  readonly dayNumber: number;
  readonly directive: DirectiveSet;
  readonly loadout: ShiftLoadout;
  /** Today's directive tools plus any the player's blueprints issue, knife first. */
  readonly availableTools: readonly ToolId[];
  readonly activeTool: ToolId;
  readonly currentTuber: TuberState;
  readonly tuberIndex: number;
  readonly quotaCompleted: number;
  readonly tubersJudged: number;
  readonly citationsIssued: number;
  readonly earningsTotal: number;
  readonly penaltiesTotal: number;
  readonly consecutivePasses: number;
  readonly consecutiveMistakes: number;
  readonly inspectorMood: InspectorMood;
  readonly lastJudgment: TuberJudgment | null;
}

export interface ShiftCommandResult {
  readonly state: ShiftState;
  readonly events: readonly DomainEvent[];
}

function spawnNextTuber(
  seed: number,
  dayNumber: number,
  tuberIndex: number,
  directive: DirectiveSet,
): TuberState {
  const tuberSeed = seed + dayNumber * 1009 + tuberIndex * 131;
  const rng = createSeededRng(tuberSeed);
  const poolIndex = nextSeededInt(rng, 0, directive.varietyPool.length);
  const variety = directive.varietyPool[poolIndex] ?? 'russet';
  return generateTuber(variety, tuberSeed);
}

function listAvailableTools(directive: DirectiveSet, loadout: ShiftLoadout): readonly ToolId[] {
  const tools = [...directive.unlockedTools];
  for (const tool of loadout.extraTools) {
    if (!tools.includes(tool)) {
      tools.push(tool);
    }
  }
  return tools;
}

/**
 * Starts a deterministic shift for the requested day and seed, with the player's loadout.
 */
export function startDay(
  dayNumber: number,
  seed: number,
  requested: ShiftLoadout = BASE_LOADOUT,
): ShiftCommandResult {
  const directive = getDayDirective(dayNumber);
  // Requisitioned kit belongs to the Ministry; Babushka's kitchen runs on her own knife.
  const loadout = directive.inspector === 'ministry' ? requested : BASE_LOADOUT;
  const currentTuber = spawnNextTuber(seed, directive.dayNumber, 0, directive);
  const availableTools = listAvailableTools(directive, loadout);
  const activeTool = availableTools[0] ?? 'paring_knife';

  const state: ShiftState = {
    phase: 'active',
    seed,
    dayNumber: directive.dayNumber,
    directive,
    loadout,
    availableTools,
    activeTool,
    currentTuber,
    tuberIndex: 0,
    quotaCompleted: 0,
    tubersJudged: 0,
    citationsIssued: 0,
    earningsTotal: 0,
    penaltiesTotal: 0,
    consecutivePasses: 0,
    consecutiveMistakes: 0,
    inspectorMood: 'unimpressed',
    lastJudgment: null,
  };

  return {
    state,
    events: [
      {
        type: 'DayStarted',
        dayNumber: directive.dayNumber,
        directive,
        variety: currentTuber.variety,
      },
    ],
  };
}

/**
 * Switches the active peeling tool if the player has it today.
 */
export function selectTool(state: ShiftState, tool: ToolId): ShiftCommandResult {
  if (state.phase !== 'active' || state.activeTool === tool) {
    return { state, events: [] };
  }
  if (!state.availableTools.includes(tool)) {
    return { state, events: [] };
  }
  return {
    state: { ...state, activeTool: tool },
    events: [{ type: 'ToolSelected', tool }],
  };
}

/**
 * Applies a normalized stroke with the active tool onto the current tuber face.
 */
export function applyBoardStroke(
  state: ShiftState,
  stroke: Omit<ToolStroke, 'tool'>,
): ShiftCommandResult {
  if (state.phase !== 'active') {
    return { state, events: [] };
  }

  const result = applyToolStroke(
    state.currentTuber,
    { ...stroke, tool: state.activeTool },
    state.loadout.honedKnife,
  );

  return {
    state: { ...state },
    events: [
      {
        type: 'StrokeApplied',
        tool: state.activeTool,
        side: state.currentTuber.activeSide,
        result,
        summary: summarizeTuber(state.currentTuber),
      },
    ],
  };
}

/**
 * Flips the current tuber between front and back faces.
 */
export function flipCurrentTuber(state: ShiftState): ShiftCommandResult {
  if (state.phase !== 'active') {
    return { state, events: [] };
  }
  const flipped = flipTuber(state.currentTuber);
  return {
    state: { ...state, currentTuber: flipped },
    events: [{ type: 'TuberFlipped', activeSide: flipped.activeSide }],
  };
}

/**
 * Grades the manual Pot or Chute decision, emits citations, and advances shift state.
 */
export function judgeCurrentTuber(
  state: ShiftState,
  decision: JudgmentDecision,
): ShiftCommandResult {
  if (state.phase !== 'active') {
    return { state, events: [] };
  }

  const judgment = evaluateTuberJudgment(
    state.currentTuber,
    decision,
    state.directive,
    {
      priorConsecutivePasses: state.consecutivePasses,
      priorConsecutiveMistakes: state.consecutiveMistakes,
      payBonusPerCleanTuber: state.loadout.payBonusPerCleanTuber,
    },
  );

  const nextQuotaCompleted = state.quotaCompleted + (judgment.passed ? 1 : 0);
  const nextTubersJudged = state.tubersJudged + 1;
  const nextCitationsIssued = state.citationsIssued + judgment.citations.length;
  const nextEarningsTotal = state.earningsTotal + (judgment.payDelta > 0 ? judgment.payDelta : 0);
  const nextPenaltiesTotal =
    state.penaltiesTotal + (judgment.payDelta < 0 ? Math.abs(judgment.payDelta) : 0);
  const nextConsecutivePasses = judgment.passed ? state.consecutivePasses + 1 : 0;
  const nextConsecutiveMistakes = judgment.passed ? 0 : state.consecutiveMistakes + 1;
  const completedDay = nextQuotaCompleted >= state.directive.quotaTarget;

  const events: DomainEvent[] = [
    {
      type: 'TuberJudged',
      dayNumber: state.dayNumber,
      judgment,
      quotaCompleted: nextQuotaCompleted,
      quotaTarget: state.directive.quotaTarget,
    },
  ];

  let runningCitationCount = state.citationsIssued;
  for (const citation of judgment.citations) {
    runningCitationCount += 1;
    events.push({
      type: 'CitationIssued',
      citation,
      totalCitations: runningCitationCount,
    });
  }

  let nextTuber = state.currentTuber;
  let nextTuberIndex = state.tuberIndex;

  if (completedDay) {
    events.push({
      type: 'DayCompleted',
      dayNumber: state.dayNumber,
      quotaCompleted: nextQuotaCompleted,
      citationsIssued: nextCitationsIssued,
      netEarnings: nextEarningsTotal - nextPenaltiesTotal,
    });
  } else {
    nextTuberIndex += 1;
    nextTuber = spawnNextTuber(state.seed, state.dayNumber, nextTuberIndex, state.directive);
  }

  return {
    state: {
      ...state,
      phase: completedDay ? 'day_complete' : 'active',
      currentTuber: nextTuber,
      tuberIndex: nextTuberIndex,
      quotaCompleted: nextQuotaCompleted,
      tubersJudged: nextTubersJudged,
      citationsIssued: nextCitationsIssued,
      earningsTotal: nextEarningsTotal,
      penaltiesTotal: nextPenaltiesTotal,
      consecutivePasses: nextConsecutivePasses,
      consecutiveMistakes: nextConsecutiveMistakes,
      inspectorMood: judgment.inspectorMood,
      lastJudgment: judgment,
    },
    events,
  };
}
