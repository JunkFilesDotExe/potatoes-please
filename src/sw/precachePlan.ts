/** The two encodings every clip ships in; a browser plays one of them. */
export type AudioFormat = 'ogg' | 'm4a';

/** What the page sends the worker once it knows which encoding this browser plays. */
export interface CacheAudioMessage {
  readonly type: 'cache-audio';
  readonly format: AudioFormat;
}

/** What the page sends a version that was already waiting at startup, so it takes over now. */
export interface SkipWaitingMessage {
  readonly type: 'skip-waiting';
}

export type WorkerMessage = CacheAudioMessage | SkipWaitingMessage;

export function cacheAudioMessage(format: AudioFormat): CacheAudioMessage {
  return { type: 'cache-audio', format };
}

export const SKIP_WAITING_MESSAGE: SkipWaitingMessage = { type: 'skip-waiting' };

/** Reads a message from the page, or null when it isn't one the worker understands. */
export function readWorkerMessage(data: unknown): WorkerMessage | null {
  if (typeof data !== 'object' || data === null) {
    return null;
  }
  const { type, format } = data as Readonly<Record<string, unknown>>;
  if (type === 'skip-waiting') {
    return SKIP_WAITING_MESSAGE;
  }
  return type === 'cache-audio' && (format === 'ogg' || format === 'm4a')
    ? cacheAudioMessage(format)
    : null;
}

/**
 * The start of every cache name for one copy of the game. It carries the worker's scope, so two
 * copies on the same site (another folder, a fork) never drop each other's caches.
 */
export function cachePrefixFor(scope: string): string {
  return `potatoes:${scope}:`;
}

/** The clips this browser will actually ask for: one encoding, never both. */
export function audioForFormat(paths: readonly string[], format: AudioFormat): readonly string[] {
  return paths.filter((path) => path.endsWith(`.${format}`));
}

/** This copy's caches from older versions, to drop once a new version takes over. */
export function staleCaches(
  names: readonly string[],
  prefix: string,
  keep: readonly string[],
): readonly string[] {
  return names.filter((name) => name.startsWith(prefix) && !keep.includes(name));
}

/**
 * How the worker answers a request, by its path inside the scope: `page` for the game's own page
 * (with any query), `shell` and `audio` for files it keeps, `network` for anything else, which it
 * leaves alone.
 */
export type Route = 'page' | 'shell' | 'audio' | 'network';

export function routeRequest(
  path: string,
  navigation: boolean,
  shell: readonly string[],
  audio: readonly string[],
): Route {
  if (navigation) {
    return path === '' || path === 'index.html' ? 'page' : 'network';
  }
  if (shell.includes(path)) {
    return 'shell';
  }
  return audio.includes(path) ? 'audio' : 'network';
}
