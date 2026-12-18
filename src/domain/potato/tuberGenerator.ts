import { createSeededRng, nextSeededInt } from '../engine/prng';
import { createMudField } from './mudNoise';
import {
  allocateSideArrays,
  computeCoreHeightFloor,
  DEFAULT_TUBER_GRID_SIZE,
  DEFECT_KIND,
  type DefectKind,
  type TuberSideBuffer,
  type TuberState,
} from './tuberBuffer';
import { POTATO_VARIETIES, type PotatoVarietySpec, type VarietyId } from './variety';

interface ShapeHarmonics {
  readonly rx: number;
  readonly ry: number;
  readonly rotation: number;
  readonly phase2: number;
  readonly phase3: number;
  readonly phase4: number;
  readonly lobeAmp: number;
  readonly maxHeight: number;
}

function clampByte(value: number): number {
  if (value <= 0) {
    return 0;
  }
  if (value >= 255) {
    return 255;
  }
  return Math.round(value);
}

function createShapeHarmonics(rng: () => number, spec: PotatoVarietySpec): ShapeHarmonics {
  const baseRadius = 0.38 + rng() * 0.04;
  return {
    rx: baseRadius,
    ry: baseRadius * (spec.aspectRatio + (rng() - 0.5) * 0.06),
    rotation: (rng() - 0.5) * 0.45,
    phase2: rng() * Math.PI * 2,
    phase3: rng() * Math.PI * 2,
    phase4: rng() * Math.PI * 2,
    lobeAmp: spec.lobeAmplitude,
    maxHeight: 176 + Math.floor(rng() * 34),
  };
}

function evaluateRadialNormalized(
  nx: number,
  ny: number,
  shape: ShapeHarmonics,
  mirrorX: boolean,
): number {
  const sx = mirrorX ? -nx : nx;
  const cosR = Math.cos(shape.rotation);
  const sinR = Math.sin(shape.rotation);
  const rxCoord = sx * cosR + ny * sinR;
  const ryCoord = -sx * sinR + ny * cosR;

  const angle = Math.atan2(ryCoord, rxCoord);
  const modulation =
    1 +
    shape.lobeAmp * 0.55 * Math.cos(2 * angle + shape.phase2) +
    shape.lobeAmp * 0.45 * Math.cos(3 * angle + shape.phase3) +
    shape.lobeAmp * 0.25 * Math.cos(4 * angle + shape.phase4);

  const ux = rxCoord / (shape.rx * modulation);
  const uy = ryCoord / (shape.ry * modulation);
  return Math.sqrt(ux * ux + uy * uy);
}

interface PlacedDefect {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

function stampDefectCluster(
  arrays: ReturnType<typeof allocateSideArrays>,
  size: number,
  rng: () => number,
  kind: DefectKind,
  radiusCells: number,
  peakDepth: number,
  placedCenters: PlacedDefect[],
): void {
  const maxAttempts = 36;
  const minGap = Math.max(3, 4 * (size / DEFAULT_TUBER_GRID_SIZE));
  let centerX = 0;
  let centerY = 0;
  let found = false;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const candidateX = Math.floor(size * (0.24 + rng() * 0.52));
    const candidateY = Math.floor(size * (0.24 + rng() * 0.52));
    const idx = candidateY * size + candidateX;
    const cellHeight = arrays.initialHeight[idx] ?? 0;
    const carvableDepth = cellHeight - computeCoreHeightFloor(cellHeight);
    const overlapsExisting = placedCenters.some((prev) => {
      const dx = candidateX - prev.x;
      const dy = candidateY - prev.y;
      const minDistance = radiusCells + prev.radius + minGap;
      return dx * dx + dy * dy < minDistance * minDistance;
    });
    if (
      !overlapsExisting &&
      carvableDepth >= peakDepth + 8 &&
      (arrays.defectKind[idx] ?? DEFECT_KIND.None) === DEFECT_KIND.None
    ) {
      centerX = candidateX;
      centerY = candidateY;
      found = true;
      break;
    }
  }

