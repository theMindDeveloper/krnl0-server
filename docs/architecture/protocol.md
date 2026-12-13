# Protocol 1 — for KRNL0 clients

How the KRNL0 desktop app and the KRNL0 web app talk to a KRNL0 server (Decision S9). Everything is HTTPS; JSON bodies; errors are `{ "error": { "code", "message", ... } }`.

## Authentication

| Client | How | Writes also need |
|---|---|---|
| Web app (same origin) | Cookie `__Host-krnl0` from `POST /api/v1/auth/login` | `X-KRNL0-CSRF: <csrf>` and the browser's `Origin` |
| Desktop app | `Authorization: Bearer k0d_…` from `POST /api/v1/devices/pair` | nothing else |

**Pairing the desktop app (self-signed servers):** first `GET /api/v1/health` without verifying the certificate, show `tls.fingerprint` to the owner ("Does it match `krnl0 fingerprint` on your server?"), then download `/ca.crt`, check its SHA-256 equals that fingerprint, and from then on verify every connection against that CA only (pin it). Host names do not need to match: the pinned CA is the identity. For `files`/`proxy` servers (`tls.fingerprint` is null) use normal certificate checks.

## Endpoints

| Method and path | Auth | Body → answer |
|---|---|---|
| `GET /api/v1/health` | none | `{ ok, name, version, protocol, website, appSync, viewsApi, needsSetup, timeZone, tls: { mode, fingerprint } }` |
| `POST /api/v1/setup` | setup code | `{ code, password }` → 201. 401 `bad-code`, 400 `weak-password`, 409 `claimed` |
| `POST /api/v1/auth/login` | password | `{ password, code? }` → `{ csrf, session }` + cookie. 401 `bad-login` / `totp-required`, 429 `locked` / `rate-limited` (`Retry-After`) |
| `POST /api/v1/auth/logout` | session | → `{ ok }` |
| `GET /api/v1/auth/session` | session | → `{ csrf, session, createdAt }` (after a page reload) |
| `POST /api/v1/devices/pair` | password | `{ password, code?, name, platform }` → 201 `{ deviceId, token, protocol, version, timeZone, fingerprint }` |
| `GET /api/v1/devices` · `DELETE /api/v1/devices/:id` | any | list (with `current`) · revoke (a device may revoke itself: "Stop syncing") |
| `GET /api/v1/sessions` · `DELETE /api/v1/sessions/:id` | any | list · revoke |
| `GET /api/v1/server` | any | health + `update`, `tls.notAfter`, `tls.names`, `lastBackupAt` |
| `GET /api/v1/docs` | any | `{ docs: [{ name, rev, schemaVersion, updatedAt, size, deleted? }] }` |
| `GET /api/v1/docs/:name` | any | `{ name, rev, schemaVersion, updatedAt, body }`; 404 `not-found` / `deleted` with `rev` |
| `PUT /api/v1/docs/:name` | any | `{ baseRev, body }` → `{ rev }`. 409 `conflict` `{ rev, body, deleted }`; 409 `schema` `{ storedSchemaVersion }`; 409 `wipe` `{ rev, body }` when an empty board (only mother windows, nothing in them) would replace a board with content and the request has no `X-KRNL0-Intent: empty` (S15). `X-KRNL0-History: latest` keeps only the new body, no history (data the app merges itself, S16) |
| `DELETE /api/v1/docs/:name?baseRev=N` | any | → `{ rev }` (a tombstone; earlier versions stay as history); 409 `conflict`; 409 `protected` for `boards` (S15). With `&purge=1` the document's history goes too and it is removed from every backup (S16) → `{ rev, purged: true }`; already deleted → 404, history and backups still purged |
| `GET /api/v1/docs/:name/history` | any | `{ name, revisions: [{ rev, updatedAt, size, deleted, summary: { nodes, items } \| null }] }`, newest first; the recent ones, then one per minute, 10 minutes, hour and day back to 30 days (S15, amended 2026-12-13) |
| `POST /api/v1/docs/:name/restore` | any | `{ rev }` → `{ rev }`: that version's body as a **new** revision (every device receives it); 404 `not-found` (S15) |
| `GET /api/v1/health-sync` | any | (S17; 404 `health-sync-off` while the switch is off) `{ on, engineProblem, signedIn, mode, needsSignIn, lastRunAt, ok, message, sessionUntil, nextRunAt, running }` |
| `PUT /api/v1/health-sync/signin` · `DELETE …/signin` | any | `{ mode: "shared"\|"own", clientId, clientSecret, refreshToken, scopes }` → the status (the sign-in is never returned) · take it back |
| `POST /api/v1/health-sync/run` · `POST …/hint` | any | sync now (at most once a minute) → the status · `{ running: boolean }`: a session started (every 5 minutes for up to 3 hours) or ended |
| `GET /api/v1/timelog` | any | `{ boards: [{ id, months }] }` |
| `POST /api/v1/timelog/:boardId` | any | `{ entries: [{ month: "YYYY-MM", entry }] }` → `{ written, skipped }` (an `entry.id` already stored is skipped) |
| `GET /api/v1/timelog/:boardId?from=YYYY-MM&to=YYYY-MM` | any | `{ months: { "YYYY-MM": [entry, …] } }` (at most 60 months) |
| `DELETE /api/v1/timelog/:boardId` | any | the board's log is moved aside |
| `GET /api/v1/assets` | any | `{ assets: [{ id, ext, size }] }` |
| `PUT /api/v1/assets/:id.:ext` | any | raw bytes → 201 `{ id, ext, size }` (25 MB images, 500 MB media, 100 MB other) |
| `GET /api/v1/assets/:id` | any | the file; `Range` supported |
| `DELETE /api/v1/assets/:id` | any | → `{ ok }` |
| `GET /api/v1/service-keys` | any | `{ keys: [{ id, name, views, boards, createdAt, lastUsedAt }], boards: [{ id, name }] }` (404 `views-off` when the Views API is off) |
| `POST /api/v1/service-keys` | any | `{ name, views: ["today"\|"week"\|"timer"], boards?: [id] }` → 201 `{ id, name, views, boards, createdAt, lastUsedAt, key }` (the key only here); 400 `bad-board`, 409 `too-many` |
| `DELETE /api/v1/service-keys/:id` | any | → `{ ok }`; the key's WebSocket closes (4001) |
| `GET /ca.crt` | none | the server's CA certificate (self-signed mode) |

