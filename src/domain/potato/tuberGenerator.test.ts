import { describe, expect, it } from 'vitest';
import { flipTuber } from './tuberBuffer';
import { generateTuber } from './tuberGenerator';
import { summarizeTuber } from './tuberMetrics';

describe('generateTuber', () => {
  it('generates identical front and back buffers for the same seed and variety', () => {
    const first = generateTuber('russet', 1337, 64);
    const second = generateTuber('russet', 1337, 64);

    expect(first.sides.front.initialHeight).toEqual(second.sides.front.initialHeight);
    expect(first.sides.front.skinDepth).toEqual(second.sides.front.skinDepth);
    expect(first.sides.front.dirtDepth).toEqual(second.sides.front.dirtDepth);
    expect(first.sides.front.defectKind).toEqual(second.sides.front.defectKind);
    expect(first.sides.back.defectDepth).toEqual(second.sides.back.defectDepth);
    expect(first.sides.front.surfaceNoise).toEqual(second.sides.front.surfaceNoise);
  });

  it('mirrors the 3D silhouette across front and back faces', () => {
    const size = 64;
    const tuber = generateTuber('sprouted', 99, size);
    const { front, back } = tuber.sides;

    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        const frontHeight = front.initialHeight[y * size + x];
        const mirroredBackHeight = back.initialHeight[y * size + (size - 1 - x)];
        expect(frontHeight).toBe(mirroredBackHeight);
      }
    }
  });

  it('conceals all defects beneath intact skin on generation', () => {
    const sprouted = generateTuber('sprouted', 42, 64);
    const sproutedSummary = summarizeTuber(sprouted);
    expect(sproutedSummary.exposedDefectCells).toBe(0);
    expect(sproutedSummary.hiddenDefectCells).toBeGreaterThan(0);

    const contraband = generateTuber('green_contraband', 42, 64);
    const contrabandSummary = summarizeTuber(contraband);
    expect(contrabandSummary.exposedSolanineCells).toBe(0);
    expect(contrabandSummary.initialSolanineCells).toBeGreaterThan(0);
    expect(contrabandSummary.remainingSolanineCells).toBe(contrabandSummary.initialSolanineCells);
  });

  it('distinguishes variety skin thickness and dirt coverage', () => {
    const young = generateTuber('young_yellow', 55, 64);
    const russet = generateTuber('russet', 55, 64);
    const redImport = generateTuber('red_import', 55, 64);

    const youngCenter = young.sides.front.skinDepth[32 * 64 + 32] ?? 0;
    const redCenter = redImport.sides.front.skinDepth[32 * 64 + 32] ?? 0;
    expect(redCenter).toBeGreaterThan(youngCenter * 2);

    expect(russet.sides.front.initialDirtCells).toBeGreaterThan(
      young.sides.front.initialDirtCells,
    );
  });

  it('flips active side cleanly', () => {
    const frontTuber = generateTuber('russet', 12, 64);
    expect(frontTuber.activeSide).toBe('front');

    const backTuber = flipTuber(frontTuber);
    expect(backTuber.activeSide).toBe('back');
    expect(flipTuber(backTuber).activeSide).toBe('front');
  });
});
