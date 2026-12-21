import { describe, expect, it } from 'vitest';
import { CAREER_KEY, SETTINGS_KEY } from '../application/session/savedGame';
import { createBrowserStore } from './browserStore';

function fakeStorage(): Storage {
  const kept = new Map<string, string>();
  return {
    get length() {
      return kept.size;
    },
    clear: () => {
      kept.clear();
    },
    getItem: (key) => kept.get(key) ?? null,
    key: (index) => [...kept.keys()][index] ?? null,
    removeItem: (key) => {
      kept.delete(key);
    },
    setItem: (key, value) => {
      kept.set(key, value);
    },
  };
}

/** What the browser sends this tab when another tab writes local storage. */
function otherTabWrote(events: EventTarget, key: string, storageArea: Storage): void {
  const event = new Event('storage');
  Object.assign(event, { key, storageArea });
  events.dispatchEvent(event);
}

function pageShown(events: EventTarget, persisted: boolean): void {
  const event = new Event('pageshow');
  Object.assign(event, { persisted });
  events.dispatchEvent(event);
}

function setup(prefix = ''): {
  storage: Storage;
  events: EventTarget;
  store: ReturnType<typeof createBrowserStore>;
  told: () => number;
} {
  const storage = fakeStorage();
  const events = new EventTarget();
  const store = createBrowserStore(prefix, { storage, events });
  let count = 0;
  store.watchOtherTabs(() => {
    count += 1;
  });
  return { storage, events, store, told: () => count };
}

describe('browser store', () => {
  it('stops writing once another tab saves the same career', () => {
    const { storage, events, store, told } = setup();
    store.write(CAREER_KEY, 'mine');
    otherTabWrote(events, SETTINGS_KEY, storage);
    otherTabWrote(events, `dev:${CAREER_KEY}`, storage);
    otherTabWrote(events, CAREER_KEY, fakeStorage());
    expect(told()).toBe(0);
    store.write(CAREER_KEY, 'still mine');
    expect(storage.getItem(CAREER_KEY)).toBe('still mine');

    storage.setItem(CAREER_KEY, 'theirs');
    otherTabWrote(events, CAREER_KEY, storage);
    expect(told()).toBe(1);
    store.write(CAREER_KEY, 'stale');
    store.remove(CAREER_KEY);
    store.write(SETTINGS_KEY, 'stale settings');
    expect(storage.getItem(CAREER_KEY)).toBe('theirs');
    expect(storage.getItem(SETTINGS_KEY)).toBeNull();
    expect(store.read(CAREER_KEY)).toBe('theirs');
  });

  it('catches a newer save before writing, even without hearing of it', () => {
    const { storage, store, told } = setup();
    storage.setItem(CAREER_KEY, 'day 8');
    expect(store.read(CAREER_KEY)).toBe('day 8');
    // Another tab played on while this one slept, so no storage event arrived here.
    storage.setItem(CAREER_KEY, 'day 10');
    store.write(CAREER_KEY, 'day 8 again');
    expect(storage.getItem(CAREER_KEY)).toBe('day 10');
    expect(told()).toBe(1);
  });

  it('checks again when the page comes back from the back-forward cache', () => {
    const { storage, events, store, told } = setup();
    store.write(CAREER_KEY, 'mine');
    pageShown(events, true);
    expect(told()).toBe(0);
    storage.removeItem(CAREER_KEY);
    pageShown(events, false);
    expect(told()).toBe(0);
    pageShown(events, true);
    expect(told()).toBe(1);
  });

  it('tells a late listener at once, and keeps playtest saves apart', () => {
    const dev = setup('dev:');
    otherTabWrote(dev.events, CAREER_KEY, dev.storage);
    expect(dev.told()).toBe(0);
    otherTabWrote(dev.events, `dev:${CAREER_KEY}`, dev.storage);
    expect(dev.told()).toBe(1);
    let late = false;
    dev.store.watchOtherTabs(() => {
      late = true;
    });
    expect(late).toBe(true);
  });

  it('plays on without keeping anything where storage is refused', () => {
    const store = createBrowserStore('', { storage: null, events: null });
    store.write(CAREER_KEY, 'x');
    store.write(CAREER_KEY, 'y');
    expect(store.read(CAREER_KEY)).toBeNull();
    let told = false;
    store.watchOtherTabs(() => {
      told = true;
    });
    expect(told).toBe(false);
  });
});
