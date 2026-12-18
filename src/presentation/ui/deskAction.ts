/** How the desk should react to a session action besides taking its snapshot. */
export interface DeskActionOptions {
  /** Repaint the potato (default true). */
  readonly bumpRevision?: boolean;
  /** Close the memo, the dev tools and any citation slip. */
  readonly resetOverlays?: boolean;
  /** Bring back a citation slip the player had dismissed. */
  readonly clearCitation?: boolean;
  /** The focused control is leaving with an overlay; land keyboard users at the top of the desk. */
  readonly refocusDesk?: boolean;
}

/** Whether keyboard focus sits inside the evening overlay that is about to close. */
export function hasFocusInEveningOverlay(): boolean {
  return document.activeElement?.closest('.day-complete-overlay') != null;
}
