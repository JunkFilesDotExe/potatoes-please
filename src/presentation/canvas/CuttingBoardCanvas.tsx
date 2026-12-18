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
import { renderCuttingBoardScene, type BoardSurface } from './boardRenderer';
import {
  buzzOnLift,
  dropZoneAt,
  isOnPotato,
  paintCarriedTuber,
  hideOverlay,
  placeAtClientPoint,
  showAtClientPoint,
  type DropZoneId,
} from './boardPickup';
import { startFlip, type FlipAnimation, type TuberIdentity } from './boardFlip';
import { computeTuberViewport } from './boardViewport';
import { createHeightfieldBlitter } from './heightfieldBlitter';

export type { DropZoneId } from './boardPickup';

interface CuttingBoardCanvasProps {
  readonly tuber: TuberState;
  readonly tuberRevision: number;
  /** False once the day is over and the last potato has gone into the pot or down the chute. */
  readonly tuberVisible: boolean;
  readonly surface: BoardSurface;
  /** The inspection lamp: hidden defects show faintly through the skin, under a warm light. */
  readonly lampLit: boolean;
  readonly activeTool: ToolId;
  readonly hintText: string | null;
  readonly disabled: boolean;
  readonly onStrokeSegment: (sample: BoardStrokeSample) => StrokeResult | null;
  /** Reports the drop zone under a carried tuber, so the zone can light up. */
  readonly onCarryHover: (zone: DropZoneId | null) => void;
  /** A carried tuber released over a drop zone; released anywhere else it returns to the board. */
  readonly onCarryDrop: (zone: DropZoneId) => void;
  /** Tells the desk a potato is in hand, so nothing else can send or swap it meanwhile. */
  readonly onCarryChange: (carrying: boolean) => void;
}

/** Share of the on-board tuber size that a carried tuber is drawn at, as if lifted towards you. */
const CARRY_SCALE = 0.62;
const HIDDEN_CURSOR: ToolCursorState = { visible: false, x: 0, y: 0, angleRad: 0, pressing: false };

export function CuttingBoardCanvas({
  tuber,
  tuberRevision,
  tuberVisible,
  surface,
  lampLit,
  activeTool,
  hintText,
  disabled,
  onStrokeSegment,
  onCarryHover,
  onCarryDrop,
  onCarryChange,
}: CuttingBoardCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const carryCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const carryRingRef = useRef<HTMLDivElement | null>(null);
  const carryingRef = useRef(false);
  /** Seed of the potato in hand; a drop only counts if that same potato is still on the board. */
  const carriedSeedRef = useRef<number | null>(null);
  const particlesRef = useRef<PeelParticle[]>([]);
  const cursorRef = useRef<ToolCursorState>(HIDDEN_CURSOR);
  const flipAnimRef = useRef<FlipAnimation | null>(null);
  const identity: TuberIdentity = {
    seed: tuber.seed,
    side: tuber.activeSide,
    revision: tuberRevision,
  };
  const prevTuberIdentityRef = useRef<TuberIdentity>(identity);
  const latestProps = {
    tuber,
    tuberVisible,
    surface,
    lampLit,
    activeTool,
    disabled,
    onStrokeSegment,
    onCarryHover,
    onCarryDrop,
    onCarryChange,
  };
  const latestPropsRef = useRef(latestProps);
  latestPropsRef.current = latestProps;

  const dirtyBlitRef = useRef(true);
  const requestFrameRef = useRef<(() => void) | null>(null);

  const previous = prevTuberIdentityRef.current;
  if (previous.seed !== identity.seed) {
    // A potato in hand that was replaced (e.g. from the dev tools) leaves; the new one is on the board.
    hideOverlay(carryCanvasRef.current);
    carryingRef.current = false;
    flipAnimRef.current = null;
    particlesRef.current = [];
  } else if (previous.side !== identity.side) {
    flipAnimRef.current = startFlip(previous.side, identity.side);
  }
  if (
    previous.seed !== identity.seed ||
    previous.side !== identity.side ||
    previous.revision !== identity.revision
  ) {
    prevTuberIdentityRef.current = identity;
    dirtyBlitRef.current = true;
  }
  // The lamp changes how the skin is painted, so the potato has to be blitted again.
  const blittedLampRef = useRef(lampLit);
  if (blittedLampRef.current !== lampLit) {
    blittedLampRef.current = lampLit;
    dirtyBlitRef.current = true;
  }

  useEffect(() => {
    requestFrameRef.current?.();
  }, [tuber, tuberRevision, tuberVisible, surface, lampLit, activeTool, disabled]);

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
          latestPropsRef.current.lampLit,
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
        surface: latestPropsRef.current.surface,
        lampLit: latestPropsRef.current.lampLit,
        showTuber: latestPropsRef.current.tuberVisible && !carryingRef.current,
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

    const endCarry = (): void => {
      carryingRef.current = false;
      carriedSeedRef.current = null;
      hideOverlay(carryCanvasRef.current);
      latestPropsRef.current.onCarryHover(null);
      latestPropsRef.current.onCarryChange(false);
      scheduleFrame();
    };

    const hideCarryRing = (): void => {
      hideOverlay(carryRingRef.current);
    };

    const detachPointer = attachBoardPointerAdapter(canvas, {
      isInputBlocked: () => latestPropsRef.current.disabled || flipAnimRef.current !== null,
      canCarryAt: (normX, normY) =>
        !latestPropsRef.current.disabled &&
        flipAnimRef.current === null &&
        isOnPotato(latestPropsRef.current.tuber, normX, normY),
      onCarryArm: (clientX, clientY) => {
        showAtClientPoint(carryRingRef.current, clientX, clientY);
      },
      onCarryDisarm: hideCarryRing,
      onCarryStart: (clientX, clientY) => {
        const ghost = carryCanvasRef.current;
        const sizePx = computeTuberViewport(cssWidth, cssHeight).tuberSizePx * CARRY_SCALE;
        if (ghost === null || !paintCarriedTuber(ghost, cachedTuberCanvas, sizePx)) {
          return false;
        }
        showAtClientPoint(ghost, clientX, clientY);
        carryingRef.current = true;
        carriedSeedRef.current = latestPropsRef.current.tuber.seed;
        latestPropsRef.current.onCarryChange(true);
        buzzOnLift();
        scheduleFrame();
        return true;
      },
      onCarryMove: (clientX, clientY) => {
        const inHand = carriedSeedRef.current === latestPropsRef.current.tuber.seed;
        placeAtClientPoint(carryCanvasRef.current, clientX, clientY);
        latestPropsRef.current.onCarryHover(inHand ? dropZoneAt(clientX, clientY) : null);
      },
      onCarryEnd: (clientX, clientY) => {
        const { tuber: boardTuber, disabled: deskBusy } = latestPropsRef.current;
        const sameTuber = carriedSeedRef.current === boardTuber.seed;
        const zone = clientX === null || clientY === null ? null : dropZoneAt(clientX, clientY);
        endCarry();
        if (zone !== null && sameTuber && !deskBusy) {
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
      hideCarryRing();
      if (carryingRef.current) {
        endCarry();
      }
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
      <div ref={carryRingRef} class="carry-ring" hidden aria-hidden="true" />
      <canvas ref={carryCanvasRef} class="carried-tuber" hidden aria-hidden="true" />
    </div>
  );
}
