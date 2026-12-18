import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { build, type Plugin, type ResolvedConfig } from 'vite';
import { planPrecache, type BuiltFile } from './precacheManifest';

function listFiles(root: string, dir = root): BuiltFile[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      return listFiles(root, full);
    }
    return entry.isFile()
      ? [{ path: relative(root, full).split(sep).join('/'), bytes: readFileSync(full) }]
      : [];
  });
}

/**
 * Writes `sw.js` next to a production build: the service worker from `entry`, bundled on its
 * own, with the list of built files to cache and their versions baked in.
 */
export function serviceWorkerPlugin(entry: string): Plugin {
  let config: ResolvedConfig | null = null;
  return {
    name: 'potatoes-service-worker',
    apply: 'build',
    configResolved(resolved) {
      config = resolved;
    },
    async closeBundle() {
      if (config === null) {
        return;
      }
      // Everything is on disk by now, including the page and the public folder's copies.
      const outDir = resolve(config.root, config.build.outDir);
      const plan = planPrecache(listFiles(outDir));
      await build({
        configFile: false,
        logLevel: 'warn',
        publicDir: false,
        define: {
          __SW_SHELL__: JSON.stringify(plan.shell),
          __SW_AUDIO__: JSON.stringify(plan.audio),
          __SW_SHELL_VERSION__: JSON.stringify(plan.shellVersion),
          __SW_AUDIO_VERSION__: JSON.stringify(plan.audioVersion),
        },
        build: {
          outDir,
          emptyOutDir: false,
          copyPublicDir: false,
          sourcemap: false,
          lib: {
            entry: resolve(config.root, entry),
            formats: ['iife'],
            name: 'potatoesServiceWorker',
            fileName: () => 'sw.js',
          },
        },
      });
    },
  };
}
