import type { TuberState } from '../potato/tuberBuffer';
import { summarizeTuber, type TuberSummary } from '../potato/tuberMetrics';
import type { VarietyId } from '../potato/variety';
import type { DirectiveSet, InspectorMood } from './directives';

export type JudgmentDecision = 'pot' | 'chute';

export type CitationCode =
  | 'dirty_tuber'
  | 'unpeeled_skin'
  | 'missed_eyes'
  | 'missed_bruise'
  | 'solanine_contraband'
  | 'excessive_flesh_waste'
  | 'false_reject';

export interface CitationDetail {
  readonly code: CitationCode;
  readonly actual: number;
  readonly limit: number;
  readonly penalty: number;
}

export interface TuberJudgment {
  readonly decision: JudgmentDecision;
  readonly passed: boolean;
  readonly citations: readonly CitationDetail[];
  readonly payDelta: number;
  readonly inspectorMood: InspectorMood;
  readonly summary: TuberSummary;
}

function isGenuineContraband(
  variety: VarietyId,
  summary: TuberSummary,
  directive: DirectiveSet,
): boolean {
  if (!directive.enforceSolanineBan) {
    return false;
  }
  return variety === 'green_contraband' || summary.initialSolanineCells > 0;
}

function resolveMood(
  citations: readonly CitationDetail[],
  consecutivePasses: number,
  consecutiveMistakes: number,
): InspectorMood {
  if (citations.length === 0) {
    return consecutivePasses >= 1 ? 'approving' : 'unimpressed';
  }
  const hasContraband = citations.some((item) => item.code === 'solanine_contraband');
  if (hasContraband || citations.length >= 2 || consecutiveMistakes >= 1) {
    return 'furious';
  }
  return 'suspicious';
}

function evaluatePotDecision(
  variety: VarietyId,
  summary: TuberSummary,
  directive: DirectiveSet,
): CitationDetail[] {
  const citations: CitationDetail[] = [];

  if (summary.dirtRemainingRatio > directive.maxDirtRemainingRatio) {
    citations.push({
      code: 'dirty_tuber',
      actual: summary.dirtRemainingRatio,
      limit: directive.maxDirtRemainingRatio,
      penalty: directive.penaltyPerCitation,
    });
  }

  if (summary.skinRemainingRatio > directive.maxSkinRemainingRatio) {
    citations.push({
      code: 'unpeeled_skin',
      actual: summary.skinRemainingRatio,
      limit: directive.maxSkinRemainingRatio,
      penalty: directive.penaltyPerCitation,
    });
  }

  if (summary.exposedEyeSpots > directive.maxExposedEyeSpots) {
    citations.push({
      code: 'missed_eyes',
      actual: summary.exposedEyeSpots,
      limit: directive.maxExposedEyeSpots,
      penalty: directive.penaltyPerCitation,
    });
  }

  if (summary.exposedBruiseSpots > directive.maxExposedBruiseSpots) {
    citations.push({
      code: 'missed_bruise',
      actual: summary.exposedBruiseSpots,
      limit: directive.maxExposedBruiseSpots,
      penalty: directive.penaltyPerCitation,
    });
  }

  if (
    directive.enforceSolanineBan &&
    (variety === 'green_contraband' || summary.remainingSolanineCells > 0)
  ) {
    citations.push({
      code: 'solanine_contraband',
      actual: Math.max(1, summary.remainingSolanineCells),
      limit: 0,
      penalty: directive.contrabandPenalty,
    });
  }

  if (
    directive.maxFleshWasteRatio !== null &&
    summary.fleshWasteRatio > directive.maxFleshWasteRatio
  ) {
    citations.push({
      code: 'excessive_flesh_waste',
      actual: summary.fleshWasteRatio,
      limit: directive.maxFleshWasteRatio,
      penalty: directive.penaltyPerCitation,
    });
  }

  return citations;
}

function evaluateChuteDecision(
  variety: VarietyId,
  summary: TuberSummary,
  directive: DirectiveSet,
): CitationDetail[] {
  if (isGenuineContraband(variety, summary, directive)) {
    return [];
  }

  if (
    directive.maxFleshWasteRatio !== null &&
    summary.fleshWasteRatio > directive.maxFleshWasteRatio
  ) {
    return [
      {
        code: 'excessive_flesh_waste',
        actual: summary.fleshWasteRatio,
        limit: directive.maxFleshWasteRatio,
        penalty: directive.penaltyPerCitation,
      },
    ];
  }

  return [
    {
      code: 'false_reject',
      actual: 1,
      limit: 0,
      penalty: directive.penaltyPerCitation,
    },
  ];
}

/** The shift's run so far and the player's perks, which colour a judgment. */
export interface JudgmentContext {
  readonly priorConsecutivePasses?: number;
  readonly priorConsecutiveMistakes?: number;
  readonly payBonusPerCleanTuber?: number;
}

/**
 * Grades a Pot or Chute decision on a potato of this variety in the state the summary describes,
 * whoever made it: the player at the desk or a machine on the line.
 */
export function evaluateInspection(
  variety: VarietyId,
  summary: TuberSummary,
  decision: JudgmentDecision,
  directive: DirectiveSet,
  context: JudgmentContext = {},
): TuberJudgment {
  const {
    priorConsecutivePasses = 0,
    priorConsecutiveMistakes = 0,
    payBonusPerCleanTuber = 0,
  } = context;
  const citations =
    decision === 'pot'
      ? evaluatePotDecision(variety, summary, directive)
      : evaluateChuteDecision(variety, summary, directive);

  const passed = citations.length === 0;
  const totalPenalty = citations.reduce((sum, item) => sum + item.penalty, 0);
  const payDelta = passed ? directive.payPerCleanTuber + payBonusPerCleanTuber : -totalPenalty;
  const inspectorMood = resolveMood(citations, priorConsecutivePasses, priorConsecutiveMistakes);

  return {
    decision,
    passed,
    citations,
    payDelta,
    inspectorMood,
    summary,
  };
}

/**
 * Evaluates a player's manual Pot or Chute judgment against the active shift directive.
 */
export function evaluateTuberJudgment(
  tuber: TuberState,
  decision: JudgmentDecision,
  directive: DirectiveSet,
  context: JudgmentContext = {},
): TuberJudgment {
  return evaluateInspection(tuber.variety, summarizeTuber(tuber), decision, directive, context);
}
