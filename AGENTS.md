# AGENTS.md

Engineering rules and architecture guide for coding agents working in **Potatoes, Please**.

## Project Overview

**Potatoes, Please** is a mobile-first, bilingual (`ru` / `en`) tactile potato-peeling, quality-inspection, and kitchen-automation web game. Players start with a paring knife under Babushka's watch, escalate into shifting Ministry of Root Vegetables directives with grading and citations, draft between-day upgrade blueprints, and gradually automate their kitchen line as quotas outgrow manual peeling.

Implemented so far: playable RU/EN manual peeling on a physical desk, normal-shaded heightfield rendering, Babushka & Ministry Inspector portraits, citation slips, shift ledger, and code-synthesized music and tactile SFX (`public/audio/`) built by the `tools/audio/` pipeline. Day 1 is a short three-potato kitchen shift with Babushka on a wooden board; it ends in the conscription scene (a knock, the officer in the doorway, the draft notice slammed down on the drop's first sample, the player's acknowledgement stamp), after which Ministry days run on a steel tray to the Ministry loop. Each Ministry evening closes the day's books (pay, spotless bonus, fines, bunk and equipment upkeep, a running balance) and opens the requisition desk, where the player buys one blueprint a night: the Y-peeler, a honed knife, the inspection lamp, the shock worker badge, or a machine for the production line (soaking tub, peeler drum, eye corer, optical filter, recirculator, and from the eleventh evening a drum overhaul that speeds the drum up and stops it jamming) that costs upkeep. Ministry days run potatoes from a sack through the owned machines to the desk. Until day 6 the line is run ahead so a prepared potato is always waiting; from day 6 every Ministry day is a line shift on a six-minute canteen clock, shown in a station strip above the desk; whenever the belt to the desk is empty the player takes a raw potato straight from the sack, so the desk never stands idle: belts back up, drums jam until the player cranks them free, the optical filter sends clean potatoes straight to the pot and contraband to the chute, and a quota still short at the end of the shift is fined per missing potato. Quotas and the Ministry's rules keep tightening on later days; the line quota climbs by three a day until it reaches 75 on day 23. From the twelfth evening the books carry a transfer petition: 9000 credits buys a desk job off the line, which ends the career with a closing screen and a way to start a new one (the price and evening live in `src/domain/economy/transfer.ts`). A Ministry day whose books close more than 200 credits in debt dismisses the worker instead, which also ends the career (`src/domain/economy/dismissal.ts`); the books warn about the limit whenever the balance is below zero. The Ministry career and the settings are kept in the browser between visits: a day in progress starts over from its morning, a finished day's evening comes back as it was left, Babushka's kitchen is never kept, and the settings gear can start the career over. Only one tab keeps a career: once another tab saves it, the older tab stops writing and asks to be reloaded.

## Architecture & Hard Boundaries

Stack: **Strict TypeScript + Vite + Vitest + Preact + Canvas 2D + ESLint**, shipped as a hosted static web app / PWA.

```text
src/
  domain/         # Pure deterministic game simulation (ZERO DOM, Canvas, Preact, or Audio)
    potato/       # Variety specs, two-sided heightfield/multi-layer buffers, seeded generator, metrics
    tools/        # Paring knife vs. Bourgeois Y-peeler stroke carving and flesh-waste model
    rules/        # Escalating daily directives and quotas, Pot vs. Chute grading, citation details
    engine/       # Seeded PRNG, deterministic shift state machine (Commands -> DomainEvents), dev helpers
    economy/      # Career books, blueprint catalog, evening draft, shift loadout
    factory/      # Machines and the station-and-belt line graph, simulated in fixed time steps
  application/    # Session lifecycle, RU/EN localization, event routing
    audio/        # Pure DomainEvent -> audio cue mapper
    i18n/         # Bilingual RU/EN strings, citation flavor copy, and Intl.PluralRules formatters
    session/      # Pure GameSession orchestrating ShiftState, localization and saves through an injected store (no DOM/Preact)
  presentation/   # Adapters subscribing to snapshots and DomainEvents
    canvas/       # Normal-shaded heightfield blitter, board viewport, peel ribbons, tool cursor
    input/        # Touch-safe Pointer Events: coalesced peeling strokes and hold-to-carry
    portraits/    # Parametric code-synthesized Babushka & Ministry Inspector SVG portraits
    ui/           # Physical desk: inspector counter, settings gear, clipboard rulebook, board knobs, pot & chute, slips, evening ledger, requisition desk, line strip and jam crank, conscription scene, DevToolbar
    styles/       # Mobile-first CSS (`100dvh`, safe-area insets, `touch-action: none`)
    audio/        # Web Audio playback: sample-accurate music loops, hard cut, drop-to-loop handoff, tactile SFX
    pwa/          # Service worker registration (production builds only)
  sw/             # Offline service worker (own tsconfig with the WebWorker lib), bundled into `sw.js` at build time
tools/
  audio/          # Code-as-composition Python synthesis & OGG/M4A export pipeline
  balance/        # Scripted players through a whole career (`npm run balance`, kept out of `npm test`)
  icons/          # Pillow script that draws the home screen and manifest icons into `public/icons/`
  pwa/            # Vite plugin that bakes the built file list and versions into the service worker
  qa/             # (Planned) Headless browser visual & touch verification scripts
```

