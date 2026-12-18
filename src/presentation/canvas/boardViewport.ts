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
 * Board height kept clear for the clipboard in the top corner and the knobs in the bottom corners,
 * so they don't sit on the potato when the board is short and wide. Keep in step with app.css.
 */
export const BOARD_TOP_RESERVE_PX = 84;
export const BOARD_BOTTOM_RESERVE_PX = 72;
/**
 * Share of the tuber square that may still slide under those bands: the potato never fills the
 * square's outer edges, so its top and bottom tenth are empty board.
 */
const TUBER_SQUARE_FILL = 0.8;

/**
 * Computes the single-source-of-truth cutting board and tuber square geometry in CSS pixels.
 */
export function computeTuberViewport(cssWidth: number, cssHeight: number): TuberViewport {
  const margin = Math.min(cssWidth, cssHeight) * 0.045;
  const boardX = margin;
  const boardY = margin;
  const boardW = Math.max(40, cssWidth - margin * 2);
  const boardH = Math.max(40, cssHeight - margin * 2);
  const clearH = boardH - BOARD_TOP_RESERVE_PX - BOARD_BOTTOM_RESERVE_PX;
  const tuberSizePx = Math.max(
    32,
    Math.min(boardW * 0.94, boardH * 0.94, Math.max(boardH * 0.6, clearH / TUBER_SQUARE_FILL)),
  );
  const tuberX = boardX + (boardW - tuberSizePx) * 0.5;
  // Centre the square between the bands, but never push it off the board.
  const centredY = boardY + BOARD_TOP_RESERVE_PX + (clearH - tuberSizePx) * 0.5;
  const tuberY = Math.min(boardY + boardH - tuberSizePx, Math.max(boardY, centredY));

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
