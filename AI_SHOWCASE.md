# AI Showcase: How JetBrains Rider & JetBrains Air Built MemoryCloud: Sky Vault

> **Bonus Prize Submission — Best AI-Powered Workflow Story**  
> **Primary Category:** Category 3 — Event Mini Game (*Cloud9 x JetBrains: Sky's The Limit Hackathon 2026*)  
> **Repository:** [github.com/Ksantacr/memorycloud-sky-vault-game](https://github.com/Ksantacr/memorycloud-sky-vault-game)  
> **Live Demo:** [memorycloud-sky-vault.vercel.app](https://memorycloud-sky-vault.vercel.app/) ([Spectator Board](https://memorycloud-sky-vault.vercel.app/?view=board))  
> **Workflow Video (X):** [Watch the short build clip on X](https://x.com/ksantacruzb/status/2138029973143486943)

Before writing a single line of TypeScript for **MemoryCloud: Sky Vault**, we had already seen what happens when you rush into AI code generation without a locked design: two earlier prototype attempts collapsed under generic flat UI cards, low-juice interactions, and brittle coupling between rendering and game state.

For the final build, we paired **JetBrains Rider** (our primary IDE workspace) with **JetBrains Air** running parallel agent sessions directly inside Rider—turning a structured, spec-first engineering workflow into a cohesive, offline-ready Three.js arcade mini-game backed by a verified Vercel + Neon PostgreSQL leaderboard and a cross-device Global Community Vault.

![JetBrains Rider running parallel JetBrains Air agent sessions on MemoryCloud](docs/showcase-media/rider-air-parallel-sessions.png)
*JetBrains Rider with JetBrains Air running two parallel sessions (`Debugging Local Leaderboard Data` on the left, `UI improvements` at 360px mobile width on the right) alongside the full `Sky-Vault-v1` session timeline.*

---

## At a Glance: Toolchain & Roles

| Tool / Layer | Role in MemoryCloud: Sky Vault |
| :--- | :--- |
| **JetBrains Rider** | Primary IDE for TypeScript/WebGL editing, workspace navigation (`.idea/`), refactoring, terminal/git workflows, and Vitest/Playwright runs. |
| **JetBrains Air** | Multi-session orchestrator inside Rider across design interviews, Clean Architecture implementation, cross-branch debugging, adversarial code reviews, and automated browser QA. |
| **11 Modular GameDev Skills** | Local domain skills (gitignored so the public repo ships clean MIT application code) enforcing Three.js lighting, trauma-based game feel, dual-bus audio mixing, and browser playtesting discipline. |

*(Note on transparency: **Junie** appears inside the game as one of the 20 collectible JetBrains tools in `src/domain/catalog/JetBrainsCatalog.ts`, not as the coding agent used to author this repository.)*

---

## Real Moments: Prompts, Agent-Caught Bugs & Rejected Changes

The biggest wins did not come from one-shot prompts. They came from running tight, inspectable loops inside Rider and JetBrains Air—pairing specific prompts with git verification, adversarial agent reviews, and ruthless human pushback when a feature hurt the player experience.

### 1. Prompts That Worked

| Real Prompt (Verbatim) | What JetBrains Air Did | Verified Result |
| :--- | :--- | :--- |
| *"ok could you check the branch feat/online-scores and see if there is any previous work related to the same"* *(visible in the left Rider pane above)* | Diffed `feat/sky-08-vault-recovery` against `feat/online-scores` (`c51a052 → fa78b82`) in 52 seconds, confirmed zero duplicated code, and isolated the exact missing piece: *"The earlier work built the server side and score submission, but the client never read the online leaderboard back."* | [`c51eaa3`](https://github.com/Ksantacr/memorycloud-sky-vault-game/commit/c51eaa3) — Wired `GET /api/scores` reads on startup, post-save, and `?view=board` polling with offline `localStorage` fallback (10 files, `+116/-12`). |
| *"When the cluchh mode message appear and is there always and players cannot seen the tutorial button"* *(with attached phone screenshot — right Rider pane above)* | Audited `HudOverlay.ts`, `TitleScreen.ts`, and `styles.css` at `360px` phone width, repositioned `CLUTCH MODE` beneath the timer so it never obscures `Tutorial`, moved the mobile sound toggle into the title footer under a full-width `PLAY` CTA, and verified unit tests + 6 browser tests + the 100-session stress test. | [`49a6982`](https://github.com/Ksantacr/memorycloud-sky-vault-game/commit/49a6982) — Decluttered title screen and eliminated mobile HUD overlaps (6 files, `+63/-75`). |
| *"save how much badge a user collected, user name, score and time, vault %, time and wave so the backend should be secure and use neon ... prevent user from ui sending some invalid values"* + *"docker-compose to avoid all infra setup for new devs"* | Because `src/domain/` had zero browser/Three.js imports, Air reused `MemoryCloudSession` directly on the server (`server/verifyRun.ts`) to replay server-seeded pick transcripts deterministically, then paired it with a one-command PostgreSQL + migration + Vite `compose.yaml` stack. | [`c51a052`](https://github.com/Ksantacr/memorycloud-sky-vault-game/commit/c51a052) & [`034eb68`](https://github.com/Ksantacr/memorycloud-sky-vault-game/commit/034eb68) — Tamper-resistant replay verification + zero-setup local Docker stack. |

### 2. Bugs Caught by AI Agent Reviews (Before Production)

Instead of trusting first-pass green builds, we ran structured multi-lens and blind dual-agent reviews against our diffs before merging. Those reviews caught real concurrency and API hardening bugs that never showed up on happy-path manual play:

- **Global Community Vault Async Race Conditions ([`0ccd2ec`](https://github.com/Ksantacr/memorycloud-sky-vault-game/commit/0ccd2ec), [`f86fce5`](https://github.com/Ksantacr/memorycloud-sky-vault-game/commit/f86fce5)):**
  - *Four-lens review catch:* A single shared sync flag caused a failed `PUT /api/community` write to block independent confirmed `GET` polling, and a single thrown write aborted remaining queued receipts. Separating `refresh()` and `flush()` in [`src/infrastructure/GlobalCommunityVault.ts`](src/infrastructure/GlobalCommunityVault.ts) with typed `CommunitySyncStatus` fixed partial progress and reload recovery.
  - *Blind dual-review catch:* Two independent reviewer agents spotted two subtler edge cases before deploy: (1) an older in-flight `GET` failure could flip `offline = true` *after* a newer `PUT` had already confirmed a rescue (fixed with a monotonic `confirmed` counter baseline guard), and (2) `retrying` briefly flickered `false` on a terminal HTTP `400` while another valid receipt was still queued. Both were locked down with `+202` lines of async concurrency tests in `tests/infrastructure/global-community-vault.test.ts`.
- **Score API Shared Quotas, Unbounded Tickets & Dropped Query Strings ([`9872f4a`](https://github.com/Ksantacr/memorycloud-sky-vault-game/commit/9872f4a), [`8d89ff3`](https://github.com/Ksantacr/memorycloud-sky-vault-game/commit/8d89ff3)):**
  - Review on the PostgreSQL score backend caught shared client rate-limit buckets across distinct callers and unbounded expired-ticket growth under load (fixed with isolated per-client quotas in `server/clientQuota.ts` and bounded ticket cleanup). A follow-up review on `compose.vite.mjs` caught the local adapter silently stripping URL query parameters and returning HTTP `400` on unexpected server failures.

### 3. Changes We Rejected — and Why

AI makes it dangerously easy to keep features simply because they already compile. Some of the most impactful quality leaps came from saying **no**:

- **Cut the `Overclock (-1♥, E)` Comeback Mechanic & Heart Refills ([`314e1cf`](https://github.com/Ksantacr/memorycloud-sky-vault-game/commit/314e1cf), 25 files, `-560/+434` lines):**
  We originally shipped an `Overclock` button (sacrifice 1 life for an instant 2.0s X-Ray Scan + 3.0s pick clock) plus Heart pickups. Real phone playtesting on Dec 27 immediately exposed why it failed for a live booth: the extra red pill collided with Air-9's speech bubble, clipped the lives counter off the left edge, and forced first-time booth visitors to parse two separate resource economies in under 10 seconds. We deleted `Overclock` and heart refills, moved actions to a bottom thumb dock with a pausable `Tutorial`, and replaced the extra mechanic with zero-rule-change **Clutch Mode** ([`9292b51`](https://github.com/Ksantacr/memorycloud-sky-vault-game/commit/9292b51)) on the last heart.

| Before — Dec 27 Real Phone Playtest (`Overclock` + HUD Overlap) | After — Clean `360x674` Mobile HUD + Storm Sky & Cloud9 Rim |
| :---: | :---: |
| <img src="docs/showcase-media/mobile-playtest-before-hud.jpg" alt="Dec 27 mobile playtest showing overlapping HUD and removed Overclock button" width="320" /> | <img src="docs/showcase-media/mobile-playtest-after-hud.png" alt="Updated 360px mobile HUD with bottom dock, no Overclock button, storm sky, and Cloud9 rim" width="320" /> |

- **Rejected Client-Trusted Score Payloads ([`c51a052`](https://github.com/Ksantacr/memorycloud-sky-vault-game/commit/c51a052)):**
  We pushed back against storing client-calculated `{ score, badges, elapsedMs }` directly in PostgreSQL, because any browser DevTools user could forge a #1 run. Instead, `POST /api/scores` issues a single-use server seed and `PUT /api/scores` replays the pick transcript through `src/domain/` before persisting.
- **Reverted Unneeded `@neon/config` & `@neon/env` Package Scaffolding (before [`7724b6d`](https://github.com/Ksantacr/memorycloud-sky-vault-game/commit/7724b6d)):**
  Automated Neon setup added `@neon/*` manifest entries to `package.json` and `package-lock.json` that neither the Vite client nor our Node serverless handlers used. We reverted those manifest edits to keep the dependency graph minimal and protect static offline booth builds.
- **Discarded Two Earlier Flat-UI Prototypes:**
  Rather than patching flat 2D card grids into submission, we threw them away and locked the sunlit 3D Sky Vault camera, lighting, and domain invariants before writing `src/`.

---

## Our 7-Phase JetBrains Rider + Air Workflow

![MemoryCloud: Sky Vault Key Art](docs/devpost-media/thumbnail-keyart-3x2.png)

### Phase 1: Structured 4-Round `/grill-me` Design Interview
Instead of prompting *"make me a memory game,"* we ran a structured 4-round `/grill-me` specification interview inside **JetBrains Air** to lock every gameplay invariant before scaffolding:

1. **Core Loop & Booth Hook:** Locked the 2-second booth pitch, untimed pre-game briefing modal (`TitleScreen.ts`), 3-picks-per-wave loop, and non-respawning 20-item Vault progression with a speed bonus for finishing under three minutes.
2. **Risk-Reward Tuning:** Three lives per run, no refills, and **3 Coins = 1 X-Ray Scan** (`Space`). The same red insect marks danger in the guide and in revealed crates. Players can pause with **Tutorial** and resume without losing time.
3. **Catalog & Brand Hygiene:** Fixed the exact 20-tool catalog in `src/domain/catalog/JetBrainsCatalog.ts` using official SVGs from `@jetbrains/logos`, complete with JetBrains trademark attribution and build-time `NOTICES.txt` generation.
4. **Offline Kiosk Resilience:** Required zero external runtime network requests, an immediate **Back to start** action, a 20-second idle auto-reset (automatically paused while typing initials), and dual-monitor `?view=board` synchronization via `BroadcastChannel` + `localStorage`.

### Phase 2: Pre-Code Visual Validation
To avoid repeating the flat presentation of our earlier prototypes, we validated visual targets inside our workflow before creating `src/`:

- **Sunlit Sky Vault 3D Arena:** Elevated marble-and-cobalt floating platforms, layered clouds, and glowing cyan/magenta crate trims instead of a dark empty void.
- **Readable Silhouette Hierarchy:** Distinct 3D Vault Crates, Gold Coins, Glitch Bugs, and **Air-9**—our reactive companion drone whose micro-dialogues respond to streaks and mistakes.
- **Frosted-Glass Booth UI:** A clean HUD that adapts down to mobile viewports (`360x674`) alongside a 20-tile Sky Vault Victory grid paired directly with the `Booth Top 10` leaderboard.

Zero application code was written until the camera framing (`FOV 40`, elevated arcade angle), lighting mood, and HUD hierarchy were locked.

| Wave 1 Reveal Phase | Turbo Drift & Motion Trails |
| :---: | :---: |
| ![Wave 1 Reveal Phase](docs/devpost-media/01-reveal-phase.png) | ![Turbo Drift Phase](docs/devpost-media/02-fast-drift-trails.png) |

### Phase 3: Domain-Specific GameDev Skill Loading
Rather than relying on generic web boilerplate, JetBrains Air loaded **11 focused GameDev skills** tailored to the hardest failure modes of browser 3D games:

- **3D Rendering & Shaders** (`threejs-scene-setup`, `threejs-materials-lighting`, `shader-programming`, `game-visuals`) — ACES Filmic tone mapping, `RoomEnvironment` PMREM reflections, selective `UnrealBloomPass`, and holographic scan shaders.
- **Camera, Motion & Feel** (`camera-systems`, `game-feel`, `game-loop`) — Trauma-based screen shake on Bug hits, squash-and-stretch crate reveals, and deterministic `10ms` fixed-slice simulation.
- **Web Audio Mixing** (`audio-design`) — Dual-bus mixer (`musicBus` + `sfxBus` with `DynamicsCompressorNode`), pentatonic pick escalation, native-pitch music stability, and clean cue deduplication.
- **UI, Performance & Browser QA** (`game-ui-ux`, `performance-optimization`, `web-game-playtest`) — Responsive frosted-glass HUD, bounded particle/trail allocations, and deterministic Playwright booth verification.

### Phase 4: Clean Architecture Contract-First Implementation
We defined the inward-pointing dependency boundary first (`src/domain/types.ts` and `src/application/ports.ts`), then built out four cleanly decoupled tracks inside JetBrains Rider and JetBrains Air:

```text
src/
├── domain/          # Pure TypeScript rules, Value Objects, Collections, Motion Strategies, DriftPath
│                    # (Zero imports from Three.js, DOM, Web Audio, Vite, or localStorage)
├── application/     # MemoryCloudSession fixed-step state machine, Phase handlers, Air9DialogueDirector
├── infrastructure/  # HybridAudioEngine (Web Audio + CC0 MP3s), LocalLeaderboardRepository,
│                    # BroadcastChannelSync, GlobalCommunityVault, OnlineRun, @jetbrains/logos registry
└── presentation/    # Three.js SkyVaultScene (ACES Filmic + Bloom + SkyRestoration) & Glassmorphism UI
api/                 # Vercel Node 22 Web Fetch handlers (/api/community, /api/scores)
server/              # PostgreSQL/Neon schema migrations, replay verification, shared request-body guard
```

1. **Domain & Application Track:** Immutable Value Objects (`Lives`, `Score`, `ScanCharge`, `CountdownClock`, `CratePosition`, `PlayerInitials`), First-Class Collections (`CollectibleVault`, `WaveCrates`, `Leaderboard`), 4 `DriftTrajectoryStrategy` curves (`GentleCross`, `FigureEight`, `DualRingWeave`, `ProSpiralShuffle`), `DriftPath` + `SeparationSolver`, and `MemoryCloudSession`.
2. **Infrastructure & Audio Track:** `HybridAudioEngine` (combining bundled CC0 chiptune tracks with procedural Web Audio SFX), `LocalLeaderboardRepository`, `BroadcastChannelSync`, and `@jetbrains/logos` SVG loader.
3. **3D Presentation & Booth UI Track:** `SkyVaultScene`, `SkyVaultEnvironment`, `SkyRestoration`, `CrateMeshFactory`, `TrailAndVfxSystem`, `TitleScreen`, `HudOverlay`, `VaultEndScreen`, and `SpectatorBoardView` (`?view=board`).
4. **Verification Track:** Vitest unit suites (`tests/domain/`, `tests/infrastructure/`) plus Playwright offline booth tests (`tests/browser/booth.spec.ts`) covering request blocking, subpath builds (`--base=/memorycloud/`), and live `BroadcastChannel` sync.

| X-Ray Scan | 20/20 Victory & Spectator Sync |
| :---: | :---: |
| ![X-Ray Scan](docs/devpost-media/03-xray-scan.png) | ![100% Victory Screen](docs/devpost-media/04-victory-vault-20.png) |

### Phase 5: Hypothesis-Driven Real-Device Debugging & Polish Chain
Where JetBrains Rider and JetBrains Air truly proved their worth was **post-alpha polish on real mobile and desktop runs**. Instead of guessing at visual or feel bugs, we used deterministic seeded probes (`?seed=` + `?testClock=1`) inside Air and Rider to measure, isolate, and fix subtle gameplay issues—then delivered visual atmosphere upgrades via a clean Feature Branch Chain:

1. **Eliminating Coplanar Z-Fighting Flicker (`CrateMeshFactory.ts`, [`669b512`](https://github.com/Ksantacr/memorycloud-sky-vault-game/commit/669b512)):** Mobile testing exposed bright striped flicker beneath revealed collectibles (`11/32` seeded frames). Root-cause inspection showed the crate's solid body and dark interior insert both terminated at `Y = 0.42`. Staggering the shell, interior floor, and lid geometry reduced bright-frame regressions from `11/32` to `0/32`.
2. **Frame-Rate-Independent Crate Crossings (`DriftPath.ts` + `SeparationSolver.ts`, [`253e07b`](https://github.com/Ksantacr/memorycloud-sky-vault-game/commit/253e07b)):** Stateless per-frame pair projection caused sudden `~1.04`-unit lateral jumps within `10ms` when two crates crossed paths, and front hitboxes could obscure rear crates in 8-crate waves. Precomputing phase-ordered `400`-step `DriftPath` formations with bounded catch-up and smooth pick-phase spacing (`1.65` separation over the final `10%` of drift) made crossings smooth at every refresh rate.
3. **Menu Audio & Same-Tab Crossfades (`HybridAudioEngine.ts`, [`314e1cf`](https://github.com/Ksantacr/memorycloud-sky-vault-game/commit/314e1cf)):** Reloading the page discarded decoded tracks. Same-tab navigation now keeps one `HybridAudioEngine` alive so it crossfades cleanly between title and victory music while preserving the mute state through a shared `SoundButton`.
4. **Atmosphere & Feedback Polish Chain (`feat/sky-02` → `feat/sky-05`):** Added **Dynamic Sky Restoration** ([`7a263a5`](https://github.com/Ksantacr/memorycloud-sky-vault-game/commit/7a263a5), transitioning from storm clouds to a turquoise sky at 0/5/10/15/20 rescues), higher-contrast crate corners + Cloud9 deck rim ([`af5232f`](https://github.com/Ksantacr/memorycloud-sky-vault-game/commit/af5232f)), last-heart **Clutch Mode** cues ([`9292b51`](https://github.com/Ksantacr/memorycloud-sky-vault-game/commit/9292b51)), and the **Victory Finale** sky sweep & tool-docking sequence ([`f282b14`](https://github.com/Ksantacr/memorycloud-sky-vault-game/commit/f282b14)).

### Phase 6: Automated Offline Booth QA & Deterministic 3:2 Media Pipeline
Using `window.__memoryCloudTelemetry`, we automated both end-to-end offline booth verification (`npm run test:booth`) and `1500x1000` (3:2) Devpost screenshot generation (`npm run capture:media`), proving zero console errors, zero external network calls, and a deterministic 20/20 Victory → Top 10 save → Spectator Board (`?view=board`) loop.

![Live Booth Spectator Board](docs/devpost-media/05-spectator-board.png)

### Phase 7: Hosted Global Community Vault, Verified Runs & Production Debugging
To bridge single-booth play with a public online demo while preserving strict offline fallback, we extended the architecture with serverless APIs on **Vercel** and **Neon PostgreSQL**:

1. **Anonymous Global Vault & Verified Replay (`api/community.ts`, `api/scores.ts`, `server/`):** Added a cross-device 1,000-rescue Global Community Vault backed by idempotent `X-Rescue-Id` receipts and an offline outbox queue (`Offline · N pending`), plus opt-in verified Online Top 10 runs that replay server-seeded picks through the pure `src/domain/` simulation.
2. **Production Root-Cause Fix — Vercel Empty `ReadableStream` (`server/requestBody.ts`, [`d252e96`](https://github.com/Ksantacr/memorycloud-sky-vault-game/commit/d252e96)):** Live deployment testing exposed HTTP `400` rejections on bodyless `PUT /api/community` and `POST /api/scores` writes because Vercel's Node 22 Fetch adapter attaches a non-null empty `ReadableStream` to `request.body`. We isolated the runtime difference, introduced `hasRequestBody` with regression tests (`tests/infrastructure/request-body.test.ts`), and confirmed real writes to Neon.
3. **Branch-First Neon + Vercel CI/CD (`.github/workflows/ci.yml`, [`ebdf44b`](https://github.com/Ksantacr/memorycloud-sky-vault-game/commit/ebdf44b)):** Configured PR verification (`tsc --noEmit`, Vitest, Node 22 ESM import checks for `api/`, Vite production build) paired with isolated Vercel Preview deployments bound to a schema-only Neon `preview` branch and GitHub branch protection on `main`.

![Global Community Vault Progress & Sync States](docs/devpost-media/community-vault-states.png)

---

## Human Leadership vs. AI Acceleration

| What Humans Led | What JetBrains Rider + JetBrains Air Accelerated |
| :--- | :--- |
| Rejecting two flat prototypes and cutting `Overclock (-1♥)` after real phone testing | Parallel multi-session execution inside Rider (cross-branch debugging + mobile HUD fixes simultaneously) |
| Game feel, real-device playtest critiques (flicker, crossing jumps, mobile HUD overlaps) | Hypothesis-driven root-cause probes (`11/32 → 0/32` flicker frames, `DriftPath` solver) |
| Risk-reward balancing (3 nonrenewable lives, non-respawning `20`-tool pace, Clutch Mode) | Multi-lens & blind dual-agent reviews catching async race conditions and quota leaks pre-deploy |
| Hackathon compliance, offline kiosk constraints, and JetBrains/CC0 attribution hygiene | Vitest domain/API suites, offline Playwright booth tests, and deterministic 3:2 media capture |
| Production architecture decisions (server-replay anti-cheat, Vercel + Neon isolation, zero-bloat deps) | Isolating Vercel's empty-stream HTTP `400` bug, Docker Compose dev stack, and PR CI ESM checks |

The biggest takeaway from building **MemoryCloud: Sky Vault** is that AI engineering tools shine brightest when humans hold the creative and architectural rudder: **lock domain invariants before coding, run adversarial reviews before shipping, cut features that hurt playability, and verify every fix with deterministic tests.**