### Non-Negotiable Architectural Invariants

1. **Pure, DOM-free `src/domain/`:** `src/domain/` must compile with a dedicated `tsconfig` that excludes `"DOM"` from `lib`. Never reference `window`, `document`, Canvas, Preact, or Web Audio inside `domain/`.
2. **One-way layer imports:** `domain` imports nothing from `application` or `presentation`; `application` imports nothing from `presentation`. Enforce this mechanically with ESLint rules.
3. **Single source of truth:** Every schema, default, variety definition, directive parameter, and layout constant lives in one place. For potatoes, the heightfield/layer buffer is the sole source of truth for rendering, coverage %, flesh waste %, and grading.
4. **Mobile-first touch & layout:** Keep `touch-action: none` and `overscroll-behavior: none` on the interactive canvas and root shell, respect `100dvh` and `env(safe-area-inset-*)`, keep `[hidden] { display: none !important; }` intact, and avoid relying on unstable browser-specific canvas APIs without fallbacks.
5. **Bilingual parity (`ru` / `en`):** Every localization key, directive, variety name, and citation line must exist naturally in both Russian and English (native idiomatic phrasing, never literal translationese, proper Russian pluralization).
6. **100% code-synthesized assets:** All visuals, portraits, UI art, SFX, and music must be synthesized in code. Do **not** invoke generative image or audio models or drop in downloaded third-party assets. If something genuinely cannot be achieved in code, stop and ask the maintainer before changing this rule.

## Code Quality & Breaking AI Rubber-Stamping

Quality strictly outweighs speed. Agents tend to lock into mid-file mistakes while streaming code and treat green tests as permission to stop; guard against that actively:

- **Design seams before coding:** Define types, contracts, and file boundaries before writing implementation. Keep files cohesive and focused (treat ~250–300 lines as a smell threshold prompting a split).
- **Human-maintainable without AI:** Explicit over implicit, one step per line, pure parsers, no hidden side effects, no commented-out code, no redundant boilerplate. Function names start with a verb; widely used names stay short while single-use names explain themselves.
- **Comments say only what code cannot:** Keep contracts, subtle mechanisms, and outside-world quirks; never narrate obvious lines or duplicate lists that live elsewhere.
- **Recursive Draft -> Hostile Review -> Rewrite loop:**
  1. Treat compiling code and passing tests as **Draft Complete, not Done**.
  2. Re-read every modified file from top to bottom as a hostile reviewer (or run a fresh-context reviewer subagent with zero sunk-cost bias on `git diff main...HEAD`). Hunt for mid-file lock-in, leaked boundaries, clumsy abstractions kept out of inertia, duplicated truth, or flat game/visual/audio feel.
  3. Rewrite clumsy parts cleanly instead of patching around them, then re-run all checks.
  4. **No premature lock-in and no fixed iteration counts:** Repeat until an honest critical pass finds nothing genuinely worth redoing—**without** falling into blind-compliance bikeshedding once a module is clean and cohesive.
- **Never silently drop noticed flaws:** If you spot a bug, edge case, or design smell and intentionally postpone it, record it in the project's backlog/issue tracker (keep personal or session-only scratch notes strictly outside git).
- **Iterative audio & visual taste:** Never one-shot music or visuals. Render audio and screenshots, inspect/listen critically for concrete flaws, and iterate until they genuinely hold up.

## Git Workflow

- **Branch per increment:** Use short kebab-case Conventional Branch names (`feat/`, `fix/`, `refactor/`, `chore/`, `docs/`, `test/`, `ci/`, `wip/`).
- **Commit style:** English-only, capitalized imperative present-tense subject line (`Add ...`, `Fix ...`, `Implement ...`), no Conventional Commit prefixes (`feat:`, `fix:`) or scope brackets, no trailing period, single cohesive concern per commit (split unrelated changes so commits stay cherry-pickable).
- **Merging:** Merge finished local branches into `main` with `git merge --no-ff` after all checks and review passes succeed so each feature stays readable as a grouped diff, then delete the merged local branch. Never push to a remote unless explicitly asked.

## Verification

Run every applicable check after the final edit on a branch (never report a check as passing if you edited code after running it):

