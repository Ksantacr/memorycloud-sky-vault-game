# Ranked run verification

The browser supplies only a transcript. The API must retrieve the seed and issue time from a trusted session and provide its own clock. Never deserialize a ticket from the score payload. Call `verifyRun(ticket, body, nowMs)` before writing anything. A null result means reject the request.

- `initials`: one to three uppercase ASCII letters or digits.
- `actions`: at most 180 accepted picks, each with a crate ID (`crateId`) and cumulative active game time (`atMs`). Keep insertion order for picks on the same tick.
- `endMs`: the exact active game time at victory or game over. Use 10 ms simulation ticks on both ends, excluding pauses. Maximum active play is 10 minutes; a ticket expires after 15 minutes of server time.

Record picks, not pointer attempts. Scans only reveal contents; they do not change the scoring or wave clock. The verifier uses the existing game session for timing, progression, score and collection. The timestamp comes from the server. No browser-supplied total, seed, rank or timestamp is accepted.

This verifies a possible run, not a human player. Offline runs stay local.

## /api/scores

The Vercel Node handler requires a server-only DATABASE_URL (use the Neon pooled TLS URL in hosted environments) and the table defined in server/runs.sql.

- POST without a body issues a private token and seed (201). Start the seeded simulation after receiving them.
- PUT with Authorization: Bearer <token> and Content-Type: application/json submits the transcript above (16 KiB maximum). A successful response contains the saved entry (201). Invalid transcripts (422) do not consume the ticket. An atomic conditional update prevents a second save (409). Never publish the token.
- GET returns up to ten entries ranked by vault percentage, score, then fastest time. Public IDs are independent of tokens. When `VITE_SCORES_URL` is set, the game fetches this endpoint on startup and after verified submissions, and `?view=board` fetches on load, on leaderboard change notifications, and every 15 seconds (falling back to local storage if the initial read fails).

Tickets expire after 15 minutes of wall time, including pauses and submission time. Replay and cleanup share TICKET_LIFETIME_MS. Issuance removes at most 32 expired pending tickets, skipping locked rows for a later batch. Completed scores are retained.

Each warm instance allows 120 requests per client in a fixed one-minute window (429 on excess). Vercel supplies the client address via x-vercel-forwarded-for; local requests and missing addresses share a fallback quota. Clients behind one IP share a quota. The instance tracks up to 4,096 addresses and rejects new addresses until reset at capacity. Apply distributed throttling at the edge before public deployment.

Handler failures return 503. Server logs report only the operation and a fixed error category, not request bodies, tokens, credentials or raw database errors.

To include the integration test in npm test, set VAULT_TEST_PORT to the port of a disposable PostgreSQL server on 127.0.0.1 with user vault and database postgres. The test creates and removes its own schema and never uses DATABASE_URL.