  if (!found) {
    return;
  }
  placedCenters.push({ x: centerX, y: centerY, radius: radiusCells });

  const rCeil = Math.ceil(radiusCells);
  for (let dy = -rCeil; dy <= rCeil; dy += 1) {
    const y = centerY + dy;
    if (y < 0 || y >= size) {
      continue;
    }
    for (let dx = -rCeil; dx <= rCeil; dx += 1) {
      const x = centerX + dx;
      if (x < 0 || x >= size) {
        continue;
      }
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > radiusCells) {
        continue;
      }
      const idx = y * size + x;
      const cellHeight = arrays.initialHeight[idx] ?? 0;
      if (cellHeight <= 16) {
        continue;
      }

      const t = 1 - dist / radiusCells;
      const shapedFalloff = kind === DEFECT_KIND.Eye ? t * t : Math.sqrt(t);
      const maxCarvableDepth = Math.max(0, cellHeight - computeCoreHeightFloor(cellHeight) - 2);
      if (maxCarvableDepth < 6) {
        continue;
      }
      const localDepth = Math.min(maxCarvableDepth, Math.max(6, Math.round(peakDepth * shapedFalloff)));
      const existingDepth = arrays.defectDepth[idx] ?? 0;

      if (localDepth > existingDepth) {
        arrays.defectKind[idx] = kind;
        arrays.defectDepth[idx] = clampByte(localDepth);
      }
    }
  }
}

/**
 * Mud depth range. The board renderer's mud blend and tint are tuned to it, so change them together
 * (`heightfieldBlitter.ts`).
 */
const MUD_MIN_DEPTH = 3;
const MUD_MAX_DEPTH = 22;
/** Per-cell jitter at patch edges, as a share of the density range above the cut-off. */
const MUD_EDGE_GRAIN = 0.25;

/**
 * Covers about the requested share of the tuber's cells with mud, taking the densest cells of the
 * noise field, so patches are thickest at their centres and thin out towards slightly ragged edges.
 * `mudDensity` is negative outside the tuber; `grain` holds one seeded value in [0, 1) per cell.
 * Returns the number of muddy cells.
 */
function applyMudPatches(
  dirtDepth: Uint8Array,
  mudDensity: Float32Array,
  grain: Float32Array,
  coverage: number,
): number {
  const inside = mudDensity.filter((density) => density >= 0).sort();
  if (inside.length === 0 || coverage <= 0) {
    return 0;
  }
  const thresholdIndex = Math.max(0, Math.min(inside.length - 1, Math.floor((1 - coverage) * inside.length)));
  const threshold = inside[thresholdIndex] ?? 0;
  const peak = inside[inside.length - 1] ?? 0;
  const span = Math.max(1e-6, peak - threshold);

  let muddyCells = 0;
  for (let idx = 0; idx < mudDensity.length; idx += 1) {
    const density = mudDensity[idx] ?? -1;
    if (density < 0) {
      continue;
    }
    // Jitter scales with the density range so low-coverage varieties keep solid patches, not specks.
    const score = density + MUD_EDGE_GRAIN * span * ((grain[idx] ?? 0.5) - 0.5);
    if (score < threshold) {
      continue;
    }
    const t = Math.min(1, (score - threshold) / span);
    // Ease out so depth climbs quickly from a thin rim to a solid core.
    const thickness = Math.sqrt(t);
    dirtDepth[idx] = clampByte(MUD_MIN_DEPTH + thickness * (MUD_MAX_DEPTH - MUD_MIN_DEPTH));
    muddyCells += 1;
  }
  return muddyCells;
}

