import { describe, expect, it } from 'vitest';
import {
  allocateSideArrays,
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
  it('strips dirt before skin and skin before flesh', () => {
    const side = createSyntheticSide(64, {
      initialHeight: 150,
      dirtDepth: 22,
      skinDepth: 20,
    });
    const tuber = createSyntheticTuber(side);
    const centerIdx = 32 * 64 + 32;

    const firstPass = applyToolStroke(tuber, {
      tool: 'paring_knife',
      fromX: 0.5,
      fromY: 0.5,
      toX: 0.5,
      toY: 0.5,
      speedNormalized: 0,
    });

    expect(firstPass.dirtRemoved).toBeGreaterThan(0);
    expect(side.dirtDepth[centerIdx]).toBe(4);
    expect(side.skinDepth[centerIdx]).toBe(20);
    expect(side.height[centerIdx]).toBe(150);

    applyToolStroke(tuber, {
      tool: 'paring_knife',
      fromX: 0.5,
      fromY: 0.5,
      toX: 0.5,
      toY: 0.5,
      speedNormalized: 0,
    });

    expect(side.dirtDepth[centerIdx]).toBe(0);
    expect(side.skinDepth[centerIdx]).toBe(6);
    expect(side.height[centerIdx]).toBe(150);

    applyToolStroke(tuber, {
      tool: 'paring_knife',
      fromX: 0.5,
      fromY: 0.5,
      toX: 0.5,
      toY: 0.5,
      speedNormalized: 0,
    });

    expect(side.skinDepth[centerIdx]).toBe(0);
    expect(side.height[centerIdx]).toBeLessThan(150);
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

    for (let pass = 0; pass < 8; pass += 1) {
      applyToolStroke(tuber, {
        tool: 'bourgeois_peeler',
        fromX: 0.45,
        fromY: 0.5,
        toX: 0.55,
        toY: 0.5,
        speedNormalized: 0.5,
      });
    }

    const afterPeeler = summarizeTuberSide(side);
    expect(afterPeeler.hiddenDefectCells).toBe(0);
    expect(afterPeeler.exposedEyeCells).toBe(1);
    expect(afterPeeler.fleshWasteRatio).toBeLessThan(0.05);

    const knifeResult = applyToolStroke(tuber, {
      tool: 'paring_knife',
      fromX: 0.5,
      fromY: 0.5,
      toX: 0.5,
      toY: 0.5,
      speedNormalized: 0.8,
    });

    expect(knifeResult.defectsClearedCells).toBe(1);
    expect(summarizeTuberSide(side).exposedEyeCells).toBe(0);
  });

  it('causes heavy flesh waste on fast or repeated paring knife strokes unlike the Y-peeler', () => {
    const knifeTuber = generateTuber('russet', 77, 64);
    const peelerTuber = generateTuber('russet', 77, 64);

    for (let pass = 0; pass < 6; pass += 1) {
      applyToolStroke(knifeTuber, {
        tool: 'paring_knife',
        fromX: 0.25,
        fromY: 0.5,
        toX: 0.75,
        toY: 0.5,
        speedNormalized: 1,
      });
      applyToolStroke(peelerTuber, {
        tool: 'bourgeois_peeler',
        fromX: 0.25,
        fromY: 0.5,
        toX: 0.75,
        toY: 0.5,
        speedNormalized: 1,
      });
    }

    const knifeSummary = summarizeTuber(knifeTuber);
    const peelerSummary = summarizeTuber(peelerTuber);

    expect(knifeSummary.fleshWasteRatio).toBeGreaterThan(peelerSummary.fleshWasteRatio * 3);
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
    });
    expect(side.skinDepth[centerIdx]).toBeGreaterThan(0);

    applyToolStroke(tuber, {
      tool: 'bourgeois_peeler',
      fromX: 0.5,
      fromY: 0.5,
      toX: 0.5,
      toY: 0.5,
      speedNormalized: 0.5,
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
    });

    const afterBack = summarizeTuber(flipped);
    expect(afterBack.back.skinRemainingRatio).toBeLessThan(1);
  });
});
