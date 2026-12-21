import { CAREER_KEY, type SaveStore } from '../application/session/savedGame';

/** A save store that also says when another tab has saved the same career. */
export interface BrowserStore extends SaveStore {
  /**
   * Calls `listener` once another tab has saved this career, straight away if that has already
   * happened. Returns a remover.
   */
  readonly watchOtherTabs: (listener: () => void) => () => void;
}

/** Where the store lives; the browser's own by default, a stand-in in tests. */
export interface StoreSource {
  readonly storage: Storage | null;
  readonly events: EventTarget | null;
}

function browserSource(): StoreSource {
  try {
    return { storage: window.localStorage, events: window };
  } catch {
    return { storage: null, events: null };
  }
}

function safeRead(storage: Storage | null, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/**
 * Keeps saves in the browser's local storage, each key behind `prefix`. Private windows and
 * locked-down browsers can refuse it, or throw on any touch; then the game simply plays without
 * keeping anything.
 *
 * Only one tab keeps a career. This tab remembers the career it last read or wrote; once the
 * stored one is something else, another tab has saved since, and this tab writes nothing more, so
 * it can never put an older career over a newer one. It notices on the browser's storage event,
 * on coming back from the back-forward cache, and, for a tab that slept through both, before its
 * next write.
 */
export function createBrowserStore(
  prefix = '',
  source: StoreSource = browserSource(),
): BrowserStore {
  const { storage, events } = source;
  const careerKey = prefix + CAREER_KEY;
  let known = safeRead(storage, careerKey);
  let overtaken = false;
  const listeners = new Set<() => void>();

  const overtake = (): void => {
    if (!overtaken) {
      overtaken = true;
      listeners.forEach((listener) => {
        listener();
      });
    }
  };
  const checkStillOurs = (): boolean => {
    if (!overtaken && safeRead(storage, careerKey) !== known) {
      overtake();
    }
    return !overtaken;
  };

  // The browser tells only the other tabs about a write, never the one that made it.
  events?.addEventListener('storage', (event) => {
    const { key, storageArea } = event as StorageEvent;
    if (key === careerKey && storageArea === storage) {
      overtake();
    }
  });
  events?.addEventListener('pageshow', (event) => {
    if ((event as PageTransitionEvent).persisted) {
      checkStillOurs();
    }
  });

  return {
    read: (key) => {
      const value = safeRead(storage, prefix + key);
      if (prefix + key === careerKey && !overtaken) {
        known = value;
      }
      return value;
    },
    write: (key, value) => {
      if (storage === null || !checkStillOurs()) {
        return;
      }
      try {
        storage.setItem(prefix + key, value);
        if (prefix + key === careerKey) {
          known = value;
        }
      } catch {
        // A full or refused store only means this visit isn't kept.
      }
    },
    remove: (key) => {
      if (storage === null || !checkStillOurs()) {
        return;
      }
      try {
        storage.removeItem(prefix + key);
        if (prefix + key === careerKey) {
          known = null;
        }
      } catch {
        // Nothing kept, nothing to forget.
      }
    },
    watchOtherTabs: (listener) => {
      listeners.add(listener);
      if (overtaken) {
        listener();
      }
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
