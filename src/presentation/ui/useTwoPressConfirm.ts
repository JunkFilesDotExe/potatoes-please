import { useEffect, useRef, useState } from 'preact/hooks';
import { startOverStep } from './startOverPress';

/** How long an armed button waits for its second press before it settles back. */
const CONFIRM_WINDOW_MS = 4000;

export interface TwoPressConfirm {
  /** True between the first press and the second, or until the window runs out. */
  readonly confirming: boolean;
  readonly onClick: (event: MouseEvent) => void;
  readonly onKeyDown: (event: KeyboardEvent) => void;
  /** Disarms the button, for when what it sits in closes. */
  readonly reset: () => void;
}

/**
 * A button that ends a career: the first press arms it, a deliberate second press (not the tail
 * of a double-click, a quick double tap or a held Enter) runs `action`.
 */
export function useTwoPressConfirm(action: () => void): TwoPressConfirm {
  const [confirming, setConfirming] = useState(false);
  const armedAtRef = useRef<number | null>(null);

  useEffect(() => {
    if (!confirming) {
      armedAtRef.current = null;
      return undefined;
    }
    const calm = window.setTimeout(() => {
      setConfirming(false);
    }, CONFIRM_WINDOW_MS);
    return () => {
      window.clearTimeout(calm);
    };
  }, [confirming]);

  return {
    confirming,
    onClick: (event) => {
      const step = startOverStep(armedAtRef.current, event.timeStamp);
      if (step === 'arm') {
        armedAtRef.current = event.timeStamp;
        setConfirming(true);
      } else if (step === 'start_over') {
        setConfirming(false);
        action();
      }
    },
    onKeyDown: (event) => {
      if (event.repeat) {
        event.preventDefault();
      }
    },
    reset: () => {
      setConfirming(false);
    },
  };
}
