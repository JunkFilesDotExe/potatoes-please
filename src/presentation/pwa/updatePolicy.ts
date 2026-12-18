/**
 * When a new version of the game takes over. Only a version that was already waiting when the
 * game started may take over, and only for a page that an older version already runs; a version
 * found later waits for the next start. The page then reloads into the new version, unless the
 * player has already touched the game, in which case this visit keeps the code it started with.
 */
export function takesOverAtStart(waitingAtStart: boolean, controlled: boolean): boolean {
  return waitingAtStart && controlled;
}

export function reloadsAfterTakeover(askedToTakeOver: boolean, playerActed: boolean): boolean {
  return askedToTakeOver && !playerActed;
}