- **Static gates (run after every edit):**
  - `npm run typecheck` — full-project strict TypeScript check (`tsc --noEmit`, then `src/sw` against the WebWorker lib)
  - `npm run typecheck:domain` — DOM-free `src/domain` compilation check (`tsconfig.domain.json` with `"lib": ["ES2022"]`, `"types": []`)
  - `npm run lint` — ESLint flat config (`strictTypeChecked`, one-way layer import boundaries, ~300-line file length warning)
  - `npm run test` — deterministic Vitest suite (`vitest run`)
  - `npm run build` — production Vite bundle (`vite build`)
- **Visual & interactive checks (when a browser tool or headless Chromium/Chrome is available):**
  - Test mobile (`390×844`, touch enabled) and desktop viewports with zero console errors, zero uncaught exceptions, and zero unintended page overflow.
  - Exercise live RU/EN switching, canvas peeling/carving strokes, flipping, carrying the potato onto the pot and the chute (hold still on it, then drag), and the tap-the-pot or tap-the-chute fallback.
  - Run the human-attention pass below on every screenshot of normal play.
  - Inspect captured screenshots for visual clarity, contrast, and clipping; when running in an agentic environment that supports subagents, prefer delegating screenshot inspection to a separate QA subagent so raw images do not bloat main working context.
- **Human-attention pass (UI changes):** Ask where the eye lands first; it must be the potato. In normal play the screen holds only the inspector's face and words, the board with the potato, the day's clipboard, the board knobs, and the pot and reject chute. Every control is an object on the desk, and settings sit behind the corner gear. No explanatory subtitles (the one exception is the short day-one hint on the board, gone after the first judgment), button bars or live percentages and counters: exact numbers appear only on post-judgment slips, the day ledger and `?dev=1`. Reject anything that reads like a dashboard.
- **Balance checks (economy, quotas, machines):** Run `npm run balance`. It plays four scripted players (skilled, average, struggling, careless) through twenty-five days, prints each day's books and fails if the skilled or average player misses a quota, goes into debt or never earns the transfer, if the careless player is never dismissed, or if an average player's longest desk day passes seven minutes. The players are rough models, so read the tables as trends, not as playtest results.
- **Audio checks:** Rebuild assets with `python tools/audio/export_assets.py --out-dir public/audio --wav-dir <scratch>` (needs `numpy`, `scipy`, `soundfile` and `ffmpeg`), then run `python tools/audio/test_seams.py --wav-dir <scratch> --asset-dir public/audio` to verify loop seams on the renders, decoded headroom, decoded alignment and loop seams of the encoded music, the slam-plus-drop mix and SFX loudness order. Rendering is deterministic, so unchanged scripts reproduce identical WAVs. Listen to rendered `.wav`/`.ogg` outputs directly when native audio inspection is available, verifying mix balance, groove, timbre, and seams before exporting final tracks.
- **Offline checks (when a browser is available):** Serve `dist/` (`npm run preview`), load it once, then go offline and reload: the game must open, play and keep the career. The worker caches the page, scripts, styles, manifest and icons on install and the clips in the browser's one encoding after load; a new build found while the game runs waits, takes over at the next start and reloads the page once, unless the player has already touched it; then that visit keeps its code. The page is cached as `./`, falling back to `index.html` on hosts that don't serve a folder. A visit takes the page from the network when it answers within three seconds, so a version whose worker failed to install still reaches online players; offline or on a slow line the kept page opens. Installing tries each download up to three times and lets only the manifest and icons fail. Since an offline visit can still run the previous version, an older copy never writes over a career saved by a newer one (`protectNewerSave`); keep that in mind before raising `SAVE_VERSION`.
- **Engine constants:** the sample rate and loop end samples in `src/presentation/audio/audioEngine.ts` must match the track scripts' `SR`, `LOOP_END_SAMPLE` and `DROP_END_SAMPLE`; `test_seams.py` reads them from the engine and fails on drift, and takes the mix gains from there too.

## Hosting
- **Static build:** `npm run build` writes `dist/` with relative paths, so the game runs at a domain root or in a subfolder such as a GitHub Pages project site.
- **GitHub Pages:** `.github/workflows/deploy-pages.yml` runs the checks, builds and publishes `dist/`. It runs only when started by hand from the Actions tab, never on a push; Pages must first be enabled with GitHub Actions as its source. Publishing is always a deliberate, manual step.
- **Other static hosts** (Cloudflare Pages, Netlify and the like): build command `npm run build`, output folder `dist`, Node 22. No redirects or custom headers are needed; the page already asks the browser to skip its HTTP cache when checking `sw.js` for updates.

## Maintaining This File

- Treat `AGENTS.md` as a living document, not a static spec set in stone.
- Update it in the same branch whenever file layout, build/test commands, architectural boundaries, or invariants change, and delete stale rules immediately.
- Keep this file portable and share-safe: never put machine-specific absolute paths, private notes, or tool-specific session hacks inside the repository.
