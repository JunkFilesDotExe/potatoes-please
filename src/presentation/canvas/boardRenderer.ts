import type { ToolId } from '../../domain/tools/peelTool';
import {
  drawParticles,
  drawToolCursor,
  type PeelParticle,
  type ToolCursorState,
} from './boardEffects';
import { computeTuberViewport, traceRoundedRect } from './boardViewport';

export interface BoardRenderParams {
  readonly width: number;
  readonly height: number;
  readonly tuberCanvas: HTMLCanvasElement;
  readonly activeTool: ToolId;
  readonly flipScaleX: number;
  /** False while the tuber is lifted off the board and carried elsewhere. */
  readonly showTuber: boolean;
  readonly particles: readonly PeelParticle[];
  readonly cursor: ToolCursorState;
}

/**
 * Draws the wooden cutting board, normal-shaded tuber sprite, particles, and tool cursor.
 */
export function renderCuttingBoardScene(
  ctx: CanvasRenderingContext2D,
  params: BoardRenderParams,
): void {
  const { width, height, tuberCanvas, activeTool, flipScaleX, showTuber, particles, cursor } = params;
  ctx.clearRect(0, 0, width, height);

  const viewport = computeTuberViewport(width, height);

  ctx.save();
  ctx.fillStyle = '#8b623f';
  traceRoundedRect(ctx, viewport.boardX, viewport.boardY, viewport.boardW, viewport.boardH, 16);
  ctx.fill();

  ctx.strokeStyle = '#604026';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.clip();
  ctx.strokeStyle = 'rgba(72, 45, 22, 0.24)';
  ctx.lineWidth = 1.5;
  const grainStep = Math.max(12, Math.floor(viewport.boardH / 16));
  for (let y = viewport.boardY + 10; y < viewport.boardY + viewport.boardH; y += grainStep) {
    ctx.beginPath();
    ctx.moveTo(viewport.boardX, y);
    ctx.bezierCurveTo(
      viewport.boardX + viewport.boardW * 0.33,
      y + 3,
      viewport.boardX + viewport.boardW * 0.66,
      y - 3,
      viewport.boardX + viewport.boardW,
      y + 1,
    );
    ctx.stroke();
  }
  ctx.restore();

  if (!showTuber) {
    drawParticles(ctx, particles);
    return;
  }

  const safeScaleX = Math.max(0.04, Math.abs(flipScaleX));
  const centerX = viewport.tuberX + viewport.tuberSizePx * 0.5;
  const centerY = viewport.tuberY + viewport.tuberSizePx * 0.5;

  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.scale(safeScaleX, 1);
  ctx.imageSmoothingEnabled = true;
  ctx.shadowColor = 'rgba(18, 10, 4, 0.48)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetX = 6;
  ctx.shadowOffsetY = 10;
  ctx.drawImage(
    tuberCanvas,
    -viewport.tuberSizePx * 0.5,
    -viewport.tuberSizePx * 0.5,
    viewport.tuberSizePx,
    viewport.tuberSizePx,
  );
  ctx.restore();

  drawParticles(ctx, particles);
  drawToolCursor(ctx, cursor, activeTool);
}
