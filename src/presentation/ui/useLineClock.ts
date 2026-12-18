import { useEffect, useRef } from 'preact/hooks';

/** The shift clock is advanced at most this often, so the desk isn't redrawn every frame. */
const TICK_SECONDS = 0.1;
/** A frame that took longer than this (a stall, a backgrounded tab) only counts this much. */
const MAX_FRAME_SECONDS = 0.25;

/** How long a quiet moment may be put off before the prepared work runs anyway. */
const IDLE_TIMEOUT_MS = 400;
/** Without idle callbacks (Safari), the work waits this long so it doesn't land on every tick. */
const IDLE_FALLBACK_MS = 300;

/** The browser's idle callback where it has one, else a plain timer. */
function whenIdle(work: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') {
    const handle = window.requestIdleCallback(work, { timeout: IDLE_TIMEOUT_MS });
    return () => {
      window.cancelIdleCallback(handle);
    };
  }
  const handle = window.setTimeout(work, IDLE_FALLBACK_MS);
  return () => {
    window.clearTimeout(handle);
  };
}

/**
 * Runs the line shift's clock on real time while `running` is true. The clock stops while the
 * page is hidden, and a long stall counts as a short one, so nothing happens behind the player's
 * back. After a tick, `onIdle` gets the next quiet moment to do slow work ahead of time.
 */
export function useLineClock(
  running: boolean,
  onTick: (seconds: number) => void,
  onIdle: () => void,
): void {
  const onTickRef = useRef(onTick);
  onTickRef.current = onTick;
  const onIdleRef = useRef(onIdle);
  onIdleRef.current = onIdle;

  useEffect(() => {
    if (!running) {
      return undefined;
    }
    let frame = 0;
    let last: number | null = null;
    let pending = 0;
    let cancelIdle: (() => void) | null = null;
    const step = (now: number): void => {
      if (last !== null && document.visibilityState === 'visible') {
        pending += Math.min(MAX_FRAME_SECONDS, (now - last) / 1000);
      }
      last = now;
      if (pending >= TICK_SECONDS) {
        const seconds = pending;
        pending = 0;
        onTickRef.current(seconds);
        cancelIdle ??= whenIdle(() => {
          cancelIdle = null;
          onIdleRef.current();
        });
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      cancelIdle?.();
    };
  }, [running]);
}
