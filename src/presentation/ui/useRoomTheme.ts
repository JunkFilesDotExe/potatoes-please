import { useEffect } from 'preact/hooks';
import type { InspectorKind } from '../../domain/rules/directives';

/** Marks the room around the desk on `<body>`: Babushka's warm kitchen or the cold Ministry booth. */
export function useRoomTheme(inspector: InspectorKind): void {
  useEffect(() => {
    document.body.dataset.room = inspector;
  }, [inspector]);
}
