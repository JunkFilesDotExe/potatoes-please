import { canvasPointToTuberNormalized, computeTuberViewport } from '../canvas/boardViewport';

export interface BoardStrokeSample {
  readonly fromX: number;
  readonly fromY: number;
  readonly toX: number;
  readonly toY: number;
  readonly localX: number;
  readonly localY: number;
  readonly dirX: number;
  readonly dirY: number;
  readonly speedNormalized: number;
  readonly dragId: number;
}

export interface BoardPointerCallbacks {
  readonly isInputBlocked: () => boolean;
  /**
   * Whether a press held still at this normalized tuber point may pick the tuber up, i.e. the point
   * is on the potato itself and the desk is free.
   */
  readonly canCarryAt: (normX: number, normY: number) => boolean;
  readonly onStrokeSegment: (sample: BoardStrokeSample) => void;
  /** A press that may become a pick-up has started; show the hold filling up. */
  readonly onCarryArm: (clientX: number, clientY: number) => void;
  /** The armed press turned into a stroke, was released, or picked the tuber up. */
  readonly onCarryDisarm: () => void;
  /**
   * Called with viewport (client) coordinates once a held press picks the tuber up. Returns false
   * when the tuber can't be lifted right now; the press then stays an ordinary press.
   */
  readonly onCarryStart: (clientX: number, clientY: number) => boolean;
  readonly onCarryMove: (clientX: number, clientY: number) => void;
  /** `null` coordinates mean the carry was cancelled rather than released. */
  readonly onCarryEnd: (clientX: number | null, clientY: number | null) => void;
  readonly onCursorMove: (
    localX: number,
    localY: number,
    angleRad: number,
    pressing: boolean,
    visible: boolean,
  ) => void;
}

/** How long a press must stay still on the tuber before it picks the tuber up. */
const CARRY_HOLD_MS = 420;
/** Movement that turns a fresh press into a peeling stroke instead of a pick-up. */
const STROKE_START_PX = 9;

type PressMode = 'pending' | 'stroking' | 'carrying';

interface ActivePointer {
  readonly pointerId: number;
  readonly dragId: number;
  readonly startLocalX: number;
  readonly startLocalY: number;
  readonly startNormX: number;
  readonly startNormY: number;
  mode: PressMode;
  holdTimer: number | null;
  lastClientX: number;
  lastClientY: number;
  lastLocalX: number;
  lastLocalY: number;
  lastTimeMs: number;
  lastAngleRad: number;
}

function isSegmentNearTuber(
  from: { readonly x: number; readonly y: number },
  to: { readonly x: number; readonly y: number },
): boolean {
  return (
    Math.max(from.x, to.x) >= -0.05 &&
    Math.min(from.x, to.x) <= 1.05 &&
    Math.max(from.y, to.y) >= -0.05 &&
    Math.min(from.y, to.y) <= 1.05
  );
}

/**
 * Attaches touch-safe Pointer Events with coalesced sampling and capture recovery.
 *
 * A press starts out pending: moving it peels (the press point is scraped first, so a short swipe
 * still bites where it began), releasing it in place scrapes once like a tap, and holding it still on
 * the tuber picks the tuber up so it can be carried to the pot or the reject chute.
 */
