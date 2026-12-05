import { DEFECT_KIND, type TuberSideBuffer, type TuberState } from './tuberBuffer';

export interface TuberSideSummary {
  readonly totalTuberCells: number;
  readonly dirtCellsRemaining: number;
  readonly dirtRemainingRatio: number;
  readonly skinCellsRemaining: number;
  readonly skinRemainingRatio: number;
  readonly fleshLostMass: number;
  readonly fleshWasteRatio: number;
  readonly exposedEyeCells: number;
  readonly exposedBruiseCells: number;
  readonly exposedSolanineCells: number;
  readonly exposedDefectCells: number;
  readonly hiddenDefectCells: number;
  readonly hiddenSolanineCells: number;
  readonly remainingSolanineCells: number;
  readonly initialSolanineCells: number;
}

export interface TuberSummary {
  readonly front: TuberSideSummary;
  readonly back: TuberSideSummary;
  readonly dirtRemainingRatio: number;
  readonly skinRemainingRatio: number;
  readonly fleshWasteRatio: number;
  readonly exposedEyeCells: number;
  readonly exposedBruiseCells: number;
  readonly exposedSolanineCells: number;
  readonly exposedDefectCells: number;
  readonly hiddenDefectCells: number;
  readonly remainingSolanineCells: number;
  readonly initialSolanineCells: number;
}

/**
 * Computes dirt, skin, flesh-waste, and defect metrics directly from one side buffer.
 */
export function summarizeTuberSide(side: TuberSideBuffer): TuberSideSummary {
  let dirtCellsRemaining = 0;
  let skinCellsRemaining = 0;
  let fleshLostMass = 0;
  let exposedEyeCells = 0;
  let exposedBruiseCells = 0;
  let exposedSolanineCells = 0;
  let hiddenDefectCells = 0;
  let hiddenSolanineCells = 0;

  const cellCount = side.initialHeight.length;
  for (let i = 0; i < cellCount; i += 1) {
    const startHeight = side.initialHeight[i] ?? 0;
    if (startHeight === 0) {
      continue;
    }

    const currentHeight = side.height[i] ?? 0;
    if (startHeight > currentHeight) {
      fleshLostMass += startHeight - currentHeight;
    }

    if ((side.dirtDepth[i] ?? 0) > 0) {
      dirtCellsRemaining += 1;
    }

    const skinDepth = side.skinDepth[i] ?? 0;
    if (skinDepth > 0) {
      skinCellsRemaining += 1;
    }

    const defectKind = side.defectKind[i] ?? DEFECT_KIND.None;
    const defectDepth = side.defectDepth[i] ?? 0;
    if (defectKind !== DEFECT_KIND.None && defectDepth > 0) {
      if (skinDepth > 0) {
        hiddenDefectCells += 1;
        if (defectKind === DEFECT_KIND.SolanineGreen) {
          hiddenSolanineCells += 1;
        }
      } else if (defectKind === DEFECT_KIND.Eye) {
        exposedEyeCells += 1;
      } else if (defectKind === DEFECT_KIND.Bruise) {
        exposedBruiseCells += 1;
      } else if (defectKind === DEFECT_KIND.SolanineGreen) {
        exposedSolanineCells += 1;
      }
    }
  }

  const exposedDefectCells = exposedEyeCells + exposedBruiseCells + exposedSolanineCells;
  const remainingSolanineCells = exposedSolanineCells + hiddenSolanineCells;

  return {
    totalTuberCells: side.initialSkinCells,
    dirtCellsRemaining,
    dirtRemainingRatio:
      side.initialDirtCells > 0 ? dirtCellsRemaining / side.initialDirtCells : 0,
    skinCellsRemaining,
    skinRemainingRatio:
      side.initialSkinCells > 0 ? skinCellsRemaining / side.initialSkinCells : 0,
    fleshLostMass,
    fleshWasteRatio: side.initialFleshMass > 0 ? fleshLostMass / side.initialFleshMass : 0,
    exposedEyeCells,
    exposedBruiseCells,
    exposedSolanineCells,
    exposedDefectCells,
    hiddenDefectCells,
    hiddenSolanineCells,
    remainingSolanineCells,
    initialSolanineCells: side.initialSolanineCells,
  };
}

/**
 * Summarizes both front and back faces of a tuber as a single source of truth for grading and HUD.
 */
export function summarizeTuber(tuber: TuberState): TuberSummary {
  const front = summarizeTuberSide(tuber.sides.front);
  const back = summarizeTuberSide(tuber.sides.back);

  const totalInitialDirt = tuber.sides.front.initialDirtCells + tuber.sides.back.initialDirtCells;
  const totalInitialSkin = tuber.sides.front.initialSkinCells + tuber.sides.back.initialSkinCells;
  const totalInitialFlesh = tuber.sides.front.initialFleshMass + tuber.sides.back.initialFleshMass;

  return {
    front,
    back,
    dirtRemainingRatio:
      totalInitialDirt > 0
        ? (front.dirtCellsRemaining + back.dirtCellsRemaining) / totalInitialDirt
        : 0,
    skinRemainingRatio:
      totalInitialSkin > 0
        ? (front.skinCellsRemaining + back.skinCellsRemaining) / totalInitialSkin
        : 0,
    fleshWasteRatio:
      totalInitialFlesh > 0
        ? (front.fleshLostMass + back.fleshLostMass) / totalInitialFlesh
        : 0,
    exposedEyeCells: front.exposedEyeCells + back.exposedEyeCells,
    exposedBruiseCells: front.exposedBruiseCells + back.exposedBruiseCells,
    exposedSolanineCells: front.exposedSolanineCells + back.exposedSolanineCells,
    exposedDefectCells: front.exposedDefectCells + back.exposedDefectCells,
    hiddenDefectCells: front.hiddenDefectCells + back.hiddenDefectCells,
    remainingSolanineCells: front.remainingSolanineCells + back.remainingSolanineCells,
    initialSolanineCells: front.initialSolanineCells + back.initialSolanineCells,
  };
}
