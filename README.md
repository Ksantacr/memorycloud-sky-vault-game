# MemoryCloud: Sky Vault

> **Category 3: Event Mini Game — Cloud9 x JetBrains: Sky's The Limit Hackathon 2026**

**"A storm glitch locked all 20 JetBrains tools in Cloud9's Sky Vault. Track the crates. Dodge the Bugs. Restore 100%."**

**MemoryCloud: Sky Vault** is a fast, sunlit 3D arcade memory mini-game built for live Cloud9 & JetBrains event booths and instant browser play. Players memorize drifting 3D vault crates, track choreographed slow-to-fast trajectories, dodge red Glitch Bugs, trigger holographic X-Ray Scans, and rescue all **20 non-respawning JetBrains tools** with a speed bonus for finishing under three minutes.

- **Live Demo:** [MemoryCloud](https://memorycloud-sky-vault.vercel.app/)
- **Demo Video:** [Demo](https://www.youtube.com/watch?v=ak20bcIEOO0)
- **AI Workflow Showcase:** [AI_SHOWCASE.md](AI_SHOWCASE.md) · [Short Build Clip on X](https://x.com/ksantacruzb/status/2138029973143486943)

---

## Gameplay Overview

Select **PLAY** to open the tutorial, then **START** to begin. During a run, **Tutorial** opens the same guide and pauses the timer and crate movement. Choose **RESUME** or press `Escape` to continue.

1. **Memorize (`Reveal`):** Each wave opens a ring of 3D Sky Vault crates showing JetBrains tool capsules, Gold Coins, Time Crates, and red Glitch Bugs.
2. **Lock & Track (`Wrap` → `Drift`):** Crates snap shut and glide across a sunlit sky arena along choreographed trajectories (`GentleCross` → `FigureEight` → `DualRingWeave` → `ProSpiralShuffle`), shifting smoothly from a readable start into a high-tempo **Turbo Drift** finish.
3. **Pick 3 (`Pick`):** Click or tap **3 crates** before the wave countdown runs out. Rescued JetBrains tools stay locked into your Vault (no duplicate spawns), shrinking the remaining pool until you hit **20/20 (100% Victory)**.
4. **Survive & Escalate:**
   - **Lives:** Start with **3 lives** and no refills. Avoid the red insect shown in the guide and in open crates. Each bug costs one life and breaks your flawless streak. The third hit or an expired pick timer ends the run.
   - **X-Ray Scanner (`Space`):** Every **3 Coins** charges an X-Ray Scan (up to 2 stored charges). Triggering it during `Drift` or `Pick` sweeps a holographic scan across the arena and reveals every closed crate for **1.5s**.
   - **Time Crates:** Pick the hourglass for 3 extra seconds on the current pick timer and 2 extra seconds on the next one.
   - **Between waves:** “Wave 1 complete! Wave 2 starting soon…” signals the next reveal. After the last tool, “Vault complete!” replaces the next-wave message.
   - **Escalation:** Waves scale from 5 crates (Waves 1–2) up to 8 crates (Waves 8+) with tighter reveal/pick windows and faster trajectories.
5. **Booth Loop:** Runs finish on the frosted-glass **Sky Vault Collection** screen with 3-letter initials entry (`Booth Top 10`), a live `?view=board` spectator screen, and a **20-second idle auto-reset** (automatically paused while typing initials).

---

### Clutch Mode

With one heart left, a double heartbeat, amber frame and Air-9 warning signal Clutch Mode. The timer, controls and scoring stay the same.

### Dynamic Sky Restoration

Your run starts under storm clouds. Between waves the sky clears at 5 rescues, catches the sunrise at 10, turns bright blue at 15 and glows turquoise at 20. A new run starts a new storm, independent of the booth total.

At 20/20, the camera sweeps over the restored arena and the tools appear in the results grid. Enable reduced motion on your device to skip the sequence.

## Cloud9 Community Vault

One shared goal: **rescue 1,000 tools**. Every rescue counts, even on a loss or without initials. A new run can rescue the same tools again.

**Global Community Vault:** On a configured server, every rescue automatically sends one anonymous receipt, even with Online run unchecked. Other devices refresh within about five seconds on a healthy connection. The meter shows confirmed progress and flags pending rescues during outages. Score submission is separate and optional.

**Offline booth:** Static builds keep a browser-local counter. Open `?view=board` in the same browser profile and origin for live gameplay and Booth Top 10. Without a configured scores API, only the global rescue meter spans devices. The meter unlocks **First Light**, **Clear Skies**, **Sunset** and **Golden Sky** at 250, 500, 750 and 1,000 rescues. The count keeps growing after completion.

See [Community Vault setup](docs/community-vault.md) for hosted configuration, privacy, retries and verification.

## The 20 JetBrains Collectibles

Every active collectible in `src/domain/catalog/JetBrainsCatalog.ts` can be rescued once per run until the Sky Vault reaches 100%:

### IDEs (10)
| Tool | ID | Accent |
| :--- | :--- | :--- |
| IntelliJ IDEA | `intellij-idea` | `#fe315d` |
| PyCharm | `pycharm` | `#21d789` |
| WebStorm | `webstorm` | `#07c3f2` |
| PhpStorm | `phpstorm` | `#b345f1` |
| Rider | `rider` | `#dd1265` |
| CLion | `clion` | `#22d88f` |
| GoLand | `goland` | `#00aedd` |
| RubyMine | `rubymine` | `#fe2857` |
| RustRover | `rustrover` | `#f74c00` |
| DataGrip | `datagrip` | `#48d1b5` |

### AI Tools (3)
| Tool | ID | Accent |
| :--- | :--- | :--- |
| JetBrains Air | `jetbrains-air` | `#38bdf8` |
| Junie | `junie` | `#47e054` |
| AI Assistant | `ai-assistant` | `#a855f7` |

### Team Tools (4)
| Tool | ID | Accent |
| :--- | :--- | :--- |
| TeamCity | `teamcity` | `#00d2ff` |
| YouTrack | `youtrack` | `#0095ff` |
| Qodana | `qodana` | `#ff318c` |
| Datalore | `datalore` | `#3b82f6` |

### Core & Languages (3)
| Tool | ID | Accent |
| :--- | :--- | :--- |
| Kotlin | `kotlin` | `#7f52ff` |
| Toolbox App | `toolbox-app` | `#ff7518` |
| ReSharper | `resharper` | `#e92b7f` |

---

## Controls

| Action | Mouse / Touch | Keyboard |
| :--- | :--- | :--- |
| Open guide and start | **PLAY** → **START** | `Enter` twice |
| Start a new run from results | **PLAY AGAIN** | Focus and press `Enter` |
| Pick a Crate | Click / Tap crate in 3D arena | — |
| Trigger X-Ray Scan | Click **X-RAY SCAN** pill | `Space` |
| Pause and see the guide | **Tutorial** | Escape to resume |
| Leave results before the countdown ends | **Back to start** | Focus and press Enter |
| Mute / Unmute Audio | Click speaker button | `M` |
| Close Credits Modal | Click `×` or backdrop | `Escape` |

---

## Local leaderboard development

With Docker Compose v2 or newer and port 5173 free, run from the repository root:

```sh
docker compose up
```

Wait for Vite's ready message, then open http://127.0.0.1:5173. The first start pulls images and installs locked dependencies in the web container. No host Node.js, Neon account or environment file is required.

When `VITE_SCORES_URL` is configured, both the game and `?view=board` load the online Top 10 via `GET` on startup, falling back to local browser storage if the request fails. The spectator board also polls every 15 seconds and refetches on leaderboard updates; live run status stays local to the browser profile.

Choose PLAY and check **Online run** before START to request a server seed. SAVE at the end submits initials, accepted picks and elapsed time for verification, then refreshes the online Top 10 when verified. If the ticket request fails, play continues offline. A failed submission does not undo the booth save. Online replay asks for consent again.

Compose sets `VITE_SCORES_URL=/api/scores`. For a hosted build, set this variable to a same-origin path before building. Leave it unset for offline-only builds (zero `/api/scores` requests). On configured builds, read-only `GET` requests load the Top 10 while ranked run tickets and score writes (`POST`/`PUT`) still require opting in to **Online run**.

With the local stack running, developers with Playwright installed can run `npx playwright test -c tests/online/playwright.config.ts`. This writes a test score to local PostgreSQL.

In another terminal, check the API:

```sh
curl -i http://127.0.0.1:5173/api/scores
curl -i -X POST http://127.0.0.1:5173/api/scores
```

Expect 200 and a JSON array (empty on a fresh database), then 201 with a private ticket and seed. See [the API contract](server/README.md) for submission details.

PostgreSQL stays inside Compose. The migration service applies [runs.sql](server/runs.sql) once in a transaction and exits with code 0 before Vite starts. If startup fails, check `docker compose logs db migrate web`. Stop with `docker compose down`; the database and npm cache persist in named volumes. Run `docker compose up` again to restart. The fixed credentials are for this local stack only.

## Offline Booth Setup

The title screen plays `title.mp3`, the game uses `gameplay.mp3`, and the spectator board loops `victory.mp3`. Switching between the title and board in one tab crossfades preloaded tracks and preserves mute. If autoplay is blocked, select **Enable Sound** or press `M`. On a second monitor, mute one window to avoid hearing both tracks.

MemoryCloud: Sky Vault makes **zero external runtime network requests**—fonts, JetBrains SVG marks, procedural Web Audio SFX, and CC0 chiptune music are all bundled locally.

```bash
npm ci
npm run build
npm run preview -- --host 127.0.0.1 --port 4173 --strictPort
```

- **Player Kiosk Screen:** Open `http://127.0.0.1:4173/` in Chrome/Edge (recommended fullscreen kiosk mode).
- **Optional Spectator Leaderboard (`?view=board`):** Open `http://127.0.0.1:4173/?view=board` in a second window on the **same browser profile and origin**. Live run status and Top 10 saves sync automatically over `BroadcastChannel` (`memorycloud-booth-v1`) backed by `localStorage` (`memorycloud.top10.v1`).

---

## Verification Commands

Run the full verification suite locally:

```bash
# Unit & domain/storage tests (Vitest)
npm test

# Typecheck + production bundle + NOTICES.txt generation
npm run build

# End-to-end offline booth suite (Playwright: root + /memorycloud/ subpath)
npm run test:booth

# Deterministic 3:2 (1500x1000) Devpost screenshot capture into docs/devpost-media/
npm run capture:media
```

---

## Hosted Deployment & CI/CD (Vercel + Neon)

Production auto-deploys from `main` on Vercel backed by Neon PostgreSQL (`production` branch):

- **Live Demo:** `https://memorycloud-sky-vault.vercel.app/`
- **Spectator Board:** `https://memorycloud-sky-vault.vercel.app/?view=board`

Pull requests targeting `main` run [`.github/workflows/ci.yml`](.github/workflows/ci.yml) (`tsc --noEmit`, `npm test`, Node 22 ESM import check for `api/community.ts` and `api/scores.ts`, and `npm run build`) and create an isolated Vercel Preview deployment bound to Neon's schema-only `preview` branch so preview testing never modifies production data.

| Variable | Scope | Purpose |
| :--- | :--- | :--- |
| `DATABASE_URL` | Server-only Secret (separate for `Production` and `Preview`) | Pooled Neon PostgreSQL connection string for `/api/community` and `/api/scores` |
| `VITE_GLOBAL_VAULT` | Build-time Config (`true`) | Enables the cross-device Global Community Vault meter |
| `VITE_SCORES_URL` | Build-time Config (`/api/scores`) | Enables Online Top 10 reads and opt-in verified Online runs |

Vercel Preview deployments sit behind Vercel SSO (`401` on unauthenticated API fetches), while Production is publicly accessible with no login required.

---

## Static HTTPS Deployment

Static builds omit `/api/*` and run in offline booth mode. The bundle in `dist/` works on any HTTPS host (Netlify, Cloudflare Pages, Vercel, or local Nginx).

- **Root deployment** (e.g., `https://example.com/`):
  ```bash
  npm run build
  ```
  Upload the entire contents of `dist/`, ensuring `dist/NOTICES.txt` and `dist/audio/` are included.

- **Subpath deployment** (e.g., GitHub Pages at `https://user.github.io/memorycloud/`):
  ```bash
  npm run build -- --base=/memorycloud/
  ```
  Upload the entire contents of `dist/` (including `NOTICES.txt` and `audio/`). All audio fetches resolve against Vite's `import.meta.env.BASE_URL`.

---

## Architecture Overview

MemoryCloud: Sky Vault enforces **Clean Architecture** with a strict inward dependency rule:

```text
src/
├── domain/          # Pure TypeScript rules, Value Objects, Entities, Collections, Motion Strategies
│                    # (Zero imports from Three.js, DOM, Web Audio, Vite, or localStorage)
├── application/     # MemoryCloudSession state machine, Phase handlers, Air-9 Dialogue Director, Ports
├── infrastructure/  # HybridAudioEngine (Web Audio + CC0 MP3s), LocalLeaderboardRepository,
│                    # BroadcastChannelSync, @jetbrains/logos asset registry
├── presentation/    # Three.js SkyVaultScene (ACES Filmic + Bloom + custom VFX) & Glassmorphism UI
└── main.ts          # Composition root (?view=board spectator mode vs player kiosk mode)
```

- **JetBrains Tooling Used:** Developed in **JetBrains Rider** (workspace metadata in `.idea/`) and orchestrated with **JetBrains Air** across design locking, Clean Architecture scaffolding, parallel layer implementation, and automated browser QA. See [`AI_SHOWCASE.md`](AI_SHOWCASE.md) for the full JetBrains Rider + Air workflow write-up.

---

## Credits & Legal Licenses

- **Source Code:** Licensed under the [MIT License](LICENSE) (`Copyright (c) 2026 MemoryCloud Contributors`).
- **Official JetBrains Product Marks:**
  `Copyright © 2026 JetBrains s.r.o. JetBrains, the JetBrains logo, and all JetBrains product names and logos are trademarks of JetBrains s.r.o.` — [https://www.jetbrains.com](https://www.jetbrains.com).
  All 20 product icons are sourced directly from the official `@jetbrains/logos` package (`v3.1.2`) and attributed in both the in-game **Credits & Licenses** modal and generated `dist/NOTICES.txt`.
- **Music:** *"5 Chiptunes (Action)"* by **Juhani Junkala (SubspaceAudio)** — [CC0 1.0 Public Domain](https://opengameart.org/content/5-chiptunes-action) (`public/audio/LICENSE.txt`). Runtime SFX are synthesized procedurally via the Web Audio API.
- **Typography:** Outfit & Space Grotesk via Fontsource (SIL Open Font License 1.1).
- **3D & Tooling:** Three.js & Vite (MIT License).
