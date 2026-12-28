# Demo Video Script — MemoryCloud: Sky Vault

**Target length:** 2:40 (hard limit: judges only review the first 3:00)
**Platform:** YouTube, visibility **Public**
**Voiceover:** Leave space for game audio and the reveal before each pick.

---

## 1. Before recording

- [ ] Run a production build locally (`npm run build` and `npm run preview -- --host 127.0.0.1 --port 4173 --strictPort`), or use the live demo URL.
- [ ] Browser at 1920x1080, zoom 100%, bookmarks bar hidden, no other tabs or notifications.
- [ ] Use a fresh browser profile and record real scores. Leave the event leaderboard intact.
- [ ] Open a second window in the same browser profile and on the same origin with `?view=board` for the Spectator Board shot.
- [ ] Rider open on the project, with `src/domain/`, `AI_SHOWCASE.md` and a terminal ready.
- [ ] Recorder: OBS (1080p, 60 fps). Record **game audio** on its own track, and the voiceover separately.
- [ ] Practice a run until you can reach Wave 3–4 with a coin charge, and record one full 20/20 run for the Victory shot.
- [ ] Capture the sky at 0, 5, 10, 15 and 20 rescues. Cut between matching angles during the wave explanation. Show the last-heart Clutch Mode cue during the lives segment and keep the SKY RESTORED transition before the results shot.

> Tip: record gameplay first and the voiceover afterwards over the edited footage. This is much easier than talking while playing.

---

## 2. Shot list and voiceover

| Time | On screen | Voiceover |
| :--- | :--- | :--- |
| **0:00 – 0:12** | Show the player and spectator screens together. Cut from a successful pick to the board updating. | "One fan plays. Everyone in line can follow the action. MemoryCloud turns one Cloud9 booth computer into a two-screen arcade challenge, even without venue Wi-Fi." |
| **0:12 – 0:42** | Click **PLAY**, point out the red bug, then click **START**. Wave 1: **MEMORIZE!** reveal → crates close → **WATCH CLOSELY** → **TURBO DRIFT!** → pick 3 crates. Show a tool flying into the vault counter (1/20). | "Each wave follows the same pattern. First, the crates open: memorize where the JetBrains tools, coins and red Glitch Bugs are. Then the crates close and move around the arena, slowly at first, then in Turbo Drift. When the timer starts, you pick three crates. The opening guide lets you learn the rules before the clock starts." |
| **0:42 – 1:05** | Wave 3–4: pick a Bug once (heart lost, screen shake), then collect a 3rd coin and press **Space** for the X-Ray Scan. | "Pick a Bug and you lose a life. You get three lives for the entire run. Gold coins charge the X-Ray Scanner: three coins, press Space, and you can see inside every crate for a moment." |
| **1:05 – 1:20** | Open **Tutorial** during a pick. Show the frozen timer, select **RESUME**, then finish the wave and show the next-wave message. | "Need a reminder? The guide pauses the game. This red bug always costs a life. Finish your three picks and watch for the next wave." |
| **1:20 – 1:40** | Victory run: vault at 19/20 → final rescue → **VICTORY — SKY VAULT COMPLETE** with all 20 tool tiles. Type initials and click **SAVE**. | "Rescued tools never come back, so every wave gets you closer to twenty out of twenty. Finish under three minutes for a speed bonus. Then you save your initials to the Booth Top 10." |
| **1:40 – 2:00** | Cut to the spectator board after saving. Highlight the new rank and Community Vault meter. Return to the title screen and show the same total. | "Every rescue counts toward the booth’s goal of a thousand, even if you lose. The next player picks up where you left off. The board and Top 10 work offline. Online runs can verify scores separately, but the Community Vault stays on this computer." |
| **2:00 – 2:30** | Show a real JetBrains Air session, the tutorial pause logic in Rider and the matching browser test. Cut back to the frozen timer and resume play. | "What happens if a first-time player needs help while the clock is running? We used JetBrains Air and Rider to work through that problem. Opening the tutorial pauses the round. Here is the test that checks the timer, and here is the same moment in the game. The player can read without losing time." |
| **2:30 – 2:40** | Back to the title screen. On-screen text: the live demo URL and the repo URL. | "MemoryCloud: Sky Vault. Track the crates. Dodge the Bugs. Restore one hundred percent. Thanks for watching!" |

---

## 3. YouTube upload

**Title**
```text
MemoryCloud: Sky Vault — Cloud9 x JetBrains Hackathon 2026 Demo
```

**Description**
```text
MemoryCloud: Sky Vault is a 3D arcade memory game for the Cloud9 x JetBrains event booth (Category 3: Event Mini Game). Play offline and contribute to the local Community Vault. Builds with a scores service also offer opt-in online score verification.

A storm glitch locked all 20 JetBrains tools in Cloud9's Sky Vault. Track drifting crates, dodge Glitch Bugs, trigger X-Ray Scans and restore 100%.

▶ Play: https://ksantacr.github.io/memorycloud-sky-vault-game/
▶ Spectator board: https://ksantacr.github.io/memorycloud-sky-vault-game/?view=board
▶ Source code: https://github.com/Ksantacr/memorycloud-sky-vault-game
▶ How we built it with JetBrains Rider + JetBrains Air: https://github.com/Ksantacr/memorycloud-sky-vault-game/blob/main/AI_SHOWCASE.md

Built with TypeScript, Three.js, Web Audio API and Vite in JetBrains Rider and JetBrains Air.

00:00 The pitch
00:12 How a wave works
00:42 Lives and X-Ray Scan
01:05 Pause, tutorial and next wave
01:20 Victory and Top 10
01:40 Community Vault and the offline spectator board
02:00 How we built it

JetBrains, the JetBrains logo, and all JetBrains product names and logos are trademarks of JetBrains s.r.o. All audio is CC0 or generated procedurally.
```

**Settings**
- Visibility: **Public** (not Unlisted, Private or Scheduled)
- Audience: **No, it's not made for kids**
- Thumbnail: `docs/devpost-media/thumbnail-3x2.png` (YouTube accepts 16:9 best; crop if needed)
- Music: only the in-game CC0 audio and your voice. No copyrighted songs.

After the upload, open the link in an incognito window to check that it plays, then paste it in Devpost → **Demo video URL**.
