import { useEffect, useState } from 'preact/hooks';
import type { InspectorKind } from '../../domain/rules/directives';

/** Marks the room around the desk on `<body>`: Babushka's warm kitchen or the cold Ministry booth. */
export function useRoomTheme(inspector: InspectorKind): void {
  useEffect(() => {
    document.body.dataset.room = inspector;
  }, [inspector]);
}

/** A flag that switches itself off again after `durationMs`, e.g. for a one-off shake. */
export function useTimedFlag(durationMs: number): readonly [boolean, () => void] {
  const [raised, setRaised] = useState(false);

  useEffect(() => {
    if (!raised) {
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setRaised(false);
    }, durationMs);
    return () => {
      window.clearTimeout(timer);
    };
  }, [raised, durationMs]);

  const raise = (): void => {
    setRaised(true);
  };
  return [raised, raise] as const;
}
