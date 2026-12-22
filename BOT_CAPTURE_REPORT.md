# NightCamp Bot — Network Capture Report

## Capture summary

- Capture duration: 210 seconds (3 minutes 30 seconds)
- Captured records: 3
- Pending requests at stop: 0
- Transport observed: Fetch
- Scope: allowlisted NightCamp service heartbeat endpoint only
- Sensitive response fields were redacted in the source capture. This report further omits session-expiry metadata and the Discord invite URL.

## Observed requests

| Elapsed time | Endpoint | HTTP status | Duration | hbSeq |
|---:|---|---:|---:|---:|
| 41 s | `/api/heartbeat` | 200 | 615 ms | 139 |
| 101 s | `/api/heartbeat` | 200 | 493 ms | 140 |
| 161 s | `/api/heartbeat` | 200 | 543 ms | 141 |

## Sanitized response shape

All three responses reported:
- `ok: true`
- `activeSessions: 1`
- `maxSessions: 1`
- `maxTabsPerDevice: 5`
- `tier: "vip"`
- `features.life: true`
- `features.telegram: true`
- `hbSeq` increased from 139 to 141
- `hbProof` was present but redacted in the capture

## Findings

1. The browser observed three successful Fetch calls to `/api/heartbeat`.
2. HTTP 200 confirms the heartbeat requests received successful HTTP responses.
3. The heartbeat sequence advanced by one per observed response (139, 140, 141), consistent with periodic heartbeat activity during this capture.
4. This capture did **not** include `/api/auth`, `/api/party/sync`, `/api/respawn/report`, or `/api/respawn/list`.
5. No bot payload, command list (`cmds`), command dispatcher, movement logic, combat logic, skill/item logic, or travel logic was observed in these three records.

## Limitations

- The capture script observed Fetch/XHR only; it did not capture WebSocket traffic or other transports.
- Only three heartbeat responses were recorded. This is not enough to infer the bot's controller behavior.
- The response proves heartbeat success, not that the bot's gameplay actions or remote command channel were captured.

## Recommended next capture

Use a fresh capture during a normal bot session and verify whether requests to `/api/auth` and `/api/party/sync` appear. Keep credentials, cookies, authorization headers, license values, device identifiers, session tokens, and proof fields out of any shared report. Do not publish raw HAR files or unredacted network logs.
