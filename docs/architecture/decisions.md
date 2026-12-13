# Decisions (binding)

Numbered S1, S2… to keep them apart from the app's Decisions in the KRNL0 repo.

## Decision S1 — A separate repo; the server is a document store that never reads boards (2026-11-20)

**Context.** The owner wants the server in its own repo. The risk of a separate repo is drift: the board schema changes in the app every few weeks.

**Decision.** The server stores opaque JSON documents with a revision number and never interprets them. Clients already own the three-way merge (`shared/boardMerge.ts` in KRNL0): a write names its base revision; a stale write gets 409 with the current document; the client merges and retries. The only field the server reads is the top-level `schemaVersion`, to refuse a downgrade by an old client. The server imports no KRNL0 code.

**Consequences.** Board schema changes need no server release. The web build comes from the KRNL0 repo (`build:web`) and is installed into `webDir`; the server pins nothing in the app. Board migrations run in clients, as today.

*Amended by S14 (2026-12-03):* the server reads boards to build Views API views, but only through the app's own views module from the web bundle; it still writes no board logic of its own.

## Decision S2 — No terminal, no AI, no board CLI on the server (2026-11-20)

Owner decision. The website is the board, plans, timer, habits and calendar. The terminal and Claude stay in the desktop app, which syncs through the server. This removes the server's largest risk (a shell reachable from a browser), and its native build (node-pty).

## Decision S3 — Always TLS; four modes; trust by fingerprint for the app (2026-11-20)

Modes `self-signed` (default), `files`, `proxy` (see requirements F7). There is no built-in ACME client: it would add a large dependency tree (axios, node-forge) for a case that rarely works at home (port 80 open to the internet). An own domain is the compose `domain` profile instead: Caddy gets and renews the certificate and forwards to KRNL0 over HTTPS, trusting only KRNL0's CA from `public/ca.crt` (it never sees a private key).

- **self-signed**: on first start the server creates an ECDSA P-256 CA (10 years) and a leaf certificate (397 days, renewed 30 days before expiry or when the names change) for `localhost`, the host name, every local IP and `KRNL0_HOSTS`. The CA certificate can be downloaded (`/ca.crt`) and installed on devices for warning-free browsers. The desktop app pins the CA's SHA-256 fingerprint, so it never needs the install.
- **HSTS only with publicly trusted certificates** (`files` mode; in `proxy` mode the proxy decides). With a self-signed certificate HSTS would make the browser's "continue anyway" impossible.
- **proxy** binds `127.0.0.1` by default; in Docker the image binds `0.0.0.0` inside the container and the docs say not to publish the port. `trustProxy` must be set for the client IP (rate limits) to come from `X-Forwarded-For`.

## Decision S4 — Authentication (2026-11-20)

- **Argon2id from Node's own crypto** (Node ≥ 24.7): no native add-on, the same on every architecture. Parameters m=19 MiB, t=2, p=1 (OWASP), stored with each hash so they can be raised later.
- Browser: random 256-bit session id in a `__Host-` cookie (`HttpOnly; Secure; SameSite=Strict`), stored as SHA-256. CSRF: a per-session token in a header, plus an `Origin` check. Both, not one.
- App: device token `k0d_…` (256-bit), stored as SHA-256, sent as `Authorization: Bearer`.
- Setup code: single use, 60 minutes, kept in memory only, new each start until an owner exists, compared in constant time. The password is checked before the code is spent.
- Rate limits and account back-off in memory (they reset on restart, which a remote attacker cannot cause).
- Auth files are re-read when they change on disk, so the `krnl0` CLI can revoke a device while the server runs, without an admin socket.

## Decision S5 — One owner per server for now (2026-11-20)

v0.x has one account. Data lives under `/data/users/owner/` so several users later means more folders, not a migration.

## Decision S6 — Plain files, no database (2026-11-20)

Documents are `<name>.json` plus `<name>.meta.json` (rev, schemaVersion, updatedAt). Writes are atomic (temp + rename) and serialised per document. The data is small (a board is kilobytes to a few MB), backups are folder copies, and the owner can read their own data with any editor.

## Decision S7 — One release, two installs; updates never through the Docker socket (2026-11-20)

A tag `vX.Y.Z` builds a multi-arch image (Alpine, npm removed) (`ghcr.io/theminddeveloper/krnl0-server`) and Linux bundles (x64, arm64) with checksums, as one draft release. Docker users update with `docker compose pull && docker compose up -d` (or opt-in Watchtower); bundle users with `krnl0 update`. The server never gets access to the Docker socket. A new version backs up before its first start.