function buildSideBuffer(
  size: number,
  rng: () => number,
  spec: PotatoVarietySpec,
  shape: ShapeHarmonics,
  mirrorX: boolean,
): TuberSideBuffer {
  const arrays = allocateSideArrays(size);
  const mudField = createMudField(rng);
  const mudDensity = new Float32Array(size * size).fill(-1);
  const mudGrain = new Float32Array(size * size);
  const lenticelThreshold = 0.94;

  let initialSkinCells = 0;
  let initialFleshMass = 0;

  for (let y = 0; y < size; y += 1) {
    const ny = (y + 0.5) / size - 0.5;
    for (let x = 0; x < size; x += 1) {
      const nx = (x + 0.5) / size - 0.5;
      const idx = y * size + x;
      const rNorm = evaluateRadialNormalized(nx, ny, shape, mirrorX);

      if (rNorm >= 1) {
        continue;
      }

      const domeByte = clampByte(
        Math.max(12, Math.round(shape.maxHeight * Math.sqrt(1 - rNorm * rNorm))),
      );
      arrays.initialHeight[idx] = domeByte;
      arrays.height[idx] = domeByte;
      initialFleshMass += domeByte;

      const skinJitter = Math.round((rng() - 0.5) * 4);
      const skinThickness = Math.max(8, spec.baseSkinDepth + skinJitter);
      arrays.skinDepth[idx] = clampByte(skinThickness);
      initialSkinCells += 1;

      mudDensity[idx] = mudField(nx, ny);
      mudGrain[idx] = rng();

      const baseSpeckle = 96 + Math.floor(rng() * 72);
      const isLenticel = rng() > lenticelThreshold;
      arrays.surfaceNoise[idx] = clampByte(isLenticel ? 32 + Math.floor(rng() * 44) : baseSpeckle);
    }
  }

  const initialDirtCells = applyMudPatches(arrays.dirtDepth, mudDensity, mudGrain, spec.dirtCoverage);

  const gridScale = size / DEFAULT_TUBER_GRID_SIZE;
  const placedDefects: PlacedDefect[] = [];

  const eyeCount = nextSeededInt(rng, spec.eyeCountRange[0], spec.eyeCountRange[1] + 1);
  for (let i = 0; i < eyeCount; i += 1) {
    stampDefectCluster(
      arrays,
      size,
      rng,
      DEFECT_KIND.Eye,
      Math.max(2, (4.2 + rng() * 1.8) * gridScale),
      32 + rng() * 20,
      placedDefects,
    );
  }

  const bruiseCount = nextSeededInt(rng, spec.bruiseCountRange[0], spec.bruiseCountRange[1] + 1);
  for (let i = 0; i < bruiseCount; i += 1) {
    stampDefectCluster(
      arrays,
      size,
      rng,
      DEFECT_KIND.Bruise,
      Math.max(2.5, (6.5 + rng() * 3.5) * gridScale),
      20 + rng() * 14,
      placedDefects,
    );
  }

  for (let i = 0; i < spec.solaninePatchCount; i += 1) {
    stampDefectCluster(
      arrays,
      size,
      rng,
      DEFECT_KIND.SolanineGreen,
      Math.max(3, (9 + rng() * 5) * gridScale),
      12 + rng() * 8,
      placedDefects,
    );
  }

  let initialSolanineCells = 0;
  for (let i = 0; i < arrays.defectKind.length; i += 1) {
    if (arrays.defectKind[i] === DEFECT_KIND.SolanineGreen) {
      initialSolanineCells += 1;
    }
  }

  return {
    size,
    ...arrays,
    initialDirtCells,
    initialSkinCells,
    initialFleshMass,
    initialSolanineCells,
  };
}

/**
 * Procedurally generates a deterministic two-sided heightfield potato for the given variety.
 */
export function generateTuber(
  variety: VarietyId,
  seed: number,
  gridSize = DEFAULT_TUBER_GRID_SIZE,
): TuberState {
  const spec = POTATO_VARIETIES[variety];
  const rng = createSeededRng(seed);
  const shape = createShapeHarmonics(rng, spec);

  const front = buildSideBuffer(gridSize, rng, spec, shape, false);
  const back = buildSideBuffer(gridSize, rng, spec, shape, true);

  return {
    seed,
    variety,
    activeSide: 'front',
    sides: {
      front,
      back,
    },
  };
}
