import { useEffect, useRef } from 'preact/hooks';
import type { TuberSide, TuberState } from '../../domain/potato/tuberBuffer';
import type { StrokeResult, ToolId } from '../../domain/tools/peelTool';
import { attachBoardPointerAdapter, type BoardStrokeSample } from '../input/boardPointerAdapter';
import {
  spawnStrokeParticles,
  stepParticles,
  type PeelParticle,
  type ToolCursorState,
} from './boardEffects';
import { renderCuttingBoardScene } from './boardRenderer';
import { computeTuberViewport } from './boardViewport';
import { createHeightfieldBlitter } from './heightfieldBlitter';

export type DropZoneId = 'pot' | 'chute';

interface CuttingBoardCanvasProps {
  readonly tuber: TuberState;
  readonly tuberRevision: number;
  readonly activeTool: ToolId;
  readonly hintText: string | null;
  readonly disabled: boolean;
  readonly onStrokeSegment: (sample: BoardStrokeSample) => StrokeResult | null;
  /** Reports the drop zone under a carried tuber, so the zone can light up. */
  readonly onCarryHover: (zone: DropZoneId | null) => void;
  /** A carried tuber released over a drop zone; released anywhere else it returns to the board. */
  readonly onCarryDrop: (zone: DropZoneId) => void;
}

/** Share of the on-board tuber size that a carried tuber is drawn at, as if lifted towards you. */
const CARRY_SCALE = 0.62;

function dropZoneAt(clientX: number, clientY: number): DropZoneId | null {
  const zone = document.elementFromPoint(clientX, clientY)?.closest('[data-drop-zone]');
  const id = zone?.getAttribute('data-drop-zone');
  return id === 'pot' || id === 'chute' ? id : null;
}

interface FlipAnimation {
  readonly fromSide: TuberSide;
  readonly toSide: TuberSide;
  readonly startMs: number;
  readonly durationMs: number;
}

