import { useEffect, useState } from 'preact/hooks';

/** How long the accepted stamp stays on the pot; matches the `stamp-in` animation in app.css. */
const ACCEPTED_STAMP_MS = 1900;

export interface AcceptedStamp {
  readonly label: string | null;
  /** Bumped for every new stamp, so the same label stamps again. */
  readonly key: number;
}

/**
 * The "accepted" stamp on the pot: a moment, not a readout. A new label stamps again and comes off
 * by itself once it has been seen; `null` takes the current one off at once.
 */
export function useAcceptedStamp(): readonly [AcceptedStamp, (label: string | null) => void] {
  const [stamp, setStamp] = useState<AcceptedStamp>({ label: null, key: 0 });

  useEffect(() => {
    if (stamp.label === null) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setStamp((prev) => (prev.key === stamp.key ? { label: null, key: prev.key } : prev));
    }, ACCEPTED_STAMP_MS);
    return () => {
      window.clearTimeout(timer);
    };
  }, [stamp.key, stamp.label]);

  const stampAccepted = (label: string | null): void => {
    setStamp((prev) => ({ label, key: label === null ? prev.key : prev.key + 1 }));
  };

  return [stamp, stampAccepted] as const;
}
