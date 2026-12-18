import { DEFECT_KIND, type TuberSideBuffer } from '../../domain/potato/tuberBuffer';
import type { VarietyId } from '../../domain/potato/variety';

interface RGB {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

const FLESH_COLORS: Readonly<Record<VarietyId, RGB>> = {
  young_yellow: { r: 248, g: 235, b: 170 },
  russet: { r: 238, g: 222, b: 162 },
  red_import: { r: 245, g: 232, b: 184 },
  sprouted: { r: 232, g: 214, b: 152 },
  green_contraband: { r: 234, g: 220, b: 156 },
};

const OUTER_SKIN_COLORS: Readonly<Record<VarietyId, RGB>> = {
  young_yellow: { r: 190, g: 144, b: 76 },
  russet: { r: 166, g: 121, b: 72 },
  red_import: { r: 156, g: 64, b: 56 },
  sprouted: { r: 152, g: 115, b: 72 },
  green_contraband: { r: 164, g: 124, b: 74 },
};

const RED_INNER_SKIN: RGB = { r: 208, g: 112, b: 96 };
const DIRT_COLOR: RGB = { r: 74, g: 52, b: 34 };
/** Dry, dusty tone for thin mud at a patch's edge; thick mud keeps the dark wet tone. */
const DUST_COLOR: RGB = { r: 118, g: 96, b: 72 };
const EYE_COLOR: RGB = { r: 44, g: 24, b: 12 };
const BRUISE_COLOR: RGB = { r: 104, g: 68, b: 64 };
const SOLANINE_COLOR: RGB = { r: 112, g: 158, b: 58 };
/** How strongly a defect under the skin shows through under the inspection lamp. */
const LAMP_SHOW_THROUGH = 0.34;

function clampByte(value: number): number {
  if (value <= 0) {
    return 0;
  }
  if (value >= 255) {
    return 255;
  }
  return Math.round(value);
}

function mixRgb(a: RGB, b: RGB, t: number): RGB {
  const clamped = Math.max(0, Math.min(1, t));
  return {
    r: a.r + (b.r - a.r) * clamped,
    g: a.g + (b.g - a.g) * clamped,
    b: a.b + (b.b - a.b) * clamped,
  };
}

/** Under the inspection lamp, a buried eye, bruise or green patch darkens the skin above it. */
function showThroughSkin(skin: RGB, side: TuberSideBuffer, idx: number): RGB {
  const defectKind = side.defectKind[idx] ?? DEFECT_KIND.None;
  if (defectKind === DEFECT_KIND.None || (side.defectDepth[idx] ?? 0) === 0) {
    return skin;
  }
  const tone =
    defectKind === DEFECT_KIND.Eye
      ? EYE_COLOR
      : defectKind === DEFECT_KIND.Bruise
        ? BRUISE_COLOR
        : SOLANINE_COLOR;
  return mixRgb(skin, tone, LAMP_SHOW_THROUGH);
}

export interface HeightfieldBlitter {
  blitToCanvas: (side: TuberSideBuffer, variety: VarietyId, lampLit?: boolean) => HTMLCanvasElement;
}

/**
 * Renders a TuberSideBuffer onto a reusable offscreen canvas using height-normal 3D shading.
 */
export function createHeightfieldBlitter(): HeightfieldBlitter {
  const offscreen = document.createElement('canvas');
  const offCtx = offscreen.getContext('2d');
  let cachedImageData: ImageData | null = null;
  let cachedSize = 0;

  return {
    blitToCanvas: (
      side: TuberSideBuffer,
      variety: VarietyId,
      lampLit = false,
    ): HTMLCanvasElement => {
      if (offCtx === null) {
        return offscreen;
      }

      const size = side.size;
      if (cachedSize !== size || cachedImageData === null) {
        offscreen.width = size;
        offscreen.height = size;
        cachedImageData = offCtx.createImageData(size, size);
        cachedSize = size;
      }

      const pixels = cachedImageData.data;
      const fleshBase = FLESH_COLORS[variety];
      const skinBase = OUTER_SKIN_COLORS[variety];

      const lightX = -0.44;
      const lightY = -0.54;
      const lightZ = 0.716;
      const normalStrength = 0.085;

      for (let y = 0; y < size; y += 1) {
        const rowOffset = y * size;
        for (let x = 0; x < size; x += 1) {
          const idx = rowOffset + x;
          const p = idx * 4;
          const h = side.height[idx] ?? 0;

          if (h === 0) {
            pixels[p] = 0;
            pixels[p + 1] = 0;
            pixels[p + 2] = 0;
            pixels[p + 3] = 0;
            continue;
          }

          const hL = x > 0 ? (side.height[idx - 1] ?? 0) : 0;
          const hR = x < size - 1 ? (side.height[idx + 1] ?? 0) : 0;
          const hU = y > 0 ? (side.height[idx - size] ?? 0) : 0;
          const hD = y < size - 1 ? (side.height[idx + size] ?? 0) : 0;

          const nx = (hL - hR) * normalStrength;
          const ny = (hU - hD) * normalStrength;
          const invLen = 1 / Math.sqrt(nx * nx + ny * ny + 1);
          const nDotL = Math.max(0.24, (nx * lightX + ny * lightY + lightZ) * invLen);

          const noise = side.surfaceNoise[idx] ?? 128;
          const skinDepth = side.skinDepth[idx] ?? 0;
          const dirtDepth = side.dirtDepth[idx] ?? 0;
          const startHeight = side.initialHeight[idx] ?? h;
          const cutAmount = Math.max(0, startHeight - h);

          let color: RGB = fleshBase;

          if (skinDepth > 0) {
            const camoFactor = (noise - 128) * 0.16;
            const activeSkin =
              variety === 'red_import' && skinDepth <= 22
                ? mixRgb(RED_INNER_SKIN, skinBase, skinDepth / 22)
                : skinBase;
            color = {
              r: activeSkin.r + camoFactor,
              g: activeSkin.g + camoFactor * 0.85,
              b: activeSkin.b + camoFactor * 0.7,
            };
            if (lampLit) {
              color = showThroughSkin(color, side, idx);
            }
          } else {
            const fleshGrain = (noise - 128) * 0.04;
            const gougeShade = Math.min(18, cutAmount * 0.25);
            color = {
              r: fleshBase.r + fleshGrain - gougeShade * 0.45,
              g: fleshBase.g + fleshGrain - gougeShade * 0.55,
              b: fleshBase.b + fleshGrain - gougeShade * 0.85,
            };

            const defectKind = side.defectKind[idx] ?? DEFECT_KIND.None;
            const defectDepth = side.defectDepth[idx] ?? 0;
            if (defectKind !== DEFECT_KIND.None && defectDepth > 0) {
              if (defectKind === DEFECT_KIND.Eye) {
                const depthRatio = 0.72 + 0.28 * Math.min(1, defectDepth / 34);
                color = mixRgb(color, EYE_COLOR, depthRatio);
              } else if (defectKind === DEFECT_KIND.Bruise) {
                const depthRatio = 0.64 + 0.28 * Math.min(1, defectDepth / 28);
                color = mixRgb(color, BRUISE_COLOR, depthRatio);
              } else if (defectKind === DEFECT_KIND.SolanineGreen) {
                const depthRatio = Math.min(0.92, 0.45 + defectDepth / 22);
                color = mixRgb(color, SOLANINE_COLOR, depthRatio);
              }
            }
          }

          if (dirtDepth > 0) {
            // Thin mud at a patch's edge stays translucent so patches feather into the skin.
            // Tuned to the generator's 3–22 mud depth range (`tuberGenerator.ts`).
            const dirtBlend = Math.min(0.9, 0.12 + dirtDepth / 18);
            const dirtSpeck = (noise - 128) * 0.14;
            const baseTone = mixRgb(DUST_COLOR, DIRT_COLOR, dirtDepth / 16);
            const dirtTone: RGB = {
              r: baseTone.r + dirtSpeck,
              g: baseTone.g + dirtSpeck,
              b: baseTone.b + dirtSpeck,
            };
            color = mixRgb(color, dirtTone, dirtBlend);
          }

          const spec = skinDepth === 0 && dirtDepth === 0 ? Math.pow(nDotL, 6) * 26 : 0;
          const shade = 0.34 + 0.76 * nDotL;

          pixels[p] = clampByte(color.r * shade + spec);
          pixels[p + 1] = clampByte(color.g * shade + spec);
          pixels[p + 2] = clampByte(color.b * shade + spec * 0.85);
          pixels[p + 3] = 255;
        }
      }

      offCtx.putImageData(cachedImageData, 0, 0);
      return offscreen;
    },
  };
}
