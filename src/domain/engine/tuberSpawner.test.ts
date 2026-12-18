import { describe, expect, it, vi } from 'vitest';
import * as generator from '../potato/tuberGenerator';
import { getDayDirective } from '../rules/directives';
import { prepareUpcomingTubers, spawnNextTuber, spawnTuberOfVariety } from './tuberSpawner';

vi.mock('../potato/tuberGenerator', async (importOriginal) => {
  const actual = await importOriginal<typeof generator>();
  return { ...actual, generateTuber: vi.fn(actual.generateTuber) };
});

const generate = vi.mocked(generator.generateTuber);

describe('tuber spawner', () => {
  it('hands out the same potato for a seed every time, each caller its own copy', () => {
    const first = spawnTuberOfVariety('russet', 4242);
    first.sides.front.skinDepth.fill(0);
    first.sides.back.height.fill(1);
    const second = spawnTuberOfVariety('russet', 4242);
    const fresh = generator.generateTuber('russet', 4242);
    expect(second.sides.front.skinDepth).toEqual(fresh.sides.front.skinDepth);
    expect(second.sides.back.height).toEqual(fresh.sides.back.height);
    expect(second.sides.front.skinDepth).not.toBe(first.sides.front.skinDepth);
  });

  it('makes the coming potatoes ahead, so the sack gives them without making them again', () => {
    const directive = getDayDirective(7);
    prepareUpcomingTubers(31, 7, 5, directive);
    generate.mockClear();
    const prepared = spawnNextTuber(31, 7, 6, directive);
    expect(generate).not.toHaveBeenCalled();
    const fresh = generator.generateTuber(prepared.variety, prepared.seed);
    expect(prepared.sides.front.dirtDepth).toEqual(fresh.sides.front.dirtDepth);
    expect(prepared.sides.back.defectKind).toEqual(fresh.sides.back.defectKind);
  });
});
