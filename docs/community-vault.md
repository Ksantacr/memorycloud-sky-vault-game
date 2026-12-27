# Community Vault: one booth today, multiple stations later

## Current setup

Run one player window per booth. Open the spectator board in the same browser profile, using the same protocol, hostname and port. The local server does not need venue Wi-Fi. A different browser profile or computer has its own total.

1. Start with a fresh event profile. Open the board and note the count.
2. Rescue a tool. The board should advance before the player submits a score.
3. Let the timer expire. Start another run and reload the board. The previous contribution should remain.

The game emits a `crate-picked` event only for accepted picks. The application counts collectible picks, not leaderboard saves, completed runs or unique visitors. Only the player writes the total. The board loads it on startup and rereads it on browser storage notifications. Missed notifications do not need replay after a reload.

The counter uses `memorycloud.community.v1`, separate from the Top 10. The normal 20-second handoff never resets it. Use a fresh profile for a new event rather than clearing an active booth. If storage is unavailable, the player meter indicates that progress is temporary. Reloading may lose those contributions and a separate board cannot receive them. Do not run multiple player windows against the same total: concurrent writes can overwrite one another.

## Future improvement: a shared event across stations

Only add a service when separate computers need one live goal. Keep scoring and the pick event local so a network outage never stops play.

- **Capture:** assign an event, station and unique run ID. Persist one contribution per rescued tool in a local outgoing queue before sending. A tool ID alone is not unique across runs.
- **Reconcile:** the service accepts each event/station/run/tool combination once. Record acceptance and increment the event total together. Retry unacknowledged entries after reconnecting; never add whole station totals on retry.
- **Display:** send versioned totals to boards. On reconnect, fetch the latest snapshot, ignore older versions and distinguish pending local rescues from the confirmed total.
- **Operate:** separate events by ID so delayed deliveries cannot affect the next event. Keep initials out of contribution records. Test duplicate delivery, two simultaneous stations, network loss and rollover before enabling this mode.

The current build has no remote queue, server or cross-device synchronization.