## Decision S8 — UI waits for design drafts (2026-11-20)

*Update (2026-11-20):* the owner picked the drafts. The setup, login and notice pages now follow *Setup* and *PhoneLogin* (`src/http/pages.ts`), still without scripts; their fonts and pictures ship in `public/k0/` and are served from `/_k0/`. The terminal look is the owner's mix of all three (2026-11-20): TermA's block letters, boxed question and key hints; TermB's path of answered (◆), current and coming (○) steps; TermC's finish with DONE, a QR code of the address, the facts and the checks (`src/cli/look.ts`, `src/cli/setup.ts`). Colours only on a real terminal; logs, pipes and `--yes` stay plain.

The browser setup/login pages, the coloured terminal setup and the phone view are new UI. Until the owner picks drafts, the server serves plain unstyled notice pages and the CLI prints plain text. The API and the CLI are complete without them.

## Decision S9 — Protocol 1 (2026-11-20)

HTTP JSON under `/api/v1`, a WebSocket at `/api/v1/sync` for change notices only (writes go over HTTP). The protocol number is in `/api/v1/health` and the WebSocket hello; a different major is refused with a message naming the side to update. See [protocol.md](protocol.md).

## Decision S10 — Few runtime dependencies (2026-11-20)

Runtime dependencies are `ws`, `zod` and `@peculiar/x509` (and their asn1 helpers). HTTP routing, cookies, rate limits, TOTP, Argon2id (Node's own crypto) and the CLI are written here. Every new runtime dependency needs a line in this file saying why.

## Decision S11 — Real-time sync on revisioned documents, not a CRDT (2026-11-20)

**Context.** The owner asked for near-real-time sync between the desktop app and the website, without conflicts or deadlocks, using the best open-source tools. The candidates were a CRDT (Yjs, Automerge) or the revisioned documents of protocol 1 with the app's existing three-way merge.

**Decision.** Keep protocol 1 and harden it. Clients merge with KRNL0's `boardMerge` (the same code that already merges the CLI and the AI terminal into the open board); the server orders writes with revisions; the WebSocket pushes change notices immediately. Full state machine and failure table: [sync.md](sync.md).

**Why not a CRDT.** KRNL0's state is plain JSON written whole by the app, the CLI and the AI. A CRDT would need a JSON↔CRDT bridge running next to `boardMerge` — two merge systems, and a bridge is where silent loss comes from (concurrent reorders of id lists, tombstone growth from whole-board re-diffs, old clients writing old shapes past migrations). CRDTs pay off for several people typing in the same text; KRNL0 is one owner on a few devices.

**Hardening that comes with it.** (1) A document write is one atomic step: the body is written under its revision's file name, then the meta pointer is replaced, so a crash never pairs a new body with an old revision. (2) JSON bodies are gzip-compressed both ways (built-in zlib). (3) The protocol carries the server time in `hello`/`pong` so clients can measure clock offset.

## Decision S12 — Updating the server from the app (2026-11-20)

**Context.** The owner wants updates to be one click from the KRNL0 app or website, Docker to be one command with an updater, and both to be safe. A container cannot replace itself, and the Linux service runs as a user that cannot change its own program (on purpose).

**Decision.** Two privileged helpers with one shared core (`src/update/`):
- **Linux:** a root `systemd` path unit watches `/var/lib/krnl0/update/request`; a oneshot service runs the updater from the installed version (root-owned files in `/opt/krnl0`). A daily timer runs the same service for "update at night" and to repair a crash halfway.
- **Docker:** an `updater` container (same image, command `updater`) with the Docker socket and its own `krnl0-update` volume; it never mounts `/data` and publishes no ports.

**Trust rules (NF11).** The server only asks (an empty request file) and reports. The helper decides what to install by itself: the newest *published* GitHub release of this repository, verified with Sigstore against this repository's `release.yml` at that exact tag, never lower than the running version. From the server's side it reads only whether to act (request present, auto on/off) — so a fully compromised server process can at worst cause the real newest release to be installed. The root helper only unlinks the request and writes status as `krnl0` (`runuser`); it never opens files as root inside the data folder. Repository, URLs and signer identity are constants in the updater; tests use an override only from the helper's own environment (`KRNL0_UPDATER_TEST_*`).

**What gets verified.** `SHA256SUMS` (signed, Sigstore bundle v0.3, `cosign sign-blob --new-bundle-format`) lists every file and `release.json` (version, protocol, minimum KRNL0 app, data format, image digest). Docker pulls the image **by that digest**, so what runs is exactly what was signed. 0.1.0 used cosign's older bundle format; updaters start from 0.2.0.

**Rollback.** Backup before, health with the new version within 90 s, else switch back; if the data format moved on, restore that backup first. The helper keeps its phase in its own state (Linux: `/var/lib/krnl0-updater/state.json`, root-only; Docker: the `-old` container name), so an interrupted update is finished or undone on the next run.

**Not chosen.** Watchtower (third-party, socket access, no signature check, no rollback); giving the server process the socket or root (it faces the network); a single `docker run` with the socket (same problem).

**Runtime dependency (S10).** `sigstore` (sigstore-js, Apache-2.0, maintained by the Sigstore project) to verify the bundle and the transparency log in Node; it fetches the Sigstore trust root through TUF and caches it in the helper's own cache folder.

## Decision S13 — The server release follows each KRNL0 release (2026-11-20)

The web app version is the file `web-version` (was the repository variable `KRNL0_WEB_VERSION`), so a pull request can change it with the workflow's own token. `follow-krnl0.yml` (every 6 hours and on demand) opens a release PR when KRNL0 has a newer published release; it runs typecheck and tests itself, because PRs opened by `GITHUB_TOKEN` start no other workflows. Merging a version bump to `main` runs `tag.yml`, which tags it and dispatches `release.yml` on the tag (a dispatch is the one event `GITHUB_TOKEN` may start), so the Sigstore identity is `release.yml@refs/tags/vX.Y.Z`. The build pushes only `:X.Y.Z`; `:latest` moves when the owner presses Publish (`published.yml`). Everything runs on GitHub's free plan for public repositories; scheduled workflows stop after 60 days without activity in the repository, so the KRNL0 release script also starts the follow workflow directly.


## Decision S14 — A read-only Views API; the server reads boards through the app's views module (2026-12-03)

**Context.** The owner wants KRNL0 on TRMNL e-ink screens, and a friend runs his own screen backend that shows weather, stocks and more. First plan: the KRNL0 server talks to the screens itself and draws their pictures. Owner decision (2026-12-03), after weighing it with that friend: **separation of concerns.** KRNL0 is a planner, not a screen dashboard. It gets no screen code and no device backend; it offers a good read-only API, and the screen's own backend (Terminus, TRMNL's service, the friend's) fetches from it and draws. People without a screen download nothing for screens. The first plan's work (device protocol, rasteriser) was never committed; it stays as uncommitted files in the `krnl0-server-screens` worktree and is not part of this repository.

**Decision.**
- **Views, not documents.** A service reads ready-to-show *views* (`today`, `week`, `timer`), never board files, so nobody outside KRNL0 parses the board schema. Requirements: [views-api.md](../requirements/views-api.md).
- **The server reads boards — through the app's code.** This amends S1. The views are built by the KRNL0 app's own pure module (`src/shared/views/` in KRNL0, shipped in the web bundle as `engine/views.mjs`, exporting `VIEWS_API = 1`), loaded by the server from `webDir` and reloaded when the bundle changes. The server still writes no board logic of its own: a board schema change and the matching views code arrive together in the web bundle, so S1's goal (no drift, no server release for schema changes) holds. The web bundle ships in every image and bundle, whether the website is on or not.
- **The server owns the promise.** Its own zod schema for views version 1 checks every view before it is sent; a drifted module gives 503 `view-broken` instead of a new shape. Views only gain fields; a breaking change is version 2 next to version 1.
- **Service keys** (`k0v_…`, hashed, one purpose): accepted by the Views API and its WebSocket notices only, refused everywhere else; device tokens and sessions are refused by the Views API. Scoped to named views and boards. A third switch `viewsApi`, off by default.
- **No new outgoing connection.** Live updates are WebSocket notices and `nextChangeAt`, not webhooks. Webhooks to owner-typed addresses (often on the home network) would need their own decision and switch (threat model: "new outgoing connections need a decision entry and a switch").

**Not chosen.** (1) The server as the screens' backend (the parked branch): screen code in KRNL0 for everyone, and no way to sit beside weather and stocks in another backend. (2) A separate KRNL0 screens add-on: a second program, key, address and release train, and still a copy of what Terminus already does. (3) Exposing raw board documents to services: every service would parse the board schema and break when it changes. (4) The views logic written again on the server: the drift S1 was written to prevent.

**Runtime dependencies (S10).** None new.

## Decision S15 — Durable writes, history, and no silent wipe (2026-12-08)

**Context.** On 2026-12-06 the owner's desktop lost power right after a save; its `board.json` became zeros. On the next start the app showed the first layout and uploaded it as an edit. The server took it (any upload is trusted), kept no earlier version (`removeBodiesExcept` deleted every body but the current one), and the phone showed an empty board. Only the daily backup held the board. KRNL0 Decision 71 fixes the app side; this is the server side.

**Decision.**
- **Durable writes.** `writeFileAtomic` flushes the temp file (`fsync`) before the rename and the folder after it; time log appends are flushed, and a month file whose last byte is not a newline (a torn line, zeros) gets one before the next lines. Readers skip zero bytes.
- **History.** Each document keeps its last 50 bodies (`<doc>.r<rev>.json`, rev ≤ meta.rev), also after a delete. `sweep()` removes only bodies newer than the meta (crash leftovers) and keeps everything when a meta is damaged. `GET /api/v1/docs/:name/history`, `POST /api/v1/docs/:name/restore { rev }` (writes the old body as a **new** revision — never backwards, which devices would ignore), `krnl0 docs [history|restore]` (restore with the server stopped; from the app, `krnl sync restore`).
- **No silent wipe.** A `PUT` of a board document whose body is empty (only mother windows, nothing in them, no edges; `src/store/blank.ts`, a copy of the app's rule) over a stored board with content is refused with 409 `wipe` and the stored board, unless the request says `X-KRNL0-Intent: empty`. New apps send it for a reset and take the server's board on `wipe`; older apps see a conflict, merge, are refused again and pause, so they never spread it. Deleting `boards` (the board list) is refused (409 `protected`).

**Amends S1.** The server reads one structural property of a board (empty or not) besides `schemaVersion`; it still writes no board logic.

**Not chosen.** (1) Refusing any upload that removes "a lot": a real clean-up would be refused; only the empty board is unambiguous. (2) Restoring a whole backup for a single board: it moves every document backwards and devices ignore lower revisions. (3) Unlimited history: 50 versions is days of normal use at a few MB per board; daily backups cover longer.

**Consequences.** Backups grow by the history (about 50 × board size per board). Runtime dependencies (S10): none new.

**Amendment (2026-12-13) — history spread over time (data-safety F7).** On the owner's 0.4.0 server the desktop pushed a version about every second while windows moved (17 versions in 26 seconds at 07:19), so "the last 50" covered under a minute and "this morning" or "yesterday" was gone. History is now thinned by age instead of count, each time a version is written (`keptRevisions` in `src/store/docs.ts`, a pure function; no timers): the newest version always, the newest 10 whatever their age (a board left alone for weeks), the newest 50 of the last 10 minutes, then the newest version of each minute for 10 minutes, each 10 minutes for 24 hours, each hour for 7 days and each UTC day for 30 days. Slots are clock-aligned and nest, so a slot's survivor is also the next tier's survivor and nothing drops out at a boundary. A version that a refused wipe, a reset or a restore would cover is held ("pinned") for 30 days, at most 10 at once. Hard limits per document: 400 versions and 256 MB (the worst case, nonstop editing for a month, is about 370 versions); over them the version whose loss leaves the smallest gap goes first, pinned ones last, the newest never. When each body was written, its size and its pin live in `<doc>%history.json` beside the bodies ('%' is never in a document's own file name), written from the server clock; a body missing from it falls back to its file time (bodies from before this change), so a backup restore, which resets file times, does not make old versions look new. `X-KRNL0-History: latest` (S16) keeps only the newest as before; a purge removes the index with the bodies, here and in backups. This replaces "Not chosen (3)"'s 50 versions: a month of spread history is at most 400 × the board's size, usually about 100 ×.

## Decision S16 — Health data is plain documents; the owner's forget reaches the backups (2026-12-12)

**Context.** KRNL0 (Decision 77 there) now syncs the owner's health data (heart rate per minute, nights, the watch's status) and the study coach's log through this server, so every computer and the website share them. The owner runs the server at home for privacy; the data must stay as private here as on the computer, and a "forget" must not leave copies behind.

