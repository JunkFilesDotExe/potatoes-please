import {
  computeCoreHeightFloor,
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
  readonly fleshShaveBase: number;
  readonly fleshShaveSpeedMultiplier: number;
  readonly defectScoopBase: number;
  readonly defectScoopSpeedMultiplier: number;
  readonly maxFleshCutDepthFromSurface: number;
  /** Flesh a fast stroke (speed >= 0.55) nicks right after breaking the skin: the slowest... */
  readonly recklessNickMin: number;
  /** ...and the fastest. Zero for blades that stop at the skin. */
  readonly recklessNickMax: number;
}

export const TOOL_SPECS: Readonly<Record<ToolId, ToolSpec>> = {
  paring_knife: {
    id: 'paring_knife',
    brushRadiusCells: 4.8,
    baseCutPower: 22,
    speedCutMultiplier: 22,
    fleshShaveBase: 3,
    fleshShaveSpeedMultiplier: 9,
    defectScoopBase: 22,
    defectScoopSpeedMultiplier: 18,
    maxFleshCutDepthFromSurface: 255,
    recklessNickMin: 2,
    recklessNickMax: 6,
  },
  bourgeois_peeler: {
    id: 'bourgeois_peeler',
    brushRadiusCells: 10.5,
    baseCutPower: 26,
    speedCutMultiplier: 4,
    fleshShaveBase: 0,
    fleshShaveSpeedMultiplier: 0,
    defectScoopBase: 0,
    defectScoopSpeedMultiplier: 0,
    maxFleshCutDepthFromSurface: 0,
    recklessNickMin: 0,
    recklessNickMax: 0,
  },
};

/** The knife after the honed-knife blueprint: a keener edge that shaves less flesh per stroke. */
export const HONED_PARING_KNIFE: ToolSpec = {
  ...TOOL_SPECS.paring_knife,
  fleshShaveBase: 1.5,
  fleshShaveSpeedMultiplier: 5,
  recklessNickMin: 1,
  recklessNickMax: 3,
};

/**
 * Returns the blade a tool cuts with, given whether the player's knife has been honed.
 */
export function resolveToolSpec(tool: ToolId, honedKnife: boolean): ToolSpec {
  return tool === 'paring_knife' && honedKnife ? HONED_PARING_KNIFE : TOOL_SPECS[tool];
}

export interface ToolStroke {
  readonly tool: ToolId;
  readonly fromX: number;
  readonly fromY: number;
  readonly toX: number;
  readonly toY: number;
  readonly speedNormalized: number;
  readonly dragId?: number;
}

export interface StrokeResult {
  readonly cellsTouched: number;
  readonly dirtRemoved: number;
  readonly skinRemoved: number;
  readonly fleshRemoved: number;
  readonly defectsClearedCells: number;
}

const DEFECT_CLEAR_SNAP_DEPTH = 4;

interface DragTracker {
  dragId: number;
  appliedWeight: Uint8Array;
  peeledOuterInDrag: Uint8Array;
}

const dragTrackers = new WeakMap<TuberSideBuffer, DragTracker>();

