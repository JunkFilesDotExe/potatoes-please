import type { TuberState } from '../../domain/potato/tuberBuffer';

export type DropZoneId = 'pot' | 'chute';

/** Heightfield cells around the press point that count as pressing on the potato itself. */
const PICKUP_SLOP_CELLS = 3;

export function prefersReducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Whether a normalized point lies on (or just next to) the potato's remaining body. */
export function isOnPotato(tuber: TuberState, normX: number, normY: number): boolean {
  const side = tuber.sides[tuber.activeSide];
  const cx = Math.floor(normX * side.size);
  const cy = Math.floor(normY * side.size);
  for (let dy = -PICKUP_SLOP_CELLS; dy <= PICKUP_SLOP_CELLS; dy += 1) {
    for (let dx = -PICKUP_SLOP_CELLS; dx <= PICKUP_SLOP_CELLS; dx += 1) {
      const x = cx + dx;
      const y = cy + dy;
      if (
        x >= 0 &&
        y >= 0 &&
        x < side.size &&
        y < side.size &&
        (side.height[y * side.size + x] ?? 0) > 0
      ) {
        return true;
      }
    }
  }
  return false;
}

export function dropZoneAt(clientX: number, clientY: number): DropZoneId | null {
  const zone = document.elementFromPoint(clientX, clientY)?.closest('[data-drop-zone]');
  const id = zone?.getAttribute('data-drop-zone');
  return id === 'pot' || id === 'chute' ? id : null;
}

/** Places a fixed-position overlay element centred on a viewport point. */
export function placeAtClientPoint(
  element: HTMLElement | null,
  clientX: number,
  clientY: number,
): void {
  if (element === null) {
    return;
  }
  element.style.transform = `translate(${String(clientX)}px, ${String(clientY)}px) translate(-50%, -50%)`;
}

/** A short buzz on lift, where the device supports it. */
export function buzzOnLift(): void {
  // Browsers refuse (and log) vibration before the page has had a real tap.
  if (
    'vibrate' in navigator &&
    'userActivation' in navigator &&
    navigator.userActivation.hasBeenActive
  ) {
    navigator.vibrate(10);
  }
}

/** Places an overlay element on a viewport point and shows it. */
export function showAtClientPoint(
  element: HTMLElement | null,
  clientX: number,
  clientY: number,
): void {
  if (element !== null) {
    placeAtClientPoint(element, clientX, clientY);
    element.hidden = false;
  }
}

/** Draws the lifted potato into its overlay canvas at the given CSS size; false if it can't. */
export function paintCarriedTuber(
  ghost: HTMLCanvasElement,
  source: HTMLCanvasElement | null,
  sizePx: number,
): boolean {
  const context = ghost.getContext('2d');
  if (context === null || source === null) {
    return false;
  }
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  ghost.width = Math.round(sizePx * dpr);
  ghost.height = Math.round(sizePx * dpr);
  ghost.style.width = `${String(sizePx)}px`;
  ghost.style.height = `${String(sizePx)}px`;
  context.clearRect(0, 0, ghost.width, ghost.height);
  context.drawImage(source, 0, 0, ghost.width, ghost.height);
  return true;
}

/** Hides an overlay element, if it is mounted. */
export function hideOverlay(element: HTMLElement | null): void {
  if (element !== null) {
    element.hidden = true;
  }
}
