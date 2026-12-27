# AI Showcase: How JetBrains Rider & JetBrains Air Built MemoryCloud: Sky Vault

> **Bonus Prize Submission — Best AI-Powered Workflow Story**  
> **Primary Category:** Category 3 — Event Mini Game (*Cloud9 x JetBrains: Sky's The Limit Hackathon 2026*)

Before writing a single line of TypeScript for **MemoryCloud: Sky Vault**, we had already seen what happens when you rush into AI code generation without a locked design: two earlier prototype attempts collapsed under generic flat UI cards, low-juice interactions, and brittle coupling between rendering and state.

For the final build, we paired **JetBrains Rider** (our primary IDE workspace in `.idea/`) with **JetBrains Air** as an architectural orchestrator—turning a 5-phase engineering pipeline into a cohesive, offline-ready Three.js arcade game.

---

## Toolchain Honesty & Setup

- **JetBrains Rider:** Primary IDE for TypeScript editing, project navigation, test execution, and workspace inspection (`.idea/`).
- **JetBrains Air:** Orchestrated the structured design interview, pre-code visual alignment, skill-guided architecture, parallel layer implementation, and automated browser QA.
- **11 Modular GameDev Agent Skills (`awesome-gamedev-agent-skills`):** Loaded locally (and gitignored so the public repository ships clean MIT application code) to enforce domain-tested Three.js rendering, game feel, audio mixing, and Playwright playtesting discipline.

*(Note: **Junie** appears inside the game as one of the 20 collectible JetBrains tools, not as the coding agent used to author the repository.)*

---

## The 5-Phase Workflow

### Phase 1: Structured 4-Round `/grill-me` Design Interview
Instead of prompting *"make me a memory game,"* we ran a structured 4-round `/grill-me` specification session inside JetBrains Air to lock every gameplay invariant before scaffolding:

1. **Core Loop & Booth Hook:** Locked the 2-second booth pitch, 3-picks-per-wave structure, and non-respawning 20-item Vault progression so runs reliably finish in under 3 minutes.
2. **Risk-Reward Tuning:** Balanced starting at **2 lives** (max 3), **3 Coins = 1 X-Ray Scan** (`Space`), and the signature **Overclock (`E`)** comeback trade (`-1 life` for instant `2.0s` X-Ray + `+3.0s` pick time).
3. **Catalog & Brand Hygiene:** Fixed the exact 20-tool catalog in `src/domain/catalog/JetBrainsCatalog.ts` using official SVGs from `@jetbrains/logos`, complete with JetBrains trademark attribution.
4. **Kiosk Resilience:** Required zero external network calls, 20-second idle auto-reset (pausing during initials input), and dual-monitor `?view=board` synchronization via `BroadcastChannel`.

### Phase 2: Pre-Code Visual Validation (3 Concept Art Mockups)
To prevent repeating the flat visual presentation of earlier attempts, we generated and critiqued **three visual concept targets** before creating `src/`:

1. **Sunlit Sky Vault 3D Arena:** Elevated floating marble-and-cobalt platforms, volumetric-style cloud layers, and glowing cyan/magenta crate trims rather than a dark empty void.
2. **Prop & Mascot Sheet:** Distinct silhouettes for the 3D Vault Crates, Gold Coins, Glitch Bugs, and **Air-9** (our floating companion drone whose micro-dialogues react to tempo shifts, rescues, and mistakes).
3. **Victory 20/20 Frosted-Glass End Screen:** A 20-tile Sky Vault collection grid paired directly beside the `Booth Top 10` leaderboard so waiting players immediately see what 100% completion looks like.

Zero application code was written until the visual direction, camera angle (`FOV 40`, elevated isometric-style framing), and HUD hierarchy were approved.

### Phase 3: Domain-Specific Skill Loading (11 GameDev Skills)
Rather than relying on generic boilerplate advice, JetBrains Air loaded **11 focused GameDev Agent Skills** covering the hardest failure modes of web 3D games:

- `threejs-scene-setup`, `threejs-materials-lighting`, `shader-programming`, `game-visuals` — ACES Filmic tone mapping, `RoomEnvironment` PMREM reflections, selective `UnrealBloomPass`, and crate rim shaders.
- `camera-systems`, `game-feel`, `game-loop` — Trauma-based screen shake on Bug hits, zoom pulses, squash-and-stretch opening animations, and deterministic `10ms` fixed-slice simulation.
- `audio-design` — Dual-bus Web Audio mixer (`musicBus` + `sfxBus` with `DynamicsCompressorNode`), pentatonic pick pitch escalation, low-pass mellow filter on Game Over, and zero-clipping ducking.
- `game-ui-ux`, `performance-optimization`, `web-game-playtest` — Frosted-glass responsive HUD, bounded particle/trail allocations, and headless Playwright booth playtesting.

Keeping `.agents/` gitignored ensures the public repo remains lightweight, readable, and strictly MIT-licensed.

### Phase 4: Clean Architecture Contract-First Parallel Execution
We defined the inward-pointing dependency boundary first (`src/domain/types.ts` and `src/application/ports.ts`), then dispatched parallel implementation tracks with disjoint file ownership:

1. **Domain & Application Track:** Pure TypeScript Value Objects (`Lives`, `Score`, `ScanCharge`, `CountdownClock`, `CratePosition`, `PlayerInitials`), First-Class Collections (`CollectibleVault`, `WaveCrates`, `Leaderboard`), 4 `DriftTrajectoryStrategy` implementations + `SeparationSolver`, `MemoryCloudSession`, and `Air9DialogueDirector`—with **zero** imports from `three`, DOM, or Web Audio.
2. **Infrastructure & Audio Track:** `HybridAudioEngine` (bundling CC0 chiptune tracks with procedural Web Audio SFX), `LocalLeaderboardRepository`, `BroadcastChannelSync`, and `@jetbrains/logos` icon loader.
3. **3D Presentation Track:** `SkyVaultScene`, `SkyVaultEnvironment`, `CrateMeshFactory`, `TrailAndVfxSystem`, and `CratePointerController`.
4. **HUD & Booth UI Track:** `TitleScreen`, `HudOverlay`, `Air9Avatar`, `VaultEndScreen`, and `SpectatorBoardView` (`?view=board`).
5. **QA & Verification Track:** Unit tests (`tests/domain/`, `tests/infrastructure/`) plus Playwright booth end-to-end tests (`tests/browser/booth.spec.ts`) covering offline network blocking, subpath builds (`--base=/memorycloud/`), and live `BroadcastChannel` sync.

Because every module communicated through typed DTOs (`GameViewState`, `DomainEvent`, `BoothBroadcastMessage`), all four tracks integrated cleanly without merge conflicts or circular dependencies.

### Phase 5: Automated Offline Booth Playtesting & 3:2 Media Pipeline
Using `window.__memoryCloudTelemetry` (with deterministic `?seed=` and `?testClock=1` test hooks), we automated both functional booth QA (`npm run test:booth`) and deterministic `1500x1000` (3:2) screenshot capture (`npm run capture:media`), proving zero console errors, zero external requests, and a verified end-to-end 20/20 Victory run before packaging.

---

## Human Leadership vs. AI Acceleration

| What Humans Led | What JetBrains Rider + Air Accelerated |
| :--- | :--- |
| Rejecting two earlier low-juice prototypes and setting a high visual bar | Parallel scaffolding across Domain, Application, Three.js Scene, and UI |
| Game feel & risk-reward balancing (2 starting lives, Overclock `-1♥` trade, 20-tool non-respawning pace) | Implementing 4 choreographed 3D motion strategies + `SeparationSolver` |
| Hackathon rule compliance, offline kiosk constraints, and JetBrains trademark/CC0 attribution hygiene | Writing procedural Web Audio synth cues, Bloom post-processing, and glassmorphism CSS |
| Final playtesting judgment, pacing tweaks, and live demo curation | Writing Vitest unit suites and deterministic Playwright booth & media automation |

The biggest lesson from building **MemoryCloud: Sky Vault** is that AI tools shine brightest when humans hold the architectural and creative rudder firmly: **lock the domain invariants first, validate visuals before coding, enforce strict layer boundaries, and verify every claim with real automated runs.**