function getDragTracker(side: TuberSideBuffer, dragId: number): DragTracker {
  const existing = dragTrackers.get(side);
  const expectedLength = side.size * side.size;
  if (existing === undefined || existing.appliedWeight.length !== expectedLength) {
    const created: DragTracker = {
      dragId,
      appliedWeight: new Uint8Array(expectedLength),
      peeledOuterInDrag: new Uint8Array(expectedLength),
    };
    dragTrackers.set(side, created);
    return created;
  }
  if (existing.dragId !== dragId) {
    existing.dragId = dragId;
    existing.appliedWeight.fill(0);
    existing.peeledOuterInDrag.fill(0);
  }
  return existing;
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
  weight: number,
  speed: number,
  spec: ToolSpec,
  tracker: DragTracker | null,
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
  if (startHeight === 0 || currentHeight === 0 || weight <= 0) {
    return;
  }

  let budget = Math.max(
    1,
    Math.round((spec.baseCutPower + speed * spec.speedCutMultiplier) * weight),
  );
  const dirt = side.dirtDepth[idx] ?? 0;
  const skin = side.skinDepth[idx] ?? 0;
  const hadOuterLayer = dirt > 0 || skin > 0;
  if (!hadOuterLayer && tracker !== null && (tracker.peeledOuterInDrag[idx] ?? 0) === 1) {
    return;
  }
  let touched = false;

  if (dirt > 0 && budget > 0) {
    const stripDirt = Math.min(dirt, budget);
    side.dirtDepth[idx] = dirt - stripDirt;
    budget -= stripDirt;
    totals.dirtRemoved += stripDirt;
    touched = true;
  }

  if (skin > 0 && budget > 0) {
    const stripSkin = Math.min(skin, budget);
    side.skinDepth[idx] = skin - stripSkin;
    budget -= stripSkin;
    totals.skinRemoved += stripSkin;
    touched = true;
  }

  if (hadOuterLayer && (side.skinDepth[idx] ?? 0) === 0 && tracker !== null) {
    tracker.peeledOuterInDrag[idx] = 1;
  }

  if ((side.skinDepth[idx] ?? 0) === 0) {
    const coreFloor = computeCoreHeightFloor(startHeight);
    const minAllowedHeight = Math.max(coreFloor, startHeight - spec.maxFleshCutDepthFromSurface);
    const availableFleshToCut = Math.max(0, currentHeight - minAllowedHeight);

    let fleshBudget = 0;
    if (availableFleshToCut > 0) {
      if (hadOuterLayer) {
        // Careful skin-stripping strokes stop at the skin/flesh boundary;
        // fast reckless slashes (speed >= 0.55) nick into fresh flesh.
        if (spec.recklessNickMax > 0 && speed >= 0.55 && budget > 0) {
          const speedRatio = (speed - 0.55) / 0.45;
          const nick =
            spec.recklessNickMin + speedRatio * (spec.recklessNickMax - spec.recklessNickMin);
          fleshBudget = Math.min(
            spec.recklessNickMax,
            Math.max(spec.recklessNickMin, Math.round(nick * weight)),
          );
        }
      } else {
        const defectDepth = side.defectDepth[idx] ?? 0;
        const defectKind = side.defectKind[idx] ?? DEFECT_KIND.None;
        if (defectKind !== DEFECT_KIND.None && defectDepth > 0 && spec.defectScoopBase > 0) {
          fleshBudget = Math.max(
            1,
            Math.round((spec.defectScoopBase + speed * spec.defectScoopSpeedMultiplier) * weight),
          );
        } else if (spec.fleshShaveBase > 0 || spec.fleshShaveSpeedMultiplier > 0) {
          fleshBudget = Math.max(
            1,
            Math.round((spec.fleshShaveBase + speed * spec.fleshShaveSpeedMultiplier) * weight),
          );
        }
      }
    }

    const cutFlesh = Math.min(availableFleshToCut, fleshBudget);
    if (cutFlesh > 0) {
      side.height[idx] = currentHeight - cutFlesh;
      totals.fleshRemoved += cutFlesh;
      touched = true;

      const defectDepth = side.defectDepth[idx] ?? 0;
      const defectKind = side.defectKind[idx] ?? DEFECT_KIND.None;
      if (defectKind !== DEFECT_KIND.None && defectDepth > 0) {
        const nextDefectDepth = Math.max(0, defectDepth - cutFlesh);
        if (nextDefectDepth <= DEFECT_CLEAR_SNAP_DEPTH) {
          side.defectDepth[idx] = 0;
          side.defectKind[idx] = DEFECT_KIND.None;
          totals.defectsClearedCells += 1;
        } else {
          side.defectDepth[idx] = nextDefectDepth;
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
export function applyToolStroke(
  tuber: TuberState,
  stroke: ToolStroke,
  honedKnife = false,
): StrokeResult {
  const spec = resolveToolSpec(stroke.tool, honedKnife);
  const side = tuber.sides[tuber.activeSide];
  const size = side.size;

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
  const rCeil = Math.ceil(radius);

  const cellMaxWeight = new Uint8Array(size * size);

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
        const weightByte = Math.max(1, Math.min(255, Math.round((0.45 + 0.55 * falloff) * 255)));
        const idx = py * size + px;
        if (weightByte > (cellMaxWeight[idx] ?? 0)) {
          cellMaxWeight[idx] = weightByte;
        }
      }
    }
  }

  const tracker = stroke.dragId !== undefined ? getDragTracker(side, stroke.dragId) : null;
  const totals = {
    cellsTouched: 0,
    dirtRemoved: 0,
    skinRemoved: 0,
    fleshRemoved: 0,
    defectsClearedCells: 0,
  };

  for (let idx = 0; idx < cellMaxWeight.length; idx += 1) {
    const weightByte = cellMaxWeight[idx] ?? 0;
    if (weightByte === 0) {
      continue;
    }

    let deltaByte = weightByte;
    if (tracker !== null) {
      const prevByte = tracker.appliedWeight[idx] ?? 0;
      if (weightByte <= prevByte) {
        continue;
      }
      deltaByte = weightByte - prevByte;
      tracker.appliedWeight[idx] = weightByte;
    }

    carveCell(side, idx, deltaByte / 255, speed, spec, tracker, totals);
  }

  return totals;
}
