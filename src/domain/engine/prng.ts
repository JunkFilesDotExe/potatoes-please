/**
 * Creates a deterministic pseudo-random generator in [0, 1) using Mulberry32.
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;

  return (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Returns a deterministic integer in [minInclusive, maxExclusive).
 */
export function nextSeededInt(
  rng: () => number,
  minInclusive: number,
  maxExclusive: number,
): number {
  const span = maxExclusive - minInclusive;
  if (span <= 0) {
    throw new RangeError('maxExclusive must be greater than minInclusive');
  }
  return minInclusive + Math.floor(rng() * span);
}
