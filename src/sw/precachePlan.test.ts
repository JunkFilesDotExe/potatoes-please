import { describe, expect, it } from 'vitest';
import {
  audioForFormat,
  cacheAudioMessage,
  cachePrefixFor,
  readWorkerMessage,
  routeRequest,
  SKIP_WAITING_MESSAGE,
  staleCaches,
} from './precachePlan';

describe('precache plan', () => {
  it('picks the clips in the one encoding the browser plays', () => {
    const paths = ['audio/knock.ogg', 'audio/knock.m4a', 'audio/slam.ogg'];
    expect(audioForFormat(paths, 'ogg')).toEqual(['audio/knock.ogg', 'audio/slam.ogg']);
    expect(audioForFormat(paths, 'm4a')).toEqual(['audio/knock.m4a']);
  });

  it("drops only this copy's old caches, never another copy's or another site's", () => {
    const mine = cachePrefixFor('https://user.example/game/');
    const fork = cachePrefixFor('https://user.example/game-fork/');
    const names = [`${mine}shell-a`, `${mine}shell-b`, `${mine}audio-1`, `${fork}shell-a`, 'other'];
    expect(staleCaches(names, mine, [`${mine}shell-b`, `${mine}audio-1`])).toEqual([
      `${mine}shell-a`,
    ]);
  });

  it('understands only well-formed messages', () => {
    expect(readWorkerMessage(cacheAudioMessage('m4a'))).toEqual(cacheAudioMessage('m4a'));
    expect(readWorkerMessage({ type: 'skip-waiting' })).toEqual(SKIP_WAITING_MESSAGE);
    expect(readWorkerMessage({ type: 'cache-audio', format: 'mp3' })).toBeNull();
    expect(readWorkerMessage({ type: 'something-else', format: 'ogg' })).toBeNull();
    expect(readWorkerMessage('cache-audio')).toBeNull();
    expect(readWorkerMessage(null)).toBeNull();
  });
});

describe('routeRequest', () => {
  const shell = ['./', 'assets/index-abc.js', 'icons/icon-512.png', 'manifest.webmanifest'];
  const audio = ['audio/knock.ogg', 'audio/knock.m4a'];

  it("answers only the game's own page from the cache", () => {
    expect(routeRequest('', true, shell, audio)).toBe('page');
    expect(routeRequest('index.html', true, shell, audio)).toBe('page');
  });

  it('leaves other pages under the scope to the network, even at a site root', () => {
    expect(routeRequest('other-project/', true, shell, audio)).toBe('network');
    expect(routeRequest('icons/icon-512.png', true, shell, audio)).toBe('network');
    expect(routeRequest('typo', true, shell, audio)).toBe('network');
  });

  it('serves kept files and clips, and nothing it does not know', () => {
    expect(routeRequest('assets/index-abc.js', false, shell, audio)).toBe('shell');
    expect(routeRequest('audio/knock.ogg', false, shell, audio)).toBe('audio');
    expect(routeRequest('audio/missing.ogg', false, shell, audio)).toBe('network');
    expect(routeRequest('assets/index-old.js', false, shell, audio)).toBe('network');
  });
});
