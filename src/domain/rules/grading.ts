import type { TuberState } from '../potato/tuberBuffer';
import { summarizeTuber, type TuberSummary } from '../potato/tuberMetrics';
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
  tuber: TuberState,
  summary: TuberSummary,
  directive: DirectiveSet,
): boolean {
  if (!directive.enforceSolanineBan) {
    return false;
  }
  return tuber.variety === 'green_contraband' || summary.initialSolanineCells > 0;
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
  tuber: TuberState,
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
    (tuber.variety === 'green_contraband' || summary.remainingSolanineCells > 0)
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
  tuber: TuberState,
  summary: TuberSummary,
  directive: DirectiveSet,
): CitationDetail[] {
  if (isGenuineContraband(tuber, summary, directive)) {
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
 * Evaluates a player's manual Pot or Chute judgment against the active shift directive.
 */
export function evaluateTuberJudgment(
  tuber: TuberState,
  decision: JudgmentDecision,
  directive: DirectiveSet,
  context: JudgmentContext = {},
): TuberJudgment {
  const {
    priorConsecutivePasses = 0,
    priorConsecutiveMistakes = 0,
    payBonusPerCleanTuber = 0,
  } = context;
  const summary = summarizeTuber(tuber);
  const citations =
    decision === 'pot'
      ? evaluatePotDecision(tuber, summary, directive)
      : evaluateChuteDecision(tuber, summary, directive);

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
