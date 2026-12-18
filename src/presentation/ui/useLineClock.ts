import { useEffect, useRef } from 'preact/hooks';

/** The shift clock is advanced at most this often, so the desk isn't redrawn every frame. */
const TICK_SECONDS = 0.1;
/** A frame that took longer than this (a stall, a backgrounded tab) only counts this much. */
const MAX_FRAME_SECONDS = 0.25;

/**
 * Runs the line shift's clock on real time while `running` is true. The clock stops while the
 * page is hidden, and a long stall counts as a short one, so nothing happens behind the player's
 * back.
 */
export function useLineClock(running: boolean, onTick: (seconds: number) => void): void {
  const onTickRef = useRef(onTick);
  onTickRef.current = onTick;

  useEffect(() => {
    if (!running) {
      return undefined;
    }
    let frame = 0;
    let last: number | null = null;
    let pending = 0;
    const step = (now: number): void => {
      if (last !== null && document.visibilityState === 'visible') {
        pending += Math.min(MAX_FRAME_SECONDS, (now - last) / 1000);
      }
      last = now;
      if (pending >= TICK_SECONDS) {
        const seconds = pending;
        pending = 0;
        onTickRef.current(seconds);
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [running]);
}
