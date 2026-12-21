import { describe, expect, it } from 'vitest';
import {
  allocateSideArrays,
  DEFECT_KIND,
  type TuberSideBuffer,
  type TuberState,
} from '../potato/tuberBuffer';
import type { VarietyId } from '../potato/variety';
import { getDayDirective, isConscriptionAfter } from './directives';
import { evaluateTuberJudgment } from './grading';

function buildControlledSide(
  size: number,
  options: {
    readonly remainingDirtCells?: number;
    readonly remainingSkinCells?: number;
    readonly exposedEyes?: number;
    readonly exposedBruises?: number;
    readonly solanineCells?: number;
    readonly fleshLostRatio?: number;
  } = {},
): TuberSideBuffer {
  const arrays = allocateSideArrays(size);
  const total = size * size;
  const heightPerCell = 100;
  const lostHeight = Math.round(heightPerCell * (options.fleshLostRatio ?? 0));

  for (let i = 0; i < total; i += 1) {
    arrays.initialHeight[i] = heightPerCell;
    arrays.height[i] = Math.max(1, heightPerCell - lostHeight);
  }

  const dirtCount = options.remainingDirtCells ?? 0;
  for (let i = 0; i < dirtCount; i += 1) {
    arrays.dirtDepth[total - 1 - i] = 10;
  }

  const skinCount = options.remainingSkinCells ?? 0;
  for (let i = 0; i < skinCount; i += 1) {
    arrays.skinDepth[total - 1 - i] = 15;
  }

  let cursor = 0;
  for (let i = 0; i < (options.exposedEyes ?? 0); i += 1) {
    arrays.defectKind[cursor] = DEFECT_KIND.Eye;
    arrays.defectDepth[cursor] = 20;
    cursor += 1;
  }
  if (cursor > 0) {
    cursor = Math.max(cursor, size * 2);
  }
  for (let i = 0; i < (options.exposedBruises ?? 0); i += 1) {
    arrays.defectKind[cursor] = DEFECT_KIND.Bruise;
    arrays.defectDepth[cursor] = 15;
    cursor += 1;
  }
  const solanineCount = options.solanineCells ?? 0;
  for (let i = 0; i < solanineCount; i += 1) {
    arrays.defectKind[cursor] = DEFECT_KIND.SolanineGreen;
    arrays.defectDepth[cursor] = 12;
    cursor += 1;
  }

  return {
    size,
    ...arrays,
    initialDirtCells: Math.max(dirtCount, 10),
    initialSkinCells: total,
    initialFleshMass: total * heightPerCell,
    initialSolanineCells: solanineCount,
  };
}

function buildControlledTuber(
  variety: VarietyId,
  frontOptions: Parameters<typeof buildControlledSide>[1] = {},
  backOptions: Parameters<typeof buildControlledSide>[1] = {},
): TuberState {
  return {
    seed: 1,
    variety,
    activeSide: 'front',
    sides: {
      front: buildControlledSide(10, frontOptions),
      back: buildControlledSide(10, backOptions),
    },
  };
}

