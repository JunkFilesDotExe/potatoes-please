import type { ToolId } from '../../domain/tools/peelTool';
import {
  drawParticles,
  drawToolCursor,
  type PeelParticle,
  type ToolCursorState,
} from './boardEffects';
import { computeTuberViewport, traceRoundedRect, type TuberViewport } from './boardViewport';

/** Babushka's wooden chopping board, or the Ministry's steel tray. */
export type BoardSurface = 'wood' | 'steel';

export interface BoardRenderParams {
  readonly width: number;
  readonly height: number;
  readonly tuberCanvas: HTMLCanvasElement;
  readonly activeTool: ToolId;
  readonly flipScaleX: number;
  readonly surface: BoardSurface;
  /** Warm pool of light from the inspection lamp. */
  readonly lampLit: boolean;
  /** False while the tuber is lifted off the board and carried elsewhere. */
  readonly showTuber: boolean;
  readonly particles: readonly PeelParticle[];
  readonly cursor: ToolCursorState;
}

function drawWoodBoard(ctx: CanvasRenderingContext2D, viewport: TuberViewport): void {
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
}

/** A brushed steel canteen tray: cold, scratched, with riveted corners and a raised lip. */
function drawSteelTray(ctx: CanvasRenderingContext2D, viewport: TuberViewport): void {
  const { boardX, boardY, boardW, boardH } = viewport;
  ctx.save();
  const sheen = ctx.createLinearGradient(boardX, boardY, boardX + boardW, boardY + boardH);
  sheen.addColorStop(0, '#9aa2a4');
  sheen.addColorStop(0.45, '#7b8487');
  sheen.addColorStop(1, '#5d6568');
  ctx.fillStyle = sheen;
  traceRoundedRect(ctx, boardX, boardY, boardW, boardH, 10);
  ctx.fill();
  ctx.strokeStyle = '#3c4346';
  ctx.lineWidth = 5;
  ctx.stroke();

  ctx.clip();
  // Brushing: fine horizontal streaks of slightly varying lightness.
  const streakStep = Math.max(3, Math.floor(boardH / 90));
  for (let i = 0, y = boardY + 2; y < boardY + boardH; i += 1, y += streakStep) {
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(255, 255, 255, 0.07)' : 'rgba(20, 26, 28, 0.06)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(boardX, y);
    ctx.lineTo(boardX + boardW, y + ((i * 7) % 3) - 1);
    ctx.stroke();
  }
  // A few long scratches from years of knives.
  ctx.strokeStyle = 'rgba(225, 232, 234, 0.16)';
  ctx.lineWidth = 0.8;
  for (let i = 0; i < 6; i += 1) {
    const sx = boardX + boardW * ((i * 0.37 + 0.11) % 1);
    const sy = boardY + boardH * ((i * 0.53 + 0.2) % 1);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + boardW * 0.18, sy - boardH * (0.05 + (i % 3) * 0.03));
    ctx.stroke();
  }
  // Raised lip: light on the top edge, shadow on the bottom.
  const inset = 9;
  ctx.strokeStyle = 'rgba(235, 240, 241, 0.28)';
  ctx.lineWidth = 2;
  traceRoundedRect(ctx, boardX + inset, boardY + inset, boardW - inset * 2, boardH - inset * 2, 6);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  for (const [rx, ry] of [
    [boardX + 7, boardY + 7],
    [boardX + boardW - 7, boardY + 7],
    [boardX + 7, boardY + boardH - 7],
    [boardX + boardW - 7, boardY + boardH - 7],
  ] as const) {
    ctx.fillStyle = '#4a5255';
    ctx.beginPath();
    ctx.arc(rx, ry, 2.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.arc(rx - 0.7, ry - 0.7, 0.9, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawLampLight(ctx: CanvasRenderingContext2D, viewport: TuberViewport): void {
  const cx = viewport.tuberX + viewport.tuberSizePx * 0.6;
  const cy = viewport.tuberY + viewport.tuberSizePx * 0.4;
  const radius = viewport.tuberSizePx * 0.95;
  const light = ctx.createRadialGradient(cx, cy, radius * 0.1, cx, cy, radius);
  light.addColorStop(0, 'rgba(255, 228, 160, 0.26)');
  light.addColorStop(0.6, 'rgba(255, 214, 140, 0.1)');
  light.addColorStop(1, 'rgba(255, 214, 140, 0)');
  ctx.save();
  traceRoundedRect(ctx, viewport.boardX, viewport.boardY, viewport.boardW, viewport.boardH, 16);
  ctx.clip();
  ctx.fillStyle = light;
  ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
  ctx.restore();
}

/**
 * Draws the board (wood or steel), normal-shaded tuber sprite, particles, and tool cursor.
 */
export function renderCuttingBoardScene(
  ctx: CanvasRenderingContext2D,
  params: BoardRenderParams,
): void {
  const { width, height, tuberCanvas, activeTool, flipScaleX, showTuber, particles, cursor } =
    params;
  ctx.clearRect(0, 0, width, height);

  const viewport = computeTuberViewport(width, height);

  if (params.surface === 'steel') {
    drawSteelTray(ctx, viewport);
  } else {
    drawWoodBoard(ctx, viewport);
  }

  if (params.lampLit) {
    drawLampLight(ctx, viewport);
  }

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
