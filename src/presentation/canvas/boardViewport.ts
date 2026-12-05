export interface TuberViewport {
  readonly boardX: number;
  readonly boardY: number;
  readonly boardW: number;
  readonly boardH: number;
  readonly tuberSizePx: number;
  readonly tuberX: number;
  readonly tuberY: number;
}

/**
 * Computes the single-source-of-truth cutting board and tuber square geometry in CSS pixels.
 */
export function computeTuberViewport(cssWidth: number, cssHeight: number): TuberViewport {
  const margin = Math.min(cssWidth, cssHeight) * 0.045;
  const boardX = margin;
  const boardY = margin;
  const boardW = Math.max(40, cssWidth - margin * 2);
  const boardH = Math.max(40, cssHeight - margin * 2);
  const tuberSizePx = Math.max(32, Math.min(boardW * 0.94, boardH * 0.94));
  const tuberX = boardX + (boardW - tuberSizePx) * 0.5;
  const tuberY = boardY + (boardH - tuberSizePx) * 0.5;

  return {
    boardX,
    boardY,
    boardW,
    boardH,
    tuberSizePx,
    tuberX,
    tuberY,
  };
}

/**
 * Maps a canvas-local CSS pixel point into normalized [0, 1] tuber buffer space.
 */
export function canvasPointToTuberNormalized(
  viewport: TuberViewport,
  localX: number,
  localY: number,
): { readonly x: number; readonly y: number } {
  return {
    x: (localX - viewport.tuberX) / viewport.tuberSizePx,
    y: (localY - viewport.tuberY) / viewport.tuberSizePx,
  };
}

/**
 * Traces a rounded rectangle path compatible with all Canvas 2D implementations.
 */
export function traceRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width * 0.5, height * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.arcTo(x + width, y, x + width, y + r, r);
  ctx.lineTo(x + width, y + height - r);
  ctx.arcTo(x + width, y + height, x + width - r, y + height, r);
  ctx.lineTo(x + r, y + height);
  ctx.arcTo(x, y + height, x, y + height - r, r);
  ctx.lineTo(x, y + r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
}