describe('directives and grading', () => {
  it('escalates inspectors, quotas, tools, and waste rules across Days 1 to 3', () => {
    const day1 = getDayDirective(1);
    const day2 = getDayDirective(2);
    const day3 = getDayDirective(3);

    expect(day1.inspector).toBe('babushka');
    expect(day1.unlockedTools).toEqual(['paring_knife']);
    expect(day1.enforceSolanineBan).toBe(false);
    expect(day1.maxFleshWasteRatio).toBeNull();

    expect(day2.inspector).toBe('ministry');
    expect(day2.quotaTarget).toBeGreaterThan(day1.quotaTarget);
    // The Y-peeler comes from the requisition desk, not from a directive.
    expect(day2.unlockedTools).toEqual(['paring_knife']);
    expect(day2.enforceSolanineBan).toBe(true);

    expect(day3.inspector).toBe('ministry');
    expect(day3.quotaTarget).toBeGreaterThan(day2.quotaTarget);
    expect(day3.maxFleshWasteRatio).not.toBeNull();
  });

  it('keeps the kitchen to three potatoes and drafts the player only after it', () => {
    expect(getDayDirective(1).quotaTarget).toBe(3);
    expect(getDayDirective(2).quotaTarget).toBe(10);
    expect(getDayDirective(3).quotaTarget).toBe(14);
    expect(isConscriptionAfter(1)).toBe(true);
    expect(isConscriptionAfter(2)).toBe(false);
    expect(isConscriptionAfter(3)).toBe(false);
  });

  it('raises line shift quotas to a cap and tightens the rules on later days', () => {
    const quotas = [6, 7, 8, 13, 23, 24, 40].map((day) => getDayDirective(day).quotaTarget);
    expect(quotas).toEqual([24, 27, 30, 45, 75, 75, 75]);
    expect(getDayDirective(7).code).toBe('strict_audit');
    const exportGrade = getDayDirective(8);
    const plan = getDayDirective(11);
    expect(exportGrade.code).toBe('export_grade');
    expect(plan.code).toBe('five_year_plan');
    expect(getDayDirective(40).code).toBe('five_year_plan');
    expect(exportGrade.maxFleshWasteRatio).toBeLessThan(getDayDirective(7).maxFleshWasteRatio ?? 1);
    expect(plan.maxFleshWasteRatio).toBeLessThan(exportGrade.maxFleshWasteRatio ?? 1);
    expect(plan.payPerCleanTuber).toBeGreaterThan(exportGrade.payPerCleanTuber);
  });

  it('passes clean tubers in the pot and shifts mood to approving on streaks', () => {
    const day1 = getDayDirective(1);
    const cleanTuber = buildControlledTuber('young_yellow');

    const first = evaluateTuberJudgment(cleanTuber, 'pot', day1);
    expect(first.passed).toBe(true);
    expect(first.citations).toEqual([]);
    expect(first.payDelta).toBe(day1.payPerCleanTuber);
    expect(first.inspectorMood).toBe('unimpressed');

    const second = evaluateTuberJudgment(cleanTuber, 'pot', day1, { priorConsecutivePasses: 1 });
    expect(second.passed).toBe(true);
    expect(second.inspectorMood).toBe('approving');
  });

  it('cites unpeeled skin, remaining dirt, and missed eye spots when approved to pot', () => {
    const day1 = getDayDirective(1);
    const sloppyTuber = buildControlledTuber(
      'russet',
      {
        remainingDirtCells: 4,
        remainingSkinCells: 40,
        exposedEyes: 6,
      },
      {
        exposedEyes: 6,
      },
    );

    const judgment = evaluateTuberJudgment(sloppyTuber, 'pot', day1);
    expect(judgment.passed).toBe(false);
    expect(judgment.payDelta).toBeLessThan(0);
    expect(judgment.inspectorMood).toBe('furious');
    expect(judgment.citations.map((c) => c.code)).toEqual([
      'dirty_tuber',
      'unpeeled_skin',
      'missed_eyes',
    ]);
  });

  it('ignores sub-5-cell stray rim crumbs while citing real connected defect spots', () => {
    const day3 = getDayDirective(3);
    const crumbTuber = buildControlledTuber('russet', {
      exposedEyes: 4,
      exposedBruises: 4,
    });

    const crumbJudgment = evaluateTuberJudgment(crumbTuber, 'pot', day3);
    expect(crumbJudgment.summary.exposedEyeSpots).toBe(0);
    expect(crumbJudgment.summary.exposedBruiseSpots).toBe(0);
    expect(crumbJudgment.passed).toBe(true);

    const spotTuber = buildControlledTuber(
      'russet',
      { exposedEyes: 6, exposedBruises: 6 },
      { exposedEyes: 5 },
    );
    const spotJudgment = evaluateTuberJudgment(spotTuber, 'pot', day3);
    expect(spotJudgment.passed).toBe(false);
    expect(spotJudgment.summary.exposedEyeSpots).toBe(2);
    expect(spotJudgment.summary.exposedBruiseSpots).toBe(1);
    expect(spotJudgment.citations).toEqual([
      {
        code: 'missed_eyes',
        actual: 2,
        limit: 0,
        penalty: day3.penaltyPerCitation,
      },
      {
        code: 'missed_bruise',
        actual: 1,
        limit: 0,
        penalty: day3.penaltyPerCitation,
      },
    ]);
  });

  it('enforces green solanine contraband on Day 2 (pot fails, chute passes)', () => {
    const day2 = getDayDirective(2);
    const contraband = buildControlledTuber('green_contraband', { solanineCells: 8 });

    const approvedWrong = evaluateTuberJudgment(contraband, 'pot', day2);
    expect(approvedWrong.passed).toBe(false);
    expect(approvedWrong.inspectorMood).toBe('furious');
    expect(approvedWrong.citations.some((c) => c.code === 'solanine_contraband')).toBe(true);

    const rejectedRight = evaluateTuberJudgment(contraband, 'chute', day2, {
      priorConsecutivePasses: 1,
    });
    expect(rejectedRight.passed).toBe(true);
    expect(rejectedRight.citations).toEqual([]);
    expect(rejectedRight.payDelta).toBe(day2.payPerCleanTuber);
  });

  it('cites false rejects on clean non-contraband tubers', () => {
    const day2 = getDayDirective(2);
    const cleanTuber = buildControlledTuber('russet');

    const falseReject = evaluateTuberJudgment(cleanTuber, 'chute', day2);
    expect(falseReject.passed).toBe(false);
    expect(falseReject.inspectorMood).toBe('suspicious');
    expect(falseReject.citations.map((c) => c.code)).toEqual(['false_reject']);
  });

  it('enforces the Day 3 flesh-waste cap in both pot and chute', () => {
    const day3 = getDayDirective(3);
    const butcheredTuber = buildControlledTuber(
      'russet',
      { fleshLostRatio: 0.35 },
      { fleshLostRatio: 0.35 },
    );

    const potWaste = evaluateTuberJudgment(butcheredTuber, 'pot', day3);
    expect(potWaste.passed).toBe(false);
    expect(potWaste.citations.map((c) => c.code)).toEqual(['excessive_flesh_waste']);

    const chuteWaste = evaluateTuberJudgment(butcheredTuber, 'chute', day3);
    expect(chuteWaste.passed).toBe(false);
    expect(chuteWaste.citations.map((c) => c.code)).toEqual(['excessive_flesh_waste']);
  });
});
