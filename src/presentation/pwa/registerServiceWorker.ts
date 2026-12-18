import { cacheAudioMessage, type AudioFormat } from '../../sw/precachePlan';

/**
 * Installs the offline worker in production builds, then asks it to keep the clips in the one
 * encoding this browser plays. A browser without service workers simply stays online-only.
 */
export function registerServiceWorker(audioFormat: AudioFormat): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) {
    return;
  }
  const base = import.meta.env.BASE_URL;
  const register = (): void => {
    navigator.serviceWorker
      .register(`${base}sw.js`, { scope: base, updateViaCache: 'none' })
      .then(() => navigator.serviceWorker.ready)
      .then((registration) => {
        registration.active?.postMessage(cacheAudioMessage(audioFormat));
      })
      .catch(() => undefined);
  };
  // Wait for the page itself to finish loading, so the worker's downloads don't compete with it.
  if (document.readyState === 'complete') {
    register();
  } else {
    window.addEventListener('load', register, { once: true });
  }
}
