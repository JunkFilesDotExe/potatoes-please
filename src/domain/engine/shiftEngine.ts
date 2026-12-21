import { BASE_LOADOUT, type ShiftLoadout } from '../economy/loadout';
import { createLineState, type LineState } from '../factory/lineSim';
import { buildLineGraph } from '../factory/productionLine';
import { flipTuber, type TuberSide, type TuberState } from '../potato/tuberBuffer';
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
import { finishIfDone, refillDesk, stationsForDay } from './lineShift';
import { spawnNextTuber } from './tuberSpawner';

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
      /** The player at the desk, or the optical filter on the line. */
      readonly source: 'desk' | 'line';
      readonly dayNumber: number;
      readonly judgment: TuberJudgment;
      readonly quotaCompleted: number;
      readonly quotaTarget: number;
    }
  | {
      readonly type: 'CitationIssued';
      readonly source: 'desk' | 'line';
      readonly citation: CitationDetail;
      readonly totalCitations: number;
    }
  | {
      readonly type: 'DayCompleted';
      readonly dayNumber: number;
      readonly quotaCompleted: number;
      readonly citationsIssued: number;
      readonly netEarnings: number;
      /** Potatoes short of the quota when a line shift's clock ran out. */
      readonly shortfall: number;
    }
  | { readonly type: 'TuberArrived'; readonly variety: VarietyId }
  | { readonly type: 'JamCleared'; readonly nodeId: number };

export interface ShiftState {
  readonly phase: ShiftPhase;
  readonly seed: number;
  readonly dayNumber: number;
  readonly directive: DirectiveSet;
  readonly loadout: ShiftLoadout;
  /** Today's directive tools plus any the player's blueprints issue, knife first. */
  readonly availableTools: readonly ToolId[];
  readonly activeTool: ToolId;
  /** The potato on the desk; while `deskEmpty`, the last one, already judged and gone. */
  readonly currentTuber: TuberState;
  readonly deskEmpty: boolean;
  readonly line: LineState;
  /** Seconds the line shift has run; stays 0 on days without a clock. */
  readonly elapsedSeconds: number;
  readonly quotaCompleted: number;
  readonly tubersJudged: number;
  readonly citationsIssued: number;
  readonly earningsTotal: number;
  readonly penaltiesTotal: number;
  readonly consecutivePasses: number;
  readonly consecutiveMistakes: number;
  readonly inspectorMood: InspectorMood;
  readonly lastJudgment: TuberJudgment | null;
  /** How many potatoes the line judged on its own, and its last mistake. */
  readonly lineJudged: number;
  readonly lastLineJudgment: TuberJudgment | null;
  /** Set when the day ends: potatoes short of the quota and the fine for them. */
  readonly shortfall: number;
  readonly shortfallFine: number;
}

export interface ShiftCommandResult {
  readonly state: ShiftState;
  readonly events: readonly DomainEvent[];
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
  const availableTools = listAvailableTools(directive, loadout);

  const opening: ShiftState = {
    phase: 'active',
    seed,
    dayNumber: directive.dayNumber,
    directive,
    loadout,
    availableTools,
    activeTool: availableTools[0] ?? 'paring_knife',
    // Stands in until the opening refill below puts the day's first potato on the desk.
    currentTuber: spawnNextTuber(seed, directive.dayNumber, 0, directive),
    deskEmpty: true,
    line: createLineState(buildLineGraph(stationsForDay(loadout.stations, directive))),
    elapsedSeconds: 0,
    quotaCompleted: 0,
    tubersJudged: 0,
    citationsIssued: 0,
    earningsTotal: 0,
    penaltiesTotal: 0,
    consecutivePasses: 0,
    consecutiveMistakes: 0,
    inspectorMood: 'unimpressed',
    lastJudgment: null,
    lineJudged: 0,
    lastLineJudgment: null,
    shortfall: 0,
    shortfallFine: 0,
  };
  // The line runs ahead before the bell, so a day without a clock opens with a potato waiting.
  const opened = refillDesk(opening);
  const started: DomainEvent = {
    type: 'DayStarted',
    dayNumber: directive.dayNumber,
    directive,
    variety: opened.state.currentTuber.variety,
  };
  return finishIfDone(opened.state, [started, ...opened.events]);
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
  if (state.phase !== 'active' || state.deskEmpty) {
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
  if (state.phase !== 'active' || state.deskEmpty) {
    return { state, events: [] };
  }
  const flipped = flipTuber(state.currentTuber);
  return {
    state: { ...state, currentTuber: flipped },
    events: [{ type: 'TuberFlipped', activeSide: flipped.activeSide }],
  };
}

/**
 * Grades the manual Pot or Chute decision, emits citations, and takes the next potato off the line.
 */
export function judgeCurrentTuber(
  state: ShiftState,
  decision: JudgmentDecision,
): ShiftCommandResult {
  if (state.phase !== 'active' || state.deskEmpty) {
    return { state, events: [] };
  }

  const judgment = evaluateTuberJudgment(state.currentTuber, decision, state.directive, {
    priorConsecutivePasses: state.consecutivePasses,
    priorConsecutiveMistakes: state.consecutiveMistakes,
    payBonusPerCleanTuber: state.loadout.payBonusPerCleanTuber,
  });

  const quotaCompleted = state.quotaCompleted + (judgment.passed ? 1 : 0);
  const citationsIssued = state.citationsIssued + judgment.citations.length;
  const judged: ShiftState = {
    ...state,
    deskEmpty: true,
    quotaCompleted,
    tubersJudged: state.tubersJudged + 1,
    citationsIssued,
    earningsTotal: state.earningsTotal + Math.max(0, judgment.payDelta),
    penaltiesTotal: state.penaltiesTotal + Math.max(0, -judgment.payDelta),
    consecutivePasses: judgment.passed ? state.consecutivePasses + 1 : 0,
    consecutiveMistakes: judgment.passed ? 0 : state.consecutiveMistakes + 1,
    inspectorMood: judgment.inspectorMood,
    lastJudgment: judgment,
  };

  const events: DomainEvent[] = [
    {
      type: 'TuberJudged',
      source: 'desk',
      dayNumber: state.dayNumber,
      judgment,
      quotaCompleted,
      quotaTarget: state.directive.quotaTarget,
    },
  ];
  judgment.citations.forEach((citation, i) => {
    events.push({
      type: 'CitationIssued',
      source: 'desk',
      citation,
      totalCitations: state.citationsIssued + i + 1,
    });
  });

  const finished = finishIfDone(judged, events);
  if (finished.state.phase !== 'active') {
    return finished;
  }
  const refilled = refillDesk(judged);
  return finishIfDone(refilled.state, [...events, ...refilled.events]);
}
