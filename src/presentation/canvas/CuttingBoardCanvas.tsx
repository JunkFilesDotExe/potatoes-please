import { useEffect, useRef } from 'preact/hooks';
import { renderBoardScene, type StrokePoint } from './boardRenderer';

interface CuttingBoardCanvasProps {
  readonly hintText: string;
  readonly onStroke: () => void;
}

const MAX_PREVIEW_STROKES = 120;

export function CuttingBoardCanvas({ hintText, onStroke }: CuttingBoardCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const strokesRef = useRef<StrokePoint[][]>([]);
  const activePointerIdRef = useRef<number | null>(null);
  const onStrokeRef = useRef(onStroke);
  onStrokeRef.current = onStroke;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) {
      return undefined;
    }
    const context = canvas.getContext('2d');
    if (context === null) {
      return undefined;
    }

    let cssWidth = 300;
    let cssHeight = 300;

    const redraw = (): void => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetWidth = Math.max(1, Math.round(cssWidth * dpr));
      const targetHeight = Math.max(1, Math.round(cssHeight * dpr));
      if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth;
        canvas.height = targetHeight;
      }
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderBoardScene(context, cssWidth, cssHeight, strokesRef.current);
    };

    const syncSize = (): void => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        cssWidth = rect.width;
        cssHeight = rect.height;
        redraw();
      }
    };

    const observer = new ResizeObserver(() => {
      syncSize();
    });
    observer.observe(canvas);
    syncSize();

    const toNormalizedPoint = (event: PointerEvent): StrokePoint => {
      const rect = canvas.getBoundingClientRect();
      const safeW = Math.max(1, rect.width);
      const safeH = Math.max(1, rect.height);
      return {
        x: (event.clientX - rect.left) / safeW,
        y: (event.clientY - rect.top) / safeH,
      };
    };

    const releasePointer = (pointerId: number): void => {
      if (activePointerIdRef.current !== pointerId) {
        return;
      }
      activePointerIdRef.current = null;
      if (canvas.hasPointerCapture(pointerId)) {
        canvas.releasePointerCapture(pointerId);
      }
    };

    const handlePointerDown = (event: PointerEvent): void => {
      if (activePointerIdRef.current !== null) {
        return;
      }
      activePointerIdRef.current = event.pointerId;
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch {
        // Synthetic or transient pointers may reject capture while remaining draggable.
      }
      if (strokesRef.current.length >= MAX_PREVIEW_STROKES) {
        strokesRef.current.shift();
      }
      strokesRef.current.push([toNormalizedPoint(event)]);
      onStrokeRef.current();
      redraw();
    };

    const handlePointerMove = (event: PointerEvent): void => {
      if (activePointerIdRef.current !== event.pointerId) {
        return;
      }
      if (event.pointerType === 'mouse' && event.buttons === 0) {
        releasePointer(event.pointerId);
        return;
      }
      const currentStroke = strokesRef.current[strokesRef.current.length - 1];
      if (currentStroke === undefined) {
        return;
      }
      const events =
        typeof event.getCoalescedEvents === 'function' ? event.getCoalescedEvents() : [event];
      const batch = events.length > 0 ? events : [event];
      for (const sample of batch) {
        currentStroke.push(toNormalizedPoint(sample));
      }
      redraw();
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

    canvas.addEventListener('pointerdown', handlePointerDown);
    canvas.addEventListener('pointermove', handlePointerMove);
    canvas.addEventListener('lostpointercapture', handleLostPointerCapture);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);

    return () => {
      observer.disconnect();
      canvas.removeEventListener('pointerdown', handlePointerDown);
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('lostpointercapture', handleLostPointerCapture);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  }, []);

  return (
    <div class="board-stage">
      <canvas
        id="game-canvas"
        ref={canvasRef}
        class="cutting-board-canvas"
        data-testid="cutting-board"
      />
      <div class="board-hint">{hintText}</div>
    </div>
  );
}