**Decision.**
1. **No new store.** The app writes health as ordinary documents (`health:day:YYYY-MM-DD`, `health:daily`, `health:status`, `health:forgotten`, `coach:<boardId>:log:YYYY-MM`). The server reads none of them (S1 holds); revisions, change notices, auth, backups and the refusal of service keys (S14) apply as to boards. The app merges them (minute by minute, event by id).
2. **Purge.** `DELETE /api/v1/docs/:name?baseRev=N&purge=1` deletes the document and also removes its earlier versions (S15's history) and its bodies in every backup, leaving a tombstone meta there (a restored backup then knows it was deleted). Purge is the one exception to S15's "deleted bodies stay as history": it is the owner's request to forget. With `purge=1` on a document that is already deleted, the history and backups are purged and the answer is still 404. `krnl0 purge <document>` and `krnl0 purge <prefix>*` do the same from the server (rule 8).
3. **No history for merged data.** S15 keeps 50 bodies of every document; a day of minutes written every minute of a session would keep 50 copies of 40 KB, hundreds of MB a year. An upload with `X-KRNL0-History: latest` keeps only its own body. The app sends it on health and coach documents, which it merges by content and never restores. Boards keep their history.
4. **Older apps are kept out.** An app before this feature syncs only boards, but its live channel acts on any change notice, and it reads a document it cannot store as deleted here, then deletes it on the server. So: data documents (`health:` and `coach:` names, `isDataDoc`) are announced only to connections whose hello says `features: ["data"]`, and a delete of one without `purge=1` is refused with 409 `protected` (an older app maps that to "refused" and stops). The other way round, the server lists `features: ["data"]` in `/api/v1/health` and its hello: a newer app syncs health only with a server that does, so an older server never holds health data it would hand to older apps. The server still reads nothing inside them.
5. **Part 2, later.** The server syncing Google Health by itself (a new outgoing connection) needs its own decision and a switch, off by default, before any code.

**Consequences.** An old server ignores `purge=1` (the document is still deleted; its backups expire after `backupsKept` days); the app says so in its sync status. `GET /api/v1/docs` lists about 370 more documents a year; each is a short meta line.

**Runtime dependencies (S10).** None new.

## Decision S17 — The server syncs Google Health for the owner, behind a switch (2026-12-12)

**Context.** With S16 the server keeps the owner's health data, but only a computer that is on fetches it from Google. The owner wants the data fresh with every computer off (phone and website included), from their own server (KRNL0 Decision 77, phase C). That is a new outgoing connection, and the server would hold a Google sign-in.

**Decision.**
1. **A switch, off by default.** `healthSync` (`krnl0 config set healthSync on`, `KRNL0_HEALTH_SYNC`). Off: every health-sync route answers 404 and nothing reaches Google. The server says `features: ["data", "healthSync"]` only when it is on.
2. **The app's code does the syncing.** As S14 does for views: the KRNL0 web bundle ships `engine/health.mjs` (the app's own pure sync core, `HEALTH_ENGINE = 1`); the server loads it from `webDir` and gives it a fetch that reaches only `oauth2.googleapis.com` and `health.googleapis.com`, a clock, the owner's time zone and a store over its own documents. No Google parsing is written here (S1, S14's "not chosen 4"). A missing or other-version module turns the syncer off and says so.
3. **The sign-in is handed over by the owner, write only.** The desktop app sends it on the owner's click (`PUT /api/v1/health-sync/signin`: mode, client id and secret, refresh token, scopes). It is sealed (AES-256-GCM) in `<data>/state/health-signin.json` with a key in `<data>/state/health.key` (0600); `state/` is in no backup and no `krnl0 export`. It is never returned, never logged. The key sits next to it: the seal protects copies of the file, not a disk someone else reads. `DELETE` (the app's disconnect, `krnl0 health signout`) removes it; Google's `invalid_grant` removes it too and the status says "needs sign-in".
4. **When.** Every 15 minutes; every 5 while a computer says a session runs (`POST …/hint`, which lapses by itself after 3 hours); on `POST …/run`. Writes go through the document store with the app's merge on a conflict, so a computer syncing at the same time is harmless.
5. **Forget.** The syncer reads nothing from before the owner's last forget (`health:forgotten`).

**Routes** (device or session; Origin/CSRF for the browser; zod and size limits; service keys refused): `GET /api/v1/health-sync` (on, signed in, account, last run, its result, next run, session until), `PUT|DELETE /api/v1/health-sync/signin`, `POST /api/v1/health-sync/run`, `POST /api/v1/health-sync/hint`. CLI: `krnl0 health status|run|signout`.

**Amends.** AGENTS rule 7 (a third-party connection, behind this switch) and the threat model ("new outgoing connections need a decision entry and a switch": this is it).

**Runtime dependencies (S10).** None new (Node's crypto and fetch).
