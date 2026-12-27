# Ranked run verification

The browser supplies only a transcript. The API must retrieve the seed and issue time from a trusted session and provide its own clock. Never deserialize a ticket from the score payload. Call `verifyRun(ticket, body, nowMs)` before writing anything. A null result means reject the request.

- `initials`: one to three uppercase ASCII letters or digits.
- `actions`: at most 180 accepted picks, each with a crate ID (`crateId`) and cumulative active game time (`atMs`). Keep insertion order for picks on the same tick.
- `endMs`: the exact active game time at victory or game over. Use 10 ms simulation ticks on both ends, excluding pauses. Maximum active play is 10 minutes; a ticket expires after 15 minutes of server time.

Record picks, not pointer attempts. Scans only reveal contents; they do not change the scoring or wave clock. The verifier uses the existing game session for timing, progression, score and collection. The timestamp comes from the server. No browser-supplied total, seed, rank or timestamp is accepted.

This verifies a possible run, not a human player. The HTTP layer must still bound request bytes before parsing, rate-limit requests and atomically consume a ticket with the score insert. Offline runs do not have a server ticket and stay local.
