import { describe, expect, it } from 'vitest';
import { generateTuber } from '../potato/tuberGenerator';
import { getDayDirective } from '../rules/directives';
import { prepareUpcomingTubers, spawnNextTuber, spawnTuberOfVariety } from './tuberSpawner';

describe('tuber spawner', () => {
  it('hands out the same potato for a seed every time, each caller its own copy', () => {
    const first = spawnTuberOfVariety('russet', 4242);
    first.sides.front.skinDepth.fill(0);
    first.sides.back.height.fill(1);
    const second = spawnTuberOfVariety('russet', 4242);
    const fresh = generateTuber('russet', 4242);
    expect(second.sides.front.skinDepth).toEqual(fresh.sides.front.skinDepth);
    expect(second.sides.back.height).toEqual(fresh.sides.back.height);
    expect(second.sides.front.skinDepth).not.toBe(first.sides.front.skinDepth);
  });

  it('prepares the coming potatoes without changing what the sack gives', () => {
    const directive = getDayDirective(7);
    prepareUpcomingTubers(31, 7, 5, directive);
    const prepared = spawnNextTuber(31, 7, 6, directive);
    const fresh = generateTuber(prepared.variety, prepared.seed);
    expect(prepared.sides.front.dirtDepth).toEqual(fresh.sides.front.dirtDepth);
    expect(prepared.sides.back.defectKind).toEqual(fresh.sides.back.defectKind);
  });
});