`X-KRNL0-Connection: <connectionId>` on a write marks the change as yours, so you can ignore its echo.

`X-KRNL0-Intent: empty` on a document `PUT` says the device emptied the board on purpose (a reset, or every item removed by hand). Without it an empty board never replaces a board with content (S15): a damaged file on one device must not empty every device.

## Document names (what the app stores)

The server does not care, but the KRNL0 app uses: `boards` (the list of boards: `boards.json`), `board:<boardId>` (one board, `board.json`), `prefs` (app preferences). Since KRNL0 0.21 also `health:day:YYYY-MM-DD`, `health:daily`, `health:status`, `health:forgotten` (the owner's health data) and `coach:<boardId>:log:YYYY-MM` (the study coach's log); the app merges these by content, not with `boardMerge` (Decision S16). Board ids come from `boards.json`, never from file paths (the app moves files when switching boards).

## Merging (the client's job)

1. Keep the `rev` and body you last read as **base**.
2. `PUT` with `baseRev = base.rev`.
3. On 409 `conflict`: `merged = mergeBoards(base, mine, theirs = error.body)` (KRNL0 `shared/boardMerge.ts`), then `PUT` with `baseRev = error.rev`. Repeat.
4. On 409 `schema`: this app is older than the board — tell the owner to update the app; never retry.

Offline: queue the board as it is and do steps 2–3 on reconnect. Same-value edits on both sides: the server's value wins, the local one stays one undo step away (as the app does today).