export function CuttingBoardCanvas({
  tuber,
  tuberRevision,
  activeTool,
  hintText,
  disabled,
  onStrokeSegment,
  onCarryHover,
  onCarryDrop,
}: CuttingBoardCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const carryCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const carryingRef = useRef(false);
  const particlesRef = useRef<PeelParticle[]>([]);
  const cursorRef = useRef<ToolCursorState>({
    visible: false,
    x: 0,
    y: 0,
    angleRad: 0,
    pressing: false,
  });
  const flipAnimRef = useRef<FlipAnimation | null>(null);
  const prevTuberIdentityRef = useRef<{ seed: number; side: TuberSide; revision: number }>({
    seed: tuber.seed,
    side: tuber.activeSide,
    revision: tuberRevision,
  });

  const latestPropsRef = useRef({
    tuber,
    tuberRevision,
    activeTool,
    disabled,
    onStrokeSegment,
    onCarryHover,
    onCarryDrop,
  });
  latestPropsRef.current = {
    tuber,
    tuberRevision,
    activeTool,
    disabled,
    onStrokeSegment,
    onCarryHover,
    onCarryDrop,
  };

  const dirtyBlitRef = useRef(true);
  const requestFrameRef = useRef<(() => void) | null>(null);

  if (prevTuberIdentityRef.current.seed !== tuber.seed) {
    prevTuberIdentityRef.current = {
      seed: tuber.seed,
      side: tuber.activeSide,
      revision: tuberRevision,
    };
    flipAnimRef.current = null;
    particlesRef.current = [];
    dirtyBlitRef.current = true;
  } else if (prevTuberIdentityRef.current.side !== tuber.activeSide) {
    flipAnimRef.current = {
      fromSide: prevTuberIdentityRef.current.side,
      toSide: tuber.activeSide,
      startMs: performance.now(),
      durationMs: 220,
    };
    prevTuberIdentityRef.current = {
      seed: tuber.seed,
      side: tuber.activeSide,
      revision: tuberRevision,
    };
    dirtyBlitRef.current = true;
  } else if (prevTuberIdentityRef.current.revision !== tuberRevision) {
    prevTuberIdentityRef.current = {
      seed: tuber.seed,
      side: tuber.activeSide,
      revision: tuberRevision,
    };
    dirtyBlitRef.current = true;
  }

  useEffect(() => {
    requestFrameRef.current?.();
  }, [tuber, tuberRevision, activeTool, disabled]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) {
      return undefined;
    }
    const context = canvas.getContext('2d');
    if (context === null) {
      return undefined;
    }

    const blitter = createHeightfieldBlitter();
    let cachedTuberCanvas: HTMLCanvasElement | null = null;
    let blittedSide: TuberSide | null = null;
    let cssWidth = 300;
    let cssHeight = 300;
    let rafId = 0;
    let lastFrameMs = performance.now();

    const drawFrame = (nowMs: number): void => {
      rafId = 0;
      const dtMs = Math.min(48, Math.max(0, nowMs - lastFrameMs));
      lastFrameMs = nowMs;

      const { tuber: currentTuber, activeTool: currentTool } = latestPropsRef.current;

      let renderSide: TuberSide = currentTuber.activeSide;
      let flipScaleX = 1;
      let animActive = false;

      const flip = flipAnimRef.current;
      if (flip !== null) {
        const elapsed = nowMs - flip.startMs;
        if (elapsed >= flip.durationMs) {
          flipAnimRef.current = null;
        } else {
          const progress = elapsed / flip.durationMs;
          renderSide = progress < 0.5 ? flip.fromSide : flip.toSide;
          flipScaleX = Math.cos(progress * Math.PI);
          animActive = true;
        }
      }

      if (dirtyBlitRef.current || cachedTuberCanvas === null || blittedSide !== renderSide) {
        cachedTuberCanvas = blitter.blitToCanvas(
          currentTuber.sides[renderSide],
          currentTuber.variety,
        );
        blittedSide = renderSide;
        dirtyBlitRef.current = false;
      }

      const particlesAlive = stepParticles(particlesRef.current, dtMs);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetWidth = Math.max(1, Math.round(cssWidth * dpr));
      const targetHeight = Math.max(1, Math.round(cssHeight * dpr));
      if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
        canvas.width = targetWidth;
        canvas.height = targetHeight;
      }

      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      renderCuttingBoardScene(context, {
        width: cssWidth,
        height: cssHeight,
        tuberCanvas: cachedTuberCanvas,
        activeTool: currentTool,
        flipScaleX,
        showTuber: !carryingRef.current,
        particles: particlesRef.current,
        cursor: cursorRef.current,
      });

      if (animActive || particlesAlive) {
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };

    const scheduleFrame = (): void => {
      if (rafId === 0) {
        lastFrameMs = performance.now();
        rafId = window.requestAnimationFrame(drawFrame);
      }
    };
    requestFrameRef.current = scheduleFrame;

    const syncSize = (): void => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        cssWidth = rect.width;
        cssHeight = rect.height;
        drawFrame(performance.now());
      }
    };

    const observer = new ResizeObserver(() => {
      syncSize();
    });
    observer.observe(canvas);
    syncSize();

    const moveCarried = (clientX: number, clientY: number): void => {
      const ghost = carryCanvasRef.current;
      if (ghost !== null) {
        ghost.style.transform = `translate(${String(clientX)}px, ${String(clientY)}px) translate(-50%, -50%)`;
      }
    };

    const endCarry = (): void => {
      carryingRef.current = false;
      const ghost = carryCanvasRef.current;
      if (ghost !== null) {
        ghost.hidden = true;
      }
      latestPropsRef.current.onCarryHover(null);
      scheduleFrame();
    };

    const detachPointer = attachBoardPointerAdapter(canvas, {
      isInputBlocked: () => latestPropsRef.current.disabled || flipAnimRef.current !== null,
      canCarry: () => !latestPropsRef.current.disabled && flipAnimRef.current === null,
      onCarryStart: (clientX, clientY) => {
        const ghost = carryCanvasRef.current;
        const ghostCtx = ghost?.getContext('2d') ?? null;
        if (ghost === null || ghostCtx === null || cachedTuberCanvas === null) {
          return;
        }
        const size = computeTuberViewport(cssWidth, cssHeight).tuberSizePx * CARRY_SCALE;
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        ghost.width = Math.round(size * dpr);
        ghost.height = Math.round(size * dpr);
        ghost.style.width = `${String(size)}px`;
        ghost.style.height = `${String(size)}px`;
        ghostCtx.clearRect(0, 0, ghost.width, ghost.height);
        ghostCtx.drawImage(cachedTuberCanvas, 0, 0, ghost.width, ghost.height);
        moveCarried(clientX, clientY);
        ghost.hidden = false;
        carryingRef.current = true;
        scheduleFrame();
      },
      onCarryMove: (clientX, clientY) => {
        moveCarried(clientX, clientY);
        latestPropsRef.current.onCarryHover(dropZoneAt(clientX, clientY));
      },
      onCarryEnd: (clientX, clientY) => {
        const zone = clientX === null || clientY === null ? null : dropZoneAt(clientX, clientY);
        endCarry();
        if (zone !== null) {
          latestPropsRef.current.onCarryDrop(zone);
        }
      },
      onStrokeSegment: (sample) => {
        const result = latestPropsRef.current.onStrokeSegment(sample);
        if (result !== null && result.cellsTouched > 0) {
          dirtyBlitRef.current = true;
          spawnStrokeParticles(
            particlesRef.current,
            sample.localX,
            sample.localY,
            sample.dirX,
            sample.dirY,
            result,
            latestPropsRef.current.tuber.variety,
          );
          scheduleFrame();
        }
      },
      onCursorMove: (localX, localY, angleRad, pressing, visible) => {
        cursorRef.current = { visible, x: localX, y: localY, angleRad, pressing };
        scheduleFrame();
      },
    });

    return () => {
      requestFrameRef.current = null;
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
      observer.disconnect();
      detachPointer();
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
      {hintText !== null ? <div class="board-hint">{hintText}</div> : null}
      <canvas ref={carryCanvasRef} class="carried-tuber" hidden aria-hidden="true" />
    </div>
  );
}
