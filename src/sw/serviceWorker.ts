/// <reference lib="webworker" />
import {
  audioForFormat,
  cachePrefixFor,
  FETCH_ATTEMPTS,
  isOptionalShellFile,
  PAGE_NETWORK_TIMEOUT_MS,
  readWorkerMessage,
  RETRY_DELAY_MS,
  routeRequest,
  staleCaches,
  worthRetrying,
  type AudioFormat,
} from './precachePlan';

// Filled in at build time from the files the build wrote.
declare const __SW_SHELL__: readonly string[];
declare const __SW_AUDIO__: readonly string[];
declare const __SW_SHELL_VERSION__: string;
declare const __SW_AUDIO_VERSION__: string;

const worker = self as unknown as ServiceWorkerGlobalScope;
const { scope } = worker.registration;
const prefix = cachePrefixFor(scope);
const SHELL_CACHE = `${prefix}shell-${__SW_SHELL_VERSION__}`;
const AUDIO_CACHE = `${prefix}audio-${__SW_AUDIO_VERSION__}`;
/** The game's page is kept under the scope itself, never `index.html`, which some hosts redirect. */
const PAGE = './';

function scoped(path: string): string {
  return new URL(path, scope).href;
}

function fresh(path: string): Request {
  return new Request(scoped(path), { cache: 'reload' });
}

function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Downloads a shell file, trying again after a dropped connection or a server error. */
async function download(path: string): Promise<Response> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(fresh(path));
      if (!worthRetrying(response.status) || attempt >= FETCH_ATTEMPTS) {
        return response;
      }
    } catch (error) {
      if (attempt >= FETCH_ATTEMPTS) {
        throw error;
      }
    }
    await pause(RETRY_DELAY_MS * attempt);
  }
}

async function keepFile(cache: Cache, path: string): Promise<void> {
  const response = await download(path);
  if (!response.ok) {
    throw new Error(`${path} could not be downloaded (${String(response.status)}).`);
  }
  await cache.put(scoped(path), response);
}

/** Keeps the page under the scope; a host that won't serve a folder still serves it by name. */
async function keepPage(cache: Cache): Promise<void> {
  for (const path of [PAGE, 'index.html']) {
    try {
      const response = await download(path);
      if (response.ok) {
        await cache.put(scoped(PAGE), response);
        return;
      }
    } catch {
      // Try the page by its other name.
    }
  }
  throw new Error('The game page could not be fetched.');
}

/**
 * The page, scripts, styles, manifest and icons, so the game opens with no network at all. The
 * manifest and icons may fail without stopping the install; anything the game needs to run may
 * not, so a broken version never replaces a working one.
 */
async function cacheShell(): Promise<void> {
  const cache = await caches.open(SHELL_CACHE);
  const files = __SW_SHELL__.filter((path) => path !== PAGE);
  await Promise.all([
    keepPage(cache),
    ...files.map((path) =>
      isOptionalShellFile(path)
        ? keepFile(cache, path).catch(() => undefined)
        : keepFile(cache, path),
    ),
  ]);
}

/** Fetches the clips in this browser's encoding that aren't kept yet; offline, it tries next visit. */
async function cacheAudio(format: AudioFormat): Promise<void> {
  const cache = await caches.open(AUDIO_CACHE);
  for (const path of audioForFormat(__SW_AUDIO__, format)) {
    const url = scoped(path);
    if ((await cache.match(url)) !== undefined) {
      continue;
    }
    try {
      const response = await fetch(url);
      if (response.ok) {
        await cache.put(url, response);
      }
    } catch {
      return;
    }
  }
}

/** A page that came through a redirect can't answer a navigation, so hand over a clean copy. */
function asPage(response: Response): Response {
  return response.redirected
    ? new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      })
    : response;
}

const TIMED_OUT = Symbol('timed out');

/**
 * The game's page: from the network when it answers in time, so a new version reaches players
 * even if its worker never managed to install; the kept copy offline, on a slow line or after a
 * server error. The network's page is never kept, since the kept files must match the kept page.
 */
async function fromPage(request: Request): Promise<Response> {
  // Past the browser's HTTP cache, which a host may let hold the page for minutes after a deploy.
  const stop = new AbortController();
  const network = fetch(request.url, { cache: 'no-cache', signal: stop.signal });
  const failed = network.then(
    () => false,
    () => true,
  );
  const first = await Promise.race([
    network.catch(() => null),
    pause(PAGE_NETWORK_TIMEOUT_MS).then(() => TIMED_OUT),
  ]);
  if (first instanceof Response && first.ok) {
    return asPage(first);
  }
  const kept = await caches.match(scoped(PAGE), { cacheName: SHELL_CACHE });
  if (kept !== undefined) {
    // Don't let a slow line keep downloading a page that won't be shown.
    stop.abort();
    return asPage(kept);
  }
  if (first instanceof Response) {
    return asPage(first);
  }
  // Nothing kept: wait for the network after all, however slow.
  return (await failed) ? Response.error() : asPage(await network);
}

/**
 * A script or style this version doesn't list: likely one a newer page from the network asks
 * for. A waiting newer version may already keep it, which matters if the line drops mid-visit.
 */
async function fromAnyKept(path: string, request: Request): Promise<Response> {
  const names = (await caches.keys()).filter((name) => name.startsWith(prefix));
  for (const name of names) {
    const kept = await caches.match(scoped(path), { cacheName: name });
    if (kept !== undefined) {
      return kept;
    }
  }
  return fetch(request);
}

async function fromShell(path: string, request: Request): Promise<Response> {
  const kept = await caches.match(scoped(path), { cacheName: SHELL_CACHE });
  return kept ?? fetch(request);
}

async function fromAudio(path: string, event: FetchEvent): Promise<Response> {
  const { request } = event;
  const url = scoped(path);
  const cache = await caches.open(AUDIO_CACHE);
  const kept = await cache.match(url);
  if (kept !== undefined) {
    return kept;
  }
  const response = await fetch(request);
  if (response.ok) {
    // A full or private cache only means the clip is fetched again next time; it still plays now.
    event.waitUntil(cache.put(url, response.clone()).catch(() => undefined));
  }
  return response;
}

worker.addEventListener('install', (event) => {
  event.waitUntil(cacheShell());
});

// A new version waits until a fresh start asks it to take over, so a running shift keeps its code.
worker.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        staleCaches(names, prefix, [SHELL_CACHE, AUDIO_CACHE]).map((name) => caches.delete(name)),
      );
      await worker.clients.claim();
    })(),
  );
});

worker.addEventListener('message', (event) => {
  const message = readWorkerMessage(event.data);
  if (message?.type === 'cache-audio') {
    event.waitUntil(cacheAudio(message.format));
  } else if (message?.type === 'skip-waiting') {
    event.waitUntil(worker.skipWaiting());
  }
});

worker.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) {
    return;
  }
  const path = new URL(request.url).pathname.slice(new URL(scope).pathname.length);
  const route = routeRequest(path, request.mode === 'navigate', __SW_SHELL__, __SW_AUDIO__);
  if (route === 'page') {
    event.respondWith(fromPage(request));
  } else if (route === 'shell') {
    event.respondWith(fromShell(path, request));
  } else if (route === 'audio') {
    event.respondWith(fromAudio(path, event));
  } else if (request.mode !== 'navigate' && path.startsWith('assets/')) {
    event.respondWith(fromAnyKept(path, request));
  }
});
