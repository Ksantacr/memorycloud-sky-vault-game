# AI Showcase: How JetBrains Rider & JetBrains Air Built MemoryCloud: Sky Vault

> **Bonus Prize Submission — Best AI-Powered Workflow Story**  
> **Primary Category:** Category 3 — Event Mini Game (*Cloud9 x JetBrains: Sky's The Limit Hackathon 2026*)  
> **Repository:** [github.com/Ksantacr/memorycloud-sky-vault-game](https://github.com/Ksantacr/memorycloud-sky-vault-game)  
> **Live Demo:** [memorycloud-sky-vault.vercel.app](https://memorycloud-sky-vault.vercel.app/) ([Spectator Board](https://memorycloud-sky-vault.vercel.app/?view=board))

Before writing a single line of TypeScript for **MemoryCloud: Sky Vault**, we had already seen what happens when you rush into AI code generation without a locked design: two earlier prototype attempts collapsed under generic flat UI cards, low-juice interactions, and brittle coupling between rendering and game state.

For the final build, we paired **JetBrains Rider** (our primary IDE workspace in `.idea/`) with **JetBrains Air** as an architectural orchestrator—turning a structured engineering workflow into a cohesive, offline-ready Three.js arcade mini-game built for live Cloud9 x JetBrains booths.

![MemoryCloud: Sky Vault Key Art](docs/devpost-media/thumbnail-keyart-3x2.png)

---

## At a Glance: Toolchain & Roles

| Tool / Layer | Role in MemoryCloud: Sky Vault |
| :--- | :--- |
| **JetBrains Rider** | Primary IDE for TypeScript/WebGL editing, workspace inspection (`.idea/`), refactoring, and test execution. |
| **JetBrains Air** | Architectural orchestrator across design interviews, visual concept alignment, Clean Architecture implementation, playtest-driven debugging, and Playwright QA. |
| **11 Modular GameDev Skills** | Local domain skills (gitignored so the public repo ships clean MIT application code) enforcing Three.js lighting, trauma-based game feel, dual-bus audio mixing, and browser playtesting discipline. |

*(Note on transparency: **Junie** appears inside the game as one of the 20 collectible JetBrains tools in `src/domain/catalog/JetBrainsCatalog.ts`, not as the coding agent used to author this repository.)*

---

## Our 7-Phase JetBrains Rider + Air Workflow

### Phase 1: Structured 4-Round `/grill-me` Design Interview
Instead of prompting *"make me a memory game,"* we ran a structured 4-round `/grill-me` specification interview inside **JetBrains Air** to lock every gameplay invariant before scaffolding:

1. **Core Loop & Booth Hook:** Locked the 2-second booth pitch, untimed pre-game briefing modal (`TitleScreen.ts`), 3-picks-per-wave loop, and non-respawning 20-item Vault progression so full runs finish with a speed bonus for finishing under three minutes.
2. **Risk-Reward Tuning:** Three lives per run, no refills, and **3 Coins = 1 X-Ray Scan** (Space). The same red insect marks danger in the guide and in revealed crates. Players can pause with **Tutorial** and resume without losing time.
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
│                    # BroadcastChannelSync, @jetbrains/logos asset registry
└── presentation/    # Three.js SkyVaultScene (ACES Filmic + Bloom + VFX) & responsive Glassmorphism UI
api/                 # Vercel Node 22 Web Fetch handlers (/api/community, /api/scores)
server/              # PostgreSQL/Neon schema migrations, replay verification, shared request-body guard
```

1. **Domain & Application Track:** Immutable Value Objects (`Lives`, `Score`, `ScanCharge`, `CountdownClock`, `CratePosition`, `PlayerInitials`), First-Class Collections (`CollectibleVault`, `WaveCrates`, `Leaderboard`), 4 `DriftTrajectoryStrategy` curves (`GentleCross`, `FigureEight`, `DualRingWeave`, `ProSpiralShuffle`), `DriftPath` + `SeparationSolver`, and `MemoryCloudSession`.
2. **Infrastructure & Audio Track:** `HybridAudioEngine` (combining bundled CC0 chiptune tracks with procedural Web Audio SFX), `LocalLeaderboardRepository`, `BroadcastChannelSync`, and `@jetbrains/logos` SVG loader.
3. **3D Presentation & Booth UI Track:** `SkyVaultScene`, `SkyVaultEnvironment`, `CrateMeshFactory`, `TrailAndVfxSystem`, `TitleScreen`, `HudOverlay`, `VaultEndScreen`, and `SpectatorBoardView` (`?view=board`).
4. **Verification Track:** Vitest unit suites (`tests/domain/`, `tests/infrastructure/`) plus Playwright offline booth tests (`tests/browser/booth.spec.ts`) covering request blocking, subpath builds (`--base=/memorycloud/`), and live `BroadcastChannel` sync.

| X-Ray Scan | 20/20 Victory & Spectator Sync |
| :---: | :---: |
| ![X-Ray Scan](docs/devpost-media/03-xray-scan.png) | ![100% Victory Screen](docs/devpost-media/04-victory-vault-20.png) |

### Phase 5: Hypothesis-Driven Real-Device Debugging with Rider + Air
Where JetBrains Rider and JetBrains Air truly proved their worth was **post-alpha polish on real mobile and desktop runs**. Instead of guessing at visual or feel bugs, we used deterministic seeded probes (`?seed=` + `?testClock=1`) inside Air and Rider to measure, isolate, and fix four subtle gameplay issues:

1. **Eliminating Coplanar Z-Fighting Flicker (`CrateMeshFactory.ts`):** Mobile testing exposed bright striped flicker beneath revealed collectibles (`11/32` seeded frames). Root-cause inspection showed the crate's solid body and dark interior insert both terminated at `Y = 0.42`. Staggering the shell, interior floor, and lid geometry reduced bright-frame regressions from `11/32` to `0/32`.
2. **Frame-Rate-Independent Crate Crossings (`DriftPath.ts` + `SeparationSolver.ts`):** Stateless per-frame pair projection caused sudden `~1.04`-unit lateral jumps within `10ms` when two crates crossed paths, and front hitboxes could obscure rear crates in 8-crate waves. Precomputing phase-ordered `400`-step `DriftPath` formations with bounded catch-up and smooth pick-phase spacing (`1.65` separation over the final `10%` of drift) made crossings silky-smooth at every refresh rate and kept Wave 8 picks unobstructed.
3. **Menu audio and navigation:** Reloading the page discarded the decoded tracks. Same-tab navigation now keeps one `HybridAudioEngine` alive, so it can crossfade between the title and victory tracks without losing the mute setting. The HUD and spectator board use the same `SoundButton`.
4. **Untimed Pre-Game Briefing & Mobile HUD Fit (`TitleScreen.ts`, `styles.css`):** So first-time booth visitors never lose wave seconds while reading instructions, we gated timed simulation behind an accessible mission-briefing dialog (`PLAY` / `Enter`) and reflowed HUD action pills cleanly for narrow `360x674` mobile screens.

### Phase 6: Automated Offline Booth QA & Deterministic 3:2 Media Pipeline
Using `window.__memoryCloudTelemetry`, we automated both end-to-end offline booth verification (`npm run test:booth`) and `1500x1000` (3:2) Devpost screenshot generation (`npm run capture:media`), proving zero console errors, zero external network calls, and a deterministic 20/20 Victory → Top 10 save → Spectator Board (`?view=board`) loop.

![Live Booth Spectator Board](docs/devpost-media/05-spectator-board.png)

### Phase 7: Hosted Global Community Vault, Verified Runs & Production Debugging
To bridge single-booth play with a public online demo while preserving strict offline fallback, we extended the architecture with serverless APIs on **Vercel** and **Neon PostgreSQL**:

1. **Anonymous Global Vault & Verified Replay (`api/community.ts`, `api/scores.ts`, `server/`):** Added a cross-device 1,000-rescue Global Community Vault backed by idempotent `X-Rescue-Id` receipts and an offline outbox queue (`Offline · N pending`), plus opt-in verified Online Top 10 runs that replay server-seeded picks through the pure `src/domain/` simulation.
2. **Production Root-Cause Fix — Vercel Empty `ReadableStream` (`server/requestBody.ts`):** Live deployment testing exposed HTTP `400` rejections on bodyless `PUT /api/community` and `POST /api/scores` writes because Vercel's Node 22 Fetch adapter attaches a non-null empty `ReadableStream` to `request.body`. We isolated the runtime difference, introduced `hasRequestBody` with regression tests (`tests/infrastructure/request-body.test.ts`), and confirmed real writes to Neon.
3. **Branch-First Neon + Vercel CI/CD (`.github/workflows/ci.yml`):** Configured PR verification (`tsc --noEmit`, Vitest, Node 22 ESM import checks for `api/`, Vite production build) paired with isolated Vercel Preview deployments bound to a schema-only Neon `preview` branch so preview testing never modifies `production` data.

![Global Community Vault Progress & Sync States](docs/devpost-media/community-vault-states.png)

---

## Human Leadership vs. AI Acceleration

| What Humans Led | What JetBrains Rider + JetBrains Air Accelerated |
| :--- | :--- |
| Rejecting two earlier flat prototypes and setting a high sunlit 3D visual bar | Parallel Clean Architecture implementation across Domain, Three.js Scene, Audio, and UI |
| Game feel, real-device playtest critiques (flicker, crossing jumps, audio pitch, mobile HUD) | Hypothesis-driven root-cause probes (`11/32 → 0/32` flicker frames, `DriftPath` solver) |
| Risk-reward balancing (three nonrenewable lives, non-respawning `20`-tool pace) | Procedural Web Audio synthesis, ACES Filmic + Bloom post-processing, and responsive CSS |
| Hackathon compliance, offline kiosk constraints, and JetBrains/CC0 attribution hygiene | Vitest domain suites, offline Playwright booth tests, and deterministic 3:2 media capture |
| Production architecture decisions (Vercel + Neon isolation, zero-secret PR workflow, anonymous privacy boundary) | Isolating Vercel's empty-stream HTTP `400` bug, branch-first Neon schema migrations, and PR CI ESM checks |

The biggest takeaway from building **MemoryCloud: Sky Vault** is that AI engineering tools shine brightest when humans hold the creative and architectural rudder: **lock domain invariants before coding, keep business rules independent of rendering frameworks, and verify every playtest fix with deterministic measurements.**
