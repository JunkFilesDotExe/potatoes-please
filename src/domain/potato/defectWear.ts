import { DEFECT_KIND, type TuberSideBuffer } from './tuberBuffer';

/** A defect this shallow after a cut is gone: what's left is ordinary flesh. */
export const DEFECT_CLEAR_SNAP_DEPTH = 4;

/**
 * Wears a cell's defect down by the flesh just cut away over it. Returns true when the cut
 * cleared the defect from that cell.
 */
export function wearDefectCell(side: TuberSideBuffer, idx: number, cutFlesh: number): boolean {
  const defectDepth = side.defectDepth[idx] ?? 0;
  const defectKind = side.defectKind[idx] ?? DEFECT_KIND.None;
  if (defectKind === DEFECT_KIND.None || defectDepth <= 0 || cutFlesh <= 0) {
    return false;
  }
  const nextDefectDepth = Math.max(0, defectDepth - cutFlesh);
  if (nextDefectDepth <= DEFECT_CLEAR_SNAP_DEPTH) {
    side.defectDepth[idx] = 0;
    side.defectKind[idx] = DEFECT_KIND.None;
    return true;
  }
  side.defectDepth[idx] = nextDefectDepth;
  return false;
}
