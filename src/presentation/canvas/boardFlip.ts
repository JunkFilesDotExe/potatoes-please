import type { TuberSide } from '../../domain/potato/tuberBuffer';
import { prefersReducedMotion } from './boardPickup';

/** What the board last drew: which potato, which side up, and which edit of it. */
export interface TuberIdentity {
  readonly seed: number;
  readonly side: TuberSide;
  readonly revision: number;
}

/** The potato turning over on the board, squashed to nothing and back. */
export interface FlipAnimation {
  readonly fromSide: TuberSide;
  readonly toSide: TuberSide;
  readonly startMs: number;
  readonly durationMs: number;
}

const FLIP_DURATION_MS = 220;

/** Starts a flip now; with reduced motion it completes on the next frame. */
export function startFlip(fromSide: TuberSide, toSide: TuberSide): FlipAnimation {
  return {
    fromSide,
    toSide,
    startMs: performance.now(),
    durationMs: prefersReducedMotion() ? 0 : FLIP_DURATION_MS,
  };
}