export function attachBoardPointerAdapter(
  canvas: HTMLCanvasElement,
  callbacks: BoardPointerCallbacks,
): () => void {
  let active: ActivePointer | null = null;
  let nextDragId = 1;

  const toLocal = (event: PointerEvent): { x: number; y: number } => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    };
  };

  const tapStrokeAt = (pointer: ActivePointer, localX: number, localY: number): void => {
    const rect = canvas.getBoundingClientRect();
    const viewport = computeTuberViewport(rect.width, rect.height);
    const norm = canvasPointToTuberNormalized(viewport, localX, localY);
    if (isSegmentNearTuber(norm, norm)) {
      callbacks.onStrokeSegment({
        fromX: norm.x,
        fromY: norm.y,
        toX: norm.x,
        toY: norm.y,
        localX,
        localY,
        dirX: 1,
        dirY: 0,
        speedNormalized: 0.12,
        dragId: pointer.dragId,
      });
    }
  };

  const clearHoldTimer = (pointer: ActivePointer): void => {
    if (pointer.holdTimer !== null) {
      window.clearTimeout(pointer.holdTimer);
      pointer.holdTimer = null;
      callbacks.onCarryDisarm();
    }
  };

  const releasePointer = (pointerId: number, cancelled = false): void => {
    if (active === null || active.pointerId !== pointerId) {
      return;
    }
    const pointer = active;
    const { lastLocalX, lastLocalY, lastAngleRad } = pointer;
    active = null;
    clearHoldTimer(pointer);
    if (pointer.mode === 'pending' && !cancelled) {
      tapStrokeAt(pointer, pointer.startLocalX, pointer.startLocalY);
    } else if (pointer.mode === 'carrying') {
      if (cancelled) {
        callbacks.onCarryEnd(null, null);
      } else {
        callbacks.onCarryEnd(pointer.lastClientX, pointer.lastClientY);
      }
    }
    if (canvas.hasPointerCapture(pointerId)) {
      canvas.releasePointerCapture(pointerId);
    }
    callbacks.onCursorMove(lastLocalX, lastLocalY, lastAngleRad, false, false);
  };

  const handlePointerDown = (event: PointerEvent): void => {
    if (active !== null || event.button !== 0 || callbacks.isInputBlocked()) {
      return;
    }
    const local = toLocal(event);
    const rect = canvas.getBoundingClientRect();
    const viewport = computeTuberViewport(rect.width, rect.height);
    const norm = canvasPointToTuberNormalized(viewport, local.x, local.y);
    const dragId = nextDragId;
    nextDragId += 1;
    const pointer: ActivePointer = {
      pointerId: event.pointerId,
      dragId,
      startLocalX: local.x,
      startLocalY: local.y,
      startNormX: norm.x,
      startNormY: norm.y,
      mode: 'pending',
      holdTimer: null,
      lastClientX: event.clientX,
      lastClientY: event.clientY,
      lastLocalX: local.x,
      lastLocalY: local.y,
      lastTimeMs: event.timeStamp,
      lastAngleRad: 0,
    };
    active = pointer;
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic or transient pointers may reject capture while remaining draggable.
    }
    callbacks.onCursorMove(local.x, local.y, 0, true, true);

    if (callbacks.canCarryAt(norm.x, norm.y)) {
      callbacks.onCarryArm(event.clientX, event.clientY);
      pointer.holdTimer = window.setTimeout(() => {
        pointer.holdTimer = null;
        callbacks.onCarryDisarm();
        if (
          active !== pointer ||
          pointer.mode !== 'pending' ||
          !callbacks.canCarryAt(pointer.startNormX, pointer.startNormY)
        ) {
          return;
        }
        if (!callbacks.onCarryStart(pointer.lastClientX, pointer.lastClientY)) {
          return;
        }
        pointer.mode = 'carrying';
        callbacks.onCursorMove(pointer.lastLocalX, pointer.lastLocalY, 0, false, false);
      }, CARRY_HOLD_MS);
    }
  };

  const handlePointerMove = (event: PointerEvent): void => {
    const rect = canvas.getBoundingClientRect();
    const viewport = computeTuberViewport(rect.width, rect.height);

    if (active === null || active.pointerId !== event.pointerId) {
      if (event.pointerType === 'mouse') {
        const hover = toLocal(event);
        callbacks.onCursorMove(hover.x, hover.y, 0, false, true);
      }
      return;
    }

    active.lastClientX = event.clientX;
    active.lastClientY = event.clientY;

    if (event.pointerType === 'mouse' && event.buttons === 0) {
      releasePointer(event.pointerId);
      return;
    }

    if (active.mode === 'carrying') {
      callbacks.onCarryMove(event.clientX, event.clientY);
      return;
    }

    if (active.mode === 'pending') {
      const start = toLocal(event);
      const moved = Math.hypot(start.x - active.startLocalX, start.y - active.startLocalY);
      if (moved < STROKE_START_PX) {
        return;
      }
      clearHoldTimer(active);
      active.mode = 'stroking';
      tapStrokeAt(active, active.startLocalX, active.startLocalY);
    }

    const coalesced =
      typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents() : [event];
    const samples = coalesced.length > 0 ? coalesced : [event];

    for (const sample of samples) {
      const local = toLocal(sample);
      const dx = local.x - active.lastLocalX;
      const dy = local.y - active.lastLocalY;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 4) {
        continue;
      }

      const dtMs = Math.max(4, sample.timeStamp - active.lastTimeMs);
      const speedPxPerMs = dist / dtMs;
      const speedNormalized = Math.max(0, Math.min(1, speedPxPerMs / 2.2));
      const angleRad = Math.atan2(dy, dx);

      const fromNorm = canvasPointToTuberNormalized(viewport, active.lastLocalX, active.lastLocalY);
      const toNorm = canvasPointToTuberNormalized(viewport, local.x, local.y);

      active.lastLocalX = local.x;
      active.lastLocalY = local.y;
      active.lastTimeMs = sample.timeStamp;
      active.lastAngleRad = angleRad;

      callbacks.onCursorMove(local.x, local.y, angleRad, true, true);
      if (isSegmentNearTuber(fromNorm, toNorm)) {
        callbacks.onStrokeSegment({
          fromX: fromNorm.x,
          fromY: fromNorm.y,
          toX: toNorm.x,
          toY: toNorm.y,
          localX: local.x,
          localY: local.y,
          dirX: dx / dist,
          dirY: dy / dist,
          speedNormalized,
          dragId: active.dragId,
        });
      }
    }
  };

  const handlePointerUp = (event: PointerEvent): void => {
    if (active !== null && active.pointerId === event.pointerId) {
      active.lastClientX = event.clientX;
      active.lastClientY = event.clientY;
    }
    releasePointer(event.pointerId);
  };

  const handlePointerCancel = (event: PointerEvent): void => {
    releasePointer(event.pointerId, true);
  };

  const handleLostPointerCapture = (event: PointerEvent): void => {
    if (event.buttons !== 0) {
      return;
    }
    releasePointer(event.pointerId);
  };

  const handleContextMenu = (event: Event): void => {
    // Long-press on touch screens opens a context menu, which would interrupt holding the potato.
    event.preventDefault();
  };

  const handlePointerLeave = (event: PointerEvent): void => {
    if (active === null && event.pointerType === 'mouse') {
      callbacks.onCursorMove(0, 0, 0, false, false);
    }
  };

  canvas.addEventListener('pointerdown', handlePointerDown);
  canvas.addEventListener('pointermove', handlePointerMove);
  canvas.addEventListener('pointerleave', handlePointerLeave);
  canvas.addEventListener('contextmenu', handleContextMenu);
  canvas.addEventListener('lostpointercapture', handleLostPointerCapture);
  window.addEventListener('pointerup', handlePointerUp);
  window.addEventListener('pointercancel', handlePointerCancel);

  return () => {
    if (active !== null) {
      clearHoldTimer(active);
    }
    canvas.removeEventListener('pointerdown', handlePointerDown);
    canvas.removeEventListener('pointermove', handlePointerMove);
    canvas.removeEventListener('pointerleave', handlePointerLeave);
    canvas.removeEventListener('contextmenu', handleContextMenu);
    canvas.removeEventListener('lostpointercapture', handleLostPointerCapture);
    window.removeEventListener('pointerup', handlePointerUp);
    window.removeEventListener('pointercancel', handlePointerCancel);
  };
}
