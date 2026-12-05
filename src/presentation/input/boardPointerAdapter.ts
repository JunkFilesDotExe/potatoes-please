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
  readonly onStrokeSegment: (sample: BoardStrokeSample) => void;
  readonly onCursorMove: (
    localX: number,
    localY: number,
    angleRad: number,
    pressing: boolean,
    visible: boolean,
  ) => void;
}

interface ActivePointer {
  readonly pointerId: number;
  readonly dragId: number;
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

  const releasePointer = (pointerId: number): void => {
    if (active === null || active.pointerId !== pointerId) {
      return;
    }
    const { lastLocalX, lastLocalY, lastAngleRad } = active;
    active = null;
    if (canvas.hasPointerCapture(pointerId)) {
      canvas.releasePointerCapture(pointerId);
    }
    callbacks.onCursorMove(lastLocalX, lastLocalY, lastAngleRad, false, false);
  };

  const handlePointerDown = (event: PointerEvent): void => {
    if (active !== null || callbacks.isInputBlocked()) {
      return;
    }
    const local = toLocal(event);
    const dragId = nextDragId;
    nextDragId += 1;
    active = {
      pointerId: event.pointerId,
      dragId,
      lastLocalX: local.x,
      lastLocalY: local.y,
      lastTimeMs: event.timeStamp,
      lastAngleRad: 0,
    };
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic or transient pointers may reject capture while remaining draggable.
    }

    const rect = canvas.getBoundingClientRect();
    const viewport = computeTuberViewport(rect.width, rect.height);
    const norm = canvasPointToTuberNormalized(viewport, local.x, local.y);
    callbacks.onCursorMove(local.x, local.y, 0, true, true);
    if (isSegmentNearTuber(norm, norm)) {
      callbacks.onStrokeSegment({
        fromX: norm.x,
        fromY: norm.y,
        toX: norm.x,
        toY: norm.y,
        localX: local.x,
        localY: local.y,
        dirX: 1,
        dirY: 0,
        speedNormalized: 0.12,
        dragId,
      });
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

    if (event.pointerType === 'mouse' && event.buttons === 0) {
      releasePointer(event.pointerId);
      return;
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

      const fromNorm = canvasPointToTuberNormalized(
        viewport,
        active.lastLocalX,
        active.lastLocalY,
      );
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
    releasePointer(event.pointerId);
  };

  const handleLostPointerCapture = (event: PointerEvent): void => {
    if (event.buttons !== 0) {
      return;
    }
    releasePointer(event.pointerId);
  };

  const handlePointerLeave = (event: PointerEvent): void => {
    if (active === null && event.pointerType === 'mouse') {
      callbacks.onCursorMove(0, 0, 0, false, false);
    }
  };

  canvas.addEventListener('pointerdown', handlePointerDown);
  canvas.addEventListener('pointermove', handlePointerMove);
  canvas.addEventListener('pointerleave', handlePointerLeave);
  canvas.addEventListener('lostpointercapture', handleLostPointerCapture);
  window.addEventListener('pointerup', handlePointerUp);
  window.addEventListener('pointercancel', handlePointerUp);

  return () => {
    canvas.removeEventListener('pointerdown', handlePointerDown);
    canvas.removeEventListener('pointermove', handlePointerMove);
    canvas.removeEventListener('pointerleave', handlePointerLeave);
    canvas.removeEventListener('lostpointercapture', handleLostPointerCapture);
    window.removeEventListener('pointerup', handlePointerUp);
    window.removeEventListener('pointercancel', handlePointerUp);
  };
}
