import { describe, expect, it } from 'vitest';
import { planPrecache, type BuiltFile } from './precacheManifest';

const file = (path: string, text = path): BuiltFile => ({
  path,
  bytes: new TextEncoder().encode(text),
});

describe('planPrecache', () => {
  const build = [
    file('index.html'),
    file('assets/index-abc.js'),
    file('audio/knock.ogg'),
    file('audio/knock.m4a'),
    file('sw.js'),
    file('.nojekyll'),
    file('.well-known/security.txt'),
    file('assets/index-abc.js.map'),
    file('manifest.webmanifest'),
  ];

  it('caches the shell on install and leaves the clips, the worker and hidden files out', () => {
    const plan = planPrecache(build);
    expect(plan.shell).toEqual(['assets/index-abc.js', 'index.html', 'manifest.webmanifest']);
    expect(plan.audio).toEqual(['audio/knock.m4a', 'audio/knock.ogg']);
  });

  it('versions the shell and the audio apart', () => {
    const plan = planPrecache(build);
    const newCode = planPrecache(
      build.map((f) => (f.path === 'index.html' ? file(f.path, 'v2') : f)),
    );
    const newClip = planPrecache(
      build.map((f) => (f.path === 'audio/knock.ogg' ? file(f.path, 'louder') : f)),
    );

    expect(newCode.shellVersion).not.toBe(plan.shellVersion);
    expect(newCode.audioVersion).toBe(plan.audioVersion);
    expect(newClip.audioVersion).not.toBe(plan.audioVersion);
    expect(newClip.shellVersion).toBe(plan.shellVersion);
    expect(planPrecache([...build].reverse())).toEqual(plan);
  });
});
