import {
  DEFAULT_TUBER_GRID_SIZE,
  DEFECT_KIND,
  type TuberSideBuffer,
  type TuberState,
} from '../potato/tuberBuffer';

export type ToolId = 'paring_knife' | 'bourgeois_peeler';

export interface ToolSpec {
  readonly id: ToolId;
  readonly brushRadiusCells: number;
  readonly baseCutPower: number;
  readonly speedCutMultiplier: number;
  readonly maxFleshCutDepthFromSurface: number;
}

export const TOOL_SPECS: Readonly<Record<ToolId, ToolSpec>> = {
  paring_knife: {
    id: 'paring_knife',
    brushRadiusCells: 4.5,
    baseCutPower: 22,
    speedCutMultiplier: 26,
    maxFleshCutDepthFromSurface: 255,
  },
  bourgeois_peeler: {
    id: 'bourgeois_peeler',
    brushRadiusCells: 7.2,
    baseCutPower: 26,
    speedCutMultiplier: 4,
    maxFleshCutDepthFromSurface: 6,
  },
};

export interface ToolStroke {
  readonly tool: ToolId;
  readonly fromX: number;
  readonly fromY: number;
  readonly toX: number;
  readonly toY: number;
  readonly speedNormalized: number;
}

export interface StrokeResult {
  readonly cellsTouched: number;
  readonly dirtRemoved: number;
  readonly skinRemoved: number;
  readonly fleshRemoved: number;
  readonly defectsClearedCells: number;
}

function clampUnit(value: number): number {
  if (value <= 0) {
    return 0;
  }
  if (value >= 1) {
    return 1;
  }
  return value;
}

function carveCell(
  side: TuberSideBuffer,
  idx: number,
  rawCutBudget: number,
  maxFleshDepthFromSurface: number,
  totals: {
    cellsTouched: number;
    dirtRemoved: number;
    skinRemoved: number;
    fleshRemoved: number;
    defectsClearedCells: number;
  },
): void {
  const startHeight = side.initialHeight[idx] ?? 0;
  const currentHeight = side.height[idx] ?? 0;
  if (startHeight === 0 || currentHeight === 0) {
    return;
  }

  let budget = rawCutBudget;
  if (budget <= 0) {
    return;
  }

  let touched = false;

  const dirt = side.dirtDepth[idx] ?? 0;
  if (dirt > 0 && budget > 0) {
    const stripDirt = Math.min(dirt, budget);
    side.dirtDepth[idx] = dirt - stripDirt;
    budget -= stripDirt;
    totals.dirtRemoved += stripDirt;
    touched = true;
  }

  const skin = side.skinDepth[idx] ?? 0;
  if (skin > 0 && budget > 0) {
    const stripSkin = Math.min(skin, budget);
    side.skinDepth[idx] = skin - stripSkin;
    budget -= stripSkin;
    totals.skinRemoved += stripSkin;
    touched = true;
  }

  if ((side.skinDepth[idx] ?? 0) === 0 && budget > 0) {
    const minAllowedHeight = Math.max(0, startHeight - maxFleshDepthFromSurface);
    const availableFleshToCut = Math.max(0, currentHeight - minAllowedHeight);
    const cutFlesh = Math.min(availableFleshToCut, budget);

    if (cutFlesh > 0) {
      side.height[idx] = currentHeight - cutFlesh;
      totals.fleshRemoved += cutFlesh;
      touched = true;

      const defectDepth = side.defectDepth[idx] ?? 0;
      const defectKind = side.defectKind[idx] ?? DEFECT_KIND.None;
      if (defectKind !== DEFECT_KIND.None && defectDepth > 0) {
        const nextDefectDepth = Math.max(0, defectDepth - cutFlesh);
        side.defectDepth[idx] = nextDefectDepth;
        if (nextDefectDepth === 0) {
          side.defectKind[idx] = DEFECT_KIND.None;
          totals.defectsClearedCells += 1;
        }
      }
    }
  }

  if (touched) {
    totals.cellsTouched += 1;
  }
}

/**
 * Applies a normalized [0, 1] blade stroke onto the currently active face of a tuber.
 */
export function applyToolStroke(tuber: TuberState, stroke: ToolStroke): StrokeResult {
  const side = tuber.sides[tuber.activeSide];
  const size = side.size;
  const spec = TOOL_SPECS[stroke.tool];

  const x0 = clampUnit(stroke.fromX) * (size - 1);
  const y0 = clampUnit(stroke.fromY) * (size - 1);
  const x1 = clampUnit(stroke.toX) * (size - 1);
  const y1 = clampUnit(stroke.toY) * (size - 1);

  const dx = x1 - x0;
  const dy = y1 - y0;
  const segmentLength = Math.sqrt(dx * dx + dy * dy);
  const gridScale = size / DEFAULT_TUBER_GRID_SIZE;
  const radius = Math.max(1.5, spec.brushRadiusCells * gridScale);
  const stepSpacing = Math.max(0.75, radius * 0.45);
  const stepCount = Math.max(1, Math.ceil(segmentLength / stepSpacing));

  const speed = clampUnit(stroke.speedNormalized);
  const cutPower = spec.baseCutPower + speed * spec.speedCutMultiplier;

  const rCeil = Math.ceil(radius);

  const cellMaxCut = new Uint8Array(size * size);

  for (let step = 0; step <= stepCount; step += 1) {
    const t = stepCount === 0 ? 0 : step / stepCount;
    const cx = x0 + dx * t;
    const cy = y0 + dy * t;
    const minY = Math.max(0, Math.floor(cy) - rCeil);
    const maxY = Math.min(size - 1, Math.ceil(cy) + rCeil);
    const minX = Math.max(0, Math.floor(cx) - rCeil);
    const maxX = Math.min(size - 1, Math.ceil(cx) + rCeil);

    for (let py = minY; py <= maxY; py += 1) {
      for (let px = minX; px <= maxX; px += 1) {
        const distSq = (px - cx) * (px - cx) + (py - cy) * (py - cy);
        if (distSq > radius * radius) {
          continue;
        }
        const falloff = 1 - Math.sqrt(distSq) / radius;
        const cutAmount = Math.max(1, Math.round(cutPower * (0.4 + 0.6 * falloff)));
        const idx = py * size + px;
        if (cutAmount > (cellMaxCut[idx] ?? 0)) {
          cellMaxCut[idx] = Math.min(255, cutAmount);
        }
      }
    }
  }

  const totals = {
    cellsTouched: 0,
    dirtRemoved: 0,
    skinRemoved: 0,
    fleshRemoved: 0,
    defectsClearedCells: 0,
  };

  for (let idx = 0; idx < cellMaxCut.length; idx += 1) {
    const cutBudget = cellMaxCut[idx] ?? 0;
    if (cutBudget > 0) {
      carveCell(side, idx, cutBudget, spec.maxFleshCutDepthFromSurface, totals);
    }
  }

  return totals;
}
