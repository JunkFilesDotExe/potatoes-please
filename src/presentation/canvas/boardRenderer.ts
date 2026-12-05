export interface StrokePoint {
  readonly x: number;
  readonly y: number;
}

function traceRoundedRect(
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

function drawTuberPath(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
): void {
  ctx.beginPath();
  ctx.moveTo(cx - rx * 0.96, cy - ry * 0.08);
  ctx.bezierCurveTo(
    cx - rx * 0.92,
    cy - ry * 0.98,
    cx - rx * 0.15,
    cy - ry * 1.04,
    cx + rx * 0.18,
    cy - ry * 0.92,
  );
  ctx.bezierCurveTo(
    cx + rx * 0.95,
    cy - ry * 0.76,
    cx + rx * 1.04,
    cy - ry * 0.05,
    cx + rx * 0.94,
    cy + ry * 0.36,
  );
  ctx.bezierCurveTo(
    cx + rx * 0.78,
    cy + ry * 0.98,
    cx + rx * 0.06,
    cy + ry * 1.02,
    cx - rx * 0.28,
    cy + ry * 0.94,
  );
  ctx.bezierCurveTo(
    cx - rx * 0.94,
    cy + ry * 0.82,
    cx - rx * 1.02,
    cy + ry * 0.34,
    cx - rx * 0.96,
    cy - ry * 0.08,
  );
  ctx.closePath();
}

/**
 * Draws the wooden cutting board, speckled potato silhouette, and peel stroke trails.
 */
export function renderBoardScene(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strokes: readonly (readonly StrokePoint[])[],
): void {
  ctx.clearRect(0, 0, width, height);

  const margin = Math.min(width, height) * 0.06;
  const boardX = margin;
  const boardY = margin;
  const boardW = Math.max(40, width - margin * 2);
  const boardH = Math.max(40, height - margin * 2);

  ctx.save();
  ctx.fillStyle = '#8b623f';
  traceRoundedRect(ctx, boardX, boardY, boardW, boardH, 16);
  ctx.fill();

  ctx.strokeStyle = '#604026';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.clip();
  ctx.strokeStyle = 'rgba(72, 45, 22, 0.24)';
  ctx.lineWidth = 1.5;
  const grainStep = Math.max(12, Math.floor(boardH / 16));
  for (let y = boardY + 10; y < boardY + boardH; y += grainStep) {
    ctx.beginPath();
    ctx.moveTo(boardX, y);
    ctx.bezierCurveTo(
      boardX + boardW * 0.33,
      y + 3,
      boardX + boardW * 0.66,
      y - 3,
      boardX + boardW,
      y + 1,
    );
    ctx.stroke();
  }
  ctx.restore();

  const cx = width * 0.5;
  const cy = height * 0.48;
  const rx = Math.min(width * 0.31, height * 0.3);
  const ry = rx * 0.78;

  ctx.save();
  ctx.fillStyle = 'rgba(20, 12, 6, 0.34)';
  drawTuberPath(ctx, cx + 6, cy + 10, rx, ry);
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawTuberPath(ctx, cx, cy, rx, ry);
  const skinGradient = ctx.createRadialGradient(
    cx - rx * 0.28,
    cy - ry * 0.32,
    rx * 0.12,
    cx,
    cy,
    rx * 1.15,
  );
  skinGradient.addColorStop(0, '#c89b62');
  skinGradient.addColorStop(0.65, '#9d7141');
  skinGradient.addColorStop(1, '#6f4b27');
  ctx.fillStyle = skinGradient;
  ctx.fill();
  ctx.clip();

  ctx.fillStyle = 'rgba(63, 40, 18, 0.32)';
  const speckleOffsets: readonly (readonly [number, number, number])[] = [
    [-0.45, -0.25, 3.2],
    [-0.18, 0.34, 2.5],
    [0.24, -0.38, 2.8],
    [0.48, 0.12, 3.5],
    [0.08, 0.06, 2.2],
    [-0.52, 0.22, 2.4],
  ];
  for (const [ox, oy, radius] of speckleOffsets) {
    ctx.beginPath();
    ctx.arc(cx + ox * rx, cy + oy * ry, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#f2df9f';
  ctx.lineWidth = Math.max(14, rx * 0.19);
  for (const stroke of strokes) {
    const first = stroke[0];
    if (first === undefined) {
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(first.x * width, first.y * height);
    for (let index = 1; index < stroke.length; index += 1) {
      const point = stroke[index];
      if (point !== undefined) {
        ctx.lineTo(point.x * width, point.y * height);
      }
    }
    if (stroke.length === 1) {
      ctx.lineTo(first.x * width + 0.1, first.y * height + 0.1);
    }
    ctx.stroke();
  }
  ctx.restore();
}
