import { describe, expect, it } from 'vitest';
import {
  allocateSideArrays,
  computeCoreHeightFloor,
  DEFECT_KIND,
  flipTuber,
  type TuberSideBuffer,
  type TuberState,
} from '../potato/tuberBuffer';
import { generateTuber } from '../potato/tuberGenerator';
import { summarizeTuber, summarizeTuberSide } from '../potato/tuberMetrics';
import { applyToolStroke } from './peelTool';

function createSyntheticSide(
  size: number,
  options: {
    readonly initialHeight: number;
    readonly dirtDepth: number;
    readonly skinDepth: number;
    readonly defectKind?: (typeof DEFECT_KIND)[keyof typeof DEFECT_KIND];
    readonly defectDepth?: number;
  },
): TuberSideBuffer {
  const arrays = allocateSideArrays(size);
  let initialDirtCells = 0;
  let initialSkinCells = 0;
  let initialFleshMass = 0;
  let initialSolanineCells = 0;

  for (let i = 0; i < size * size; i += 1) {
    arrays.initialHeight[i] = options.initialHeight;
    arrays.height[i] = options.initialHeight;
    arrays.dirtDepth[i] = options.dirtDepth;
    arrays.skinDepth[i] = options.skinDepth;
    initialSkinCells += 1;
    initialFleshMass += options.initialHeight;
    if (options.dirtDepth > 0) {
      initialDirtCells += 1;
    }
  }

  const centerIdx = Math.floor(size / 2) * size + Math.floor(size / 2);
  if (options.defectKind !== undefined && options.defectDepth !== undefined) {
    arrays.defectKind[centerIdx] = options.defectKind;
    arrays.defectDepth[centerIdx] = options.defectDepth;
    if (options.defectKind === DEFECT_KIND.SolanineGreen) {
      initialSolanineCells = 1;
    }
  }

  return {
    size,
    ...arrays,
    initialDirtCells,
    initialSkinCells,
    initialFleshMass,
    initialSolanineCells,
  };
}

function createSyntheticTuber(front: TuberSideBuffer, back?: TuberSideBuffer): TuberState {
  return {
    seed: 1,
    variety: 'russet',
    activeSide: 'front',
    sides: {
      front,
      back: back ?? createSyntheticSide(front.size, { initialHeight: 160, dirtDepth: 0, skinDepth: 20 }),
    },
  };
}

