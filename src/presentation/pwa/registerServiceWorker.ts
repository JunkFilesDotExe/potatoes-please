import { cacheAudioMessage, SKIP_WAITING_MESSAGE, type AudioFormat } from '../../sw/precachePlan';
import { reloadsAfterTakeover, takesOverAtStart } from './updatePolicy';

/**
 * Installs the offline worker in production builds and asks it to keep the clips in the one
 * encoding this browser plays. A browser without service workers simply stays online-only.
 *
 * Updates: the worker is checked again whenever the game comes back to the screen, since a phone
 * may resume it for weeks without a fresh load. A new version found then waits for the next start
 * (see `updatePolicy`).
 */
export function registerServiceWorker(audioFormat: AudioFormat): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) {
    return;
  }
  const { serviceWorker } = navigator;
  const base = import.meta.env.BASE_URL;

  let askedToTakeOver = false;
  let playerActed = false;
  const noteAction = (): void => {
    playerActed = true;
  };
  window.addEventListener('pointerdown', noteAction, { capture: true, once: true });
  window.addEventListener('keydown', noteAction, { capture: true, once: true });
  serviceWorker.addEventListener('controllerchange', () => {
    const reload = reloadsAfterTakeover(askedToTakeOver, playerActed);
    askedToTakeOver = false;
    if (reload) {
      window.location.reload();
    }
  });

  // Right away, without waiting on the browser's own update check: a version that an earlier
  // visit found and left waiting takes over now, before the player has done anything.
  serviceWorker
    .getRegistration(base)
    .then((existing) => {
      const waiting = existing?.waiting ?? null;
      if (waiting !== null && takesOverAtStart(true, serviceWorker.controller !== null)) {
        askedToTakeOver = true;
        waiting.postMessage(SKIP_WAITING_MESSAGE);
      }
    })
    .catch(() => undefined);

  const register = async (): Promise<void> => {
    const registration = await serviceWorker.register(`${base}sw.js`, {
      scope: base,
      updateViaCache: 'none',
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        registration.update().catch(() => undefined);
      }
    });
    const ready = await serviceWorker.ready;
    ready.active?.postMessage(cacheAudioMessage(audioFormat));
  };
  // Wait for the page itself to finish loading, so the worker's downloads don't compete with it.
  const start = (): void => {
    register().catch(() => undefined);
  };
  if (document.readyState === 'complete') {
    start();
  } else {
    window.addEventListener('load', start, { once: true });
  }
}