## WebSocket `/api/v1/sync`

Auth as above (the browser sends its cookie and `Origin`; the desktop app sends `Authorization`). Messages are JSON text, at most 64 KB.

```
→ { "type": "hello", "protocol": 1, "client": "web" | "desktop", "version": "0.13.0", "features": ["data"] }
← { "type": "hello", "protocol": 1, "version": "0.1.0", "connectionId": "…", "timeZone": "Europe/Berlin" }
← { "type": "change", "kind": "doc", "name": "board:b1", "rev": 7, "deleted": false, "by": "…" | null }
← { "type": "change", "kind": "timelog", "boardId": "b1", "month": "2026-11", "by": … }
← { "type": "change", "kind": "asset", "id": "01H…", "deleted": false, "by": … }
→ { "type": "ping" }   ← { "type": "pong", "at": 1763… }
```

Send `hello` within 10 seconds. `features` is optional: `"data"` asks for notices about health and coach documents (`health:…`, `coach:…`, S16); without it they are never sent. The server says what it offers the same way: `features` in its hello and in `GET /api/v1/health` (`["data"]` since S16); an app syncs health only with a server that lists `data`. Another protocol number gets `{ type: "error", code: "protocol", message }` and close code 4000 — show the message, it says which side to update. Close 4001 means signed out or revoked: go back to login / pairing. On reconnect, `GET /api/v1/docs` and compare revisions to catch up on what you missed.

## Views API — for other services (Decision S14)

Read-only, ready-to-show views of the owner's board for another service: an e-ink screen's backend, Home Assistant, a script. Off unless the owner turns it on (`krnl0 config set viewsApi on`). Requirements: [views-api.md](../requirements/views-api.md); setup: [guides/views-api.md](../guides/views-api.md).

| Method and path | Auth | Answer |
|---|---|---|
| `GET /api/v1/views` | service key | `{ version: 1, views: [...], boards: [{ id, name }] }` |
| `GET /api/v1/views/<today\|week\|timer>?board=<id>` | service key | the view (below), with `ETag`; `If-None-Match` → 304. 401 `bad-key`, 403 `not-allowed`, 404 `not-found` (also for a board the key may not read), 429 `rate-limited` (`Retry-After`), 503 `views-unavailable` / `view-broken` |

A service key is `Authorization: Bearer k0v_…`. It is refused by every other route, and device tokens and sessions are refused here.

Every view has `version` (1), `view`, `board: { id, name }`, `timeZone`, `generatedAt` and `nextChangeAt`. Moments are ISO 8601 with the offset of the server's time zone; display text sits beside them (`startLabel: "14:00"`, `date.label: "Thu 3 Dec"`). Lists stop at 100 with their full count beside them (`plansCount`). The ETag covers everything but `generatedAt`, so it changes only when what a service would show changes.

- `today`: `date`, `plans` (`id, text, time, flag: overdue|due|null`), `plansDone`, `agenda` and `tomorrow` (`id, title, place, start, end, startLabel, endLabel, kind: event|plan`), `timer` (`status: idle|focus|paused|break|over, observe, label, startedAt, endsAt, endsLabel, leftMin, sessionMin, breakMin, sessionsToday, focusMinToday`), `habits` (`id, name, done, count, countLabel, streak, streakUnit, week[7], weekDue[7]`), `totals`.
- `week`: `date`, `days[7]` from Monday (`ymd, label, weekday, today, items: [{ title, time }], itemsCount`).
- `timer`: `date`, `timer`.

The exact shape is `src/views/schema.ts`; the server checks every view against it before sending.

**Live notices.** A service key may open `/api/v1/sync` with `{ "type": "hello", "protocol": 1, "client": "service" }`. It then receives only `{ "type": "change", "kind": "view", "view", "board", "etag" }`, for views it may read, when one really changed: after a board write and at the view's `nextChangeAt`. It never receives document, time-log or asset notices.

