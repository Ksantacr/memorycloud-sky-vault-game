# Community Vault

## Global mode

The title, results and spectator screens show the same confirmed rescue count for everyone using the same database. The game sends a fresh random receipt for **each tool rescued**, even on a loss or if the player skips Online run and never saves a score. Neither the player's initials nor a stable player identifier, tool name or score is part of the receipt. The hosting service still handles network metadata such as IP addresses.

1. Provision the new table with `server/community.sql` against the intended PostgreSQL database. No score schema is required for the Vault.
2. Deploy the game and `api/community.ts` on the same origin. Set server-only `DATABASE_URL` to the pooled connection and set `VITE_GLOBAL_VAULT=true` **at build time**. Never expose the connection string to Vite. Configure edge rate limits for the public endpoint before launch.
3. Leave `VITE_SCORES_URL` unset to omit ranked runs, or configure the [separate score service](../server/README.md). Recording initials and entering the leaderboard are never required for the Vault.
4. In two independent browsers, open the game and `?view=board`. Rescue one tool without selecting Online run. The board's global meter should advance within a polling interval (five seconds plus network latency). Live gameplay status remains local; Booth Top 10 stays local unless `VITE_SCORES_URL` is also configured.

Compose enables the global meter with its own PostgreSQL database. Static hosting alone cannot serve the API: omit the flag for standalone builds. Switching modes never imports old booth totals. Use a separate database and origin for a new event.

### Delivery and limits

- The client queues a separate receipt in browser storage before sending a bodyless `PUT /api/community` with an `X-Rescue-Id` UUID. The database primary key counts a receipt once, even on simultaneous retries. `GET` and successful `PUT` return only `{ "total": number }`.
- Gameplay does not wait for the network. Every five seconds the meter reads the shared total independently of uploads, even when writes are rate-limited. Pending rescues clear one at a time as the server confirms them.
- **Retrying** means a write failed temporarily. The receipt stays queued for the next poll, reconnection or reload. **Offline** indicates the shared total could not be refreshed. **Rejected** counts malformed receipts (HTTP 400) discarded in this tab; later rescues still sync. If storage is blocked or full, keep the tab open until pending receipts sync. Clearing browser storage can lose unsent rescues.
- Anonymous contributions are **not verified scores**. A client can invent fresh receipts. Writes share a 120-per-minute quota per client per warm instance; a busy venue behind one IP may see delayed updates. Use this as a cooperative meter, not a prize or ranking system.
- Run the integration test with `VAULT_TEST_PORT` as described in the server guide. For the browser check, use an isolated local database with the table above, run `npm run dev -- --config compose.vite.mjs --host 127.0.0.1 --port 4176 --strictPort` with the server URL, global flag and optional scores enabled, then set `VAULT_GLOBAL_E2E=1` and run `npm run test:booth -- --grep "Global Vault"` in a separate shell. The test adds a real receipt.

## Offline booth

Run one player window per booth. Open the spectator board in the same browser profile, using the same protocol, hostname and port. The local server does not need venue Wi-Fi. A different browser profile or computer has its own total.

1. Start with a fresh event profile. Open the board and note the count.
2. Rescue a tool. The board should advance before the player submits a score.
3. Let the timer expire. Start another run and reload the board. The previous contribution should remain.

The game emits a `crate-picked` event only for accepted picks. The application counts collectible picks, not leaderboard saves, completed runs or unique visitors. Only the player writes the total. The board loads it on startup and rereads it on browser storage notifications. Missed notifications do not need replay after a reload.

The counter uses `memorycloud.community.v1`, separate from the Top 10. The normal 20-second handoff never resets it. Use a fresh profile for a new event rather than clearing an active booth. If storage is unavailable, the player meter indicates that progress is temporary. Reloading may lose those contributions and a separate board cannot receive them. Do not run multiple player windows against the same total: concurrent writes can overwrite one another.
