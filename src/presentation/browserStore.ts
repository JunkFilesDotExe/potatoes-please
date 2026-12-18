import type { SaveStore } from '../application/session/savedGame';

/**
 * Keeps saves in the browser's local storage. Private windows and locked-down browsers can refuse
 * it, or throw on any touch; then the game simply plays without keeping anything.
 */
export function createBrowserStore(): SaveStore {
  let storage: Storage | null = null;
  try {
    storage = window.localStorage;
  } catch {
    storage = null;
  }
  return {
    read: (key) => {
      try {
        return storage?.getItem(key) ?? null;
      } catch {
        return null;
      }
    },
    write: (key, value) => {
      try {
        storage?.setItem(key, value);
      } catch {
        // A full or refused store only means this visit isn't kept.
      }
    },
    remove: (key) => {
      try {
        storage?.removeItem(key);
      } catch {
        // Nothing kept, nothing to forget.
      }
    },
  };
}