describe('applyToolStroke', () => {
  it('strips dirt before skin and stops cleanly at the skin-flesh boundary on normal strokes', () => {
    const side = createSyntheticSide(64, { initialHeight: 150, dirtDepth: 22, skinDepth: 20 });
    const tuber = createSyntheticTuber(side);
    const centerIdx = 32 * 64 + 32;
    const stroke = { tool: 'paring_knife', fromX: 0.5, fromY: 0.5, toX: 0.5, toY: 0.5, speedNormalized: 0.2 } as const;

    const firstPass = applyToolStroke(tuber, stroke);
    expect(firstPass.dirtRemoved).toBeGreaterThan(0);
    expect(side.dirtDepth[centerIdx]).toBe(0);
    expect(side.skinDepth[centerIdx]).toBeGreaterThan(0);
    expect(side.skinDepth[centerIdx]).toBeLessThan(20);
    expect(side.height[centerIdx]).toBe(150);

    applyToolStroke(tuber, stroke);
    expect(side.skinDepth[centerIdx]).toBe(0);
    expect(side.height[centerIdx]).toBe(150);

    applyToolStroke(tuber, stroke);
    expect(side.height[centerIdx]).toBeLessThan(150);
    expect(side.height[centerIdx]).toBeGreaterThanOrEqual(145);
  });

  it('prevents overlapping move ticks inside one drag from compounding flesh damage', () => {
    const singleLongSwipe = generateTuber('young_yellow', 33, 64);
    const denseMoveSwipe = generateTuber('young_yellow', 33, 64);

    applyToolStroke(singleLongSwipe, {
      tool: 'paring_knife',
      fromX: 0.2,
      fromY: 0.5,
      toX: 0.8,
      toY: 0.5,
      speedNormalized: 0.4,
      dragId: 1,
    });

    const segments = 24;
    for (let i = 0; i < segments; i += 1) {
      const fromX = 0.2 + (0.6 * i) / segments;
      const toX = 0.2 + (0.6 * (i + 1)) / segments;
      applyToolStroke(denseMoveSwipe, {
        tool: 'paring_knife',
        fromX,
        fromY: 0.5,
        toX,
        toY: 0.5,
        speedNormalized: 0.4,
        dragId: 1,
      });
    }

    const singleSummary = summarizeTuber(singleLongSwipe);
    const denseSummary = summarizeTuber(denseMoveSwipe);
    expect(singleSummary.front.skinRemainingRatio).toBeLessThan(0.9);
    expect(singleSummary.front.skinRemainingRatio).toBeGreaterThan(0.75);
    expect(singleSummary.fleshWasteRatio).toBe(0);
    expect(denseSummary.fleshWasteRatio).toBe(0);
    expect(Math.abs(denseSummary.front.skinRemainingRatio - singleSummary.front.skinRemainingRatio)).toBeLessThan(0.03);
  });

  it('never severs a tuber in half even under extreme repeated knife scrubbing', () => {
    const tuber = generateTuber('young_yellow', 77, 64);

    for (let drag = 1; drag <= 30; drag += 1) {
      applyToolStroke(tuber, {
        tool: 'paring_knife',
        fromX: 0.2,
        fromY: 0.5,
        toX: 0.8,
        toY: 0.5,
        speedNormalized: 1,
        dragId: drag,
      });
    }

    const front = tuber.sides.front;
    const centerIdx = 32 * 64 + 32;
    const centerStart = front.initialHeight[centerIdx] ?? 0;
    expect(centerStart).toBeGreaterThan(0);
    expect(front.height[centerIdx]).toBe(computeCoreHeightFloor(centerStart));

    for (let i = 0; i < front.initialHeight.length; i += 1) {
      const start = front.initialHeight[i] ?? 0;
      if (start > 0) {
        expect(front.height[i]).toBeGreaterThanOrEqual(computeCoreHeightFloor(start));
      }
    }

    const summary = summarizeTuber(tuber);
    expect(summary.fleshWasteRatio).toBeGreaterThan(0.05);
  });

  it('exposes buried eyes with the Y-peeler but requires the paring knife to dig them out', () => {
    const side = createSyntheticSide(64, {
      initialHeight: 160,
      dirtDepth: 0,
      skinDepth: 20,
      defectKind: DEFECT_KIND.Eye,
      defectDepth: 34,
    });
    const tuber = createSyntheticTuber(side);

    expect(summarizeTuberSide(side).hiddenDefectCells).toBe(1);
    expect(summarizeTuberSide(side).exposedEyeCells).toBe(0);

    for (let pass = 1; pass <= 8; pass += 1) {
      applyToolStroke(tuber, {
        tool: 'bourgeois_peeler',
        fromX: 0.45,
        fromY: 0.5,
        toX: 0.55,
        toY: 0.5,
        speedNormalized: 0.5,
        dragId: pass,
      });
    }

    const afterPeeler = summarizeTuberSide(side);
    expect(afterPeeler.hiddenDefectCells).toBe(0);
    expect(afterPeeler.exposedEyeCells).toBe(1);
    expect(afterPeeler.fleshWasteRatio).toBeLessThan(0.05);

    for (let scoop = 9; scoop <= 10; scoop += 1) {
      applyToolStroke(tuber, {
        tool: 'paring_knife',
        fromX: 0.5,
        fromY: 0.5,
        toX: 0.5,
        toY: 0.5,
        speedNormalized: 0.6,
        dragId: scoop,
      });
    }

    expect(summarizeTuberSide(side).exposedEyeCells).toBe(0);
  });

  it('snaps shallow defect remnants (depth <= 4) cleanly to zero when scooped', () => {
    const side = createSyntheticSide(64, {
      initialHeight: 160,
      dirtDepth: 0,
      skinDepth: 0,
      defectKind: DEFECT_KIND.Eye,
      defectDepth: 20,
    });
    const tuber = createSyntheticTuber(side);
    const centerIdx = 32 * 64 + 32;

    const result = applyToolStroke(tuber, {
      tool: 'paring_knife',
      fromX: 0.5,
      fromY: 0.5,
      toX: 0.5,
      toY: 0.5,
      speedNormalized: 0.1,
      dragId: 1,
    });

    expect(result.defectsClearedCells).toBe(1);
    expect(side.defectDepth[centerIdx]).toBe(0);
    expect(side.defectKind[centerIdx]).toBe(DEFECT_KIND.None);
  });

  it('causes noticeably higher flesh waste on fast repeated knife slashes than the Y-peeler', () => {
    const knifeTuber = generateTuber('russet', 77, 64);
    const peelerTuber = generateTuber('russet', 77, 64);

    for (let pass = 1; pass <= 8; pass += 1) {
      applyToolStroke(knifeTuber, {
        tool: 'paring_knife',
        fromX: 0.25,
        fromY: 0.5,
        toX: 0.75,
        toY: 0.5,
        speedNormalized: 1,
        dragId: pass,
      });
      applyToolStroke(peelerTuber, {
        tool: 'bourgeois_peeler',
        fromX: 0.25,
        fromY: 0.5,
        toX: 0.75,
        toY: 0.5,
        speedNormalized: 1,
        dragId: pass,
      });
    }

    const knifeSummary = summarizeTuber(knifeTuber);
    const peelerSummary = summarizeTuber(peelerTuber);

    expect(knifeSummary.fleshWasteRatio).toBeGreaterThan(peelerSummary.fleshWasteRatio * 2);
    expect(peelerSummary.skinRemainingRatio).toBeLessThan(1);
  });

  it('requires multiple Y-peeler passes on double-layer red imports', () => {
    const side = createSyntheticSide(64, {
      initialHeight: 160,
      dirtDepth: 0,
      skinDepth: 40,
    });
    const tuber = createSyntheticTuber(side);
    const centerIdx = 32 * 64 + 32;

    applyToolStroke(tuber, {
      tool: 'bourgeois_peeler',
      fromX: 0.5,
      fromY: 0.5,
      toX: 0.5,
      toY: 0.5,
      speedNormalized: 0.5,
      dragId: 1,
    });
    expect(side.skinDepth[centerIdx]).toBeGreaterThan(0);

    applyToolStroke(tuber, {
      tool: 'bourgeois_peeler',
      fromX: 0.5,
      fromY: 0.5,
      toX: 0.5,
      toY: 0.5,
      speedNormalized: 0.5,
      dragId: 2,
    });
    expect(side.skinDepth[centerIdx]).toBe(0);
  });

  it('applies strokes strictly to the active side', () => {
    const tuber = generateTuber('young_yellow', 21, 64);

    applyToolStroke(tuber, {
      tool: 'bourgeois_peeler',
      fromX: 0.3,
      fromY: 0.5,
      toX: 0.7,
      toY: 0.5,
      speedNormalized: 0.3,
      dragId: 1,
    });

    const afterFront = summarizeTuber(tuber);
    expect(afterFront.front.skinRemainingRatio).toBeLessThan(1);
    expect(afterFront.back.skinRemainingRatio).toBe(1);

    const flipped = flipTuber(tuber);
    applyToolStroke(flipped, {
      tool: 'bourgeois_peeler',
      fromX: 0.3,
      fromY: 0.5,
      toX: 0.7,
      toY: 0.5,
      speedNormalized: 0.3,
      dragId: 2,
    });

    const afterBack = summarizeTuber(flipped);
    expect(afterBack.back.skinRemainingRatio).toBeLessThan(1);
  });
});
