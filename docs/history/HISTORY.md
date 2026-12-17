# History

Every merge to `main` gets an entry here (AGENTS.md rule 2).

## 2026-12-17 — 0.4.5 published

**Type:** Release
**PRs/Commits:** PR #55, tag v0.4.5
**Files changed:** docs/history/HISTORY.md

**Summary:** Server 0.4.5 is published with the website of KRNL0 0.22.1. The draft was verified with `krnl0 updater verify`; `:latest` is the signed image.

## 2026-12-17 — Release 0.4.5: the website is KRNL0 0.22.1

**Type:** Release
**PRs/Commits:** follow-krnl0 release PR
**Files changed:** web-version, package.json, package-lock.json, CHANGELOG.md, docs/releases/v0.4.5.md, docs/history/HISTORY.md

**Summary:** KRNL0 0.22.1 was published; this release pins its web app (checked against KRNL0's SHA-256 when the release is built). Merging tags v0.4.5 and builds the draft; the owner's Publish ships it to updaters.

## 2026-12-17 — 0.4.4 published

**Type:** Release
**PRs/Commits:** PR #53, tag v0.4.4
**Files changed:** docs/history/HISTORY.md

**Summary:** Server 0.4.4 is published with the website of KRNL0 0.22.0. The draft was verified with `krnl0 updater verify`; `:latest` is the signed image.

## 2026-12-17 — Release 0.4.4: the website is KRNL0 0.22.0

**Type:** Release
**PRs/Commits:** follow-krnl0 release PR
**Files changed:** web-version, package.json, package-lock.json, CHANGELOG.md, docs/releases/v0.4.4.md, docs/history/HISTORY.md

**Summary:** KRNL0 0.22.0 was published; this release pins its web app (checked against KRNL0's SHA-256 when the release is built). Merging tags v0.4.4 and builds the draft; the owner's Publish ships it to updaters.

## 2026-12-14 — Release 0.4.3: the website is KRNL0 0.21.3

**Type:** Release
**PRs/Commits:** follow-krnl0 release PR
**Files changed:** web-version, package.json, package-lock.json, CHANGELOG.md, docs/releases/v0.4.3.md, docs/history/HISTORY.md

**Summary:** KRNL0 0.21.3 was published; this release pins its web app (checked against KRNL0's SHA-256 when the release is built). Merging tags v0.4.3 and builds the draft; the owner's Publish ships it to updaters.

## 2026-12-14 — 0.4.2 published

**Type:** Chore
**PRs/Commits:** #50, tag `v0.4.2`
**Files changed:** docs/history/HISTORY.md

**Summary:** Verified (signed by release.yml@refs/tags/v0.4.2; 9 files match; image sha256:511d8246…) and published; the published workflow passed, so updaters and `:latest` follow. The server's website is KRNL0 0.21.2.

## 2026-12-13 — Release 0.4.2: the website is KRNL0 0.21.2

**Type:** Release
**PRs/Commits:** follow-krnl0 release PR
**Files changed:** web-version, package.json, package-lock.json, CHANGELOG.md, docs/releases/v0.4.2.md, docs/history/HISTORY.md

**Summary:** KRNL0 0.21.2 was published; this release pins its web app (checked against KRNL0's SHA-256 when the release is built). Merging tags v0.4.2 and builds the draft; the owner's Publish ships it to updaters.

## 2026-12-13 — Release 0.4.1: the website is KRNL0 0.21.1

**Type:** Release
**PRs/Commits:** follow-krnl0 release PR
**Files changed:** web-version, package.json, package-lock.json, CHANGELOG.md, docs/releases/v0.4.1.md, docs/history/HISTORY.md

**Summary:** KRNL0 0.21.1 was published; this release pins its web app (checked against KRNL0's SHA-256 when the release is built). Merging tags v0.4.1 and builds the draft; the owner's Publish ships it to updaters.

## 2026-12-13 — History spread over time (S15 amendment, data-safety F7)

**Type:** Bug Fix
**PRs/Commits:** branch `fix/history-spread`; not merged yet
**Files changed:** `src/store/{docs,backup}.ts`, `src/cli/help.ts`, `docs/architecture/{decisions,protocol}.md`, `docs/requirements/data-safety.md` (F7, NF2), `tests/historyRetention.test.ts` (new), `tests/{dataSafety,health-docs}.test.ts`

**Summary:** On the owner's 0.4.0 server the desktop pushed a board version about every second while windows moved, so the last 50 versions covered under a minute and nothing from this morning or yesterday was left to restore. History is now thinned by age each time a version is written: every recent version (newest 50 of the last 10 minutes), then one per minute, 10 minutes, hour and day back to 30 days; the newest 10 always; versions covered by a refused wipe, a reset or a restore are held for 30 days. Hard limits of 400 versions and 256 MB per document (densest versions go first, the newest never). Times, sizes and board summaries live in a small `<doc>%history.json` index beside the bodies, so backup restores do not confuse the times and the history list does not read every body; purge removes it here and in backups. `X-KRNL0-History: latest` is unchanged and writes no index. Typecheck clean; 134 tests green (11 new: a month of 1-second bursts on a fake clock, limits, pins, restore after delete).

## 2026-12-13 — 0.4.0 published

**Type:** Release
**PRs/Commits:** #41, #44, #45; tag `v0.4.0`
**Files changed:** docs/history/HISTORY.md

**Summary:** Published after `updater verify` (signed by release.yml@refs/tags/v0.4.0, 9 files match, image digest sha256:c08bb9d8…). `:latest` points to that digest. The website is KRNL0 0.21.0.

## 2026-12-13 — Release 0.4.0: the website is KRNL0 0.21.0, Health sync, data safety

**Type:** Release
**PRs/Commits:** follow-krnl0 release PR
**Files changed:** web-version, package.json, package-lock.json, CHANGELOG.md, docs/releases/v0.4.0.md, docs/history/HISTORY.md

**Summary:** KRNL0 0.21.0 was published; this release pins its web app (checked against KRNL0's SHA-256 when the release is built). A minor release, since it also ships data safety (S15, #41) and Health sync (S16, S17, #44). Merging tags v0.4.0 and builds the draft; the owner's Publish ships it to updaters.

## 2026-12-12 — The server syncs Google Health for the owner (S17)

**Type:** Feature
**PRs/Commits:** branch `feat/health-sync`; not merged yet
**Files changed:** `src/health/{signin,syncer}.ts` (new), `src/config.ts`, `src/server.ts`, `src/http/app.ts`, `src/sync/hub.ts`, `src/cli/{main,help}.ts`, docs (S17, protocol, threat model, F50, AGENTS rule 7), tests (`health-sync.test.ts`, fixture `health-web/engine/health.mjs`)

**Summary:** Behind the new switch `healthSync` (off by default) the server reads Google Health into the owner's health documents with the KRNL0 app's own engine (`engine/health.mjs` from the web bundle), every 15 minutes and every 5 during a computer's session hint, so the data stays fresh with every computer off. The owner's app hands the Google sign-in over on purpose; it is sealed at rest, never returned or logged, in no backup or export, and dropped when Google ends it. The fetch reaches only Google's two hosts. `features` says `healthSync` while on; `krnl0 health status|run|signout`.

## 2026-12-12 — Health data as plain documents; forget reaches the history and backups (S16)

**Type:** Feature
**PRs/Commits:** branch `feat/health-sync` (on top of `fix/doc-history-wipe-guard`); not merged yet
**Files changed:** `src/store/{docs,backup}.ts`, `src/http/app.ts`, `src/cli/{main,help}.ts`, `docs/architecture/{decisions,protocol}.md`, `docs/requirements/server.md` (F49), `tests/health-docs.test.ts`

**Summary:** KRNL0 now syncs the owner's health data and the study coach's log through the server as ordinary documents (KRNL0 Decision 77); the server still reads none of them. `DELETE /api/v1/docs/:name?purge=1` (the app's forget) also removes the document's history (S15) and its bodies in every backup, leaving tombstones; `krnl0 purge <doc>|<prefix>*` does it on the server. `X-KRNL0-History: latest` keeps no history for documents the app merges itself (a day of minutes written every minute would otherwise keep 50 copies). Service keys stay refused on documents. Older apps are kept out: health and coach documents are announced only to connections whose hello asks for `features: ["data"]`, and a delete of one without `purge=1` is refused (`protected`), so an app before this feature can neither see nor delete them.

## 2026-12-09 — Release 0.3.1: the website is KRNL0 0.20.0

**Type:** Release
**PRs/Commits:** follow-krnl0 release PR
**Files changed:** web-version, package.json, package-lock.json, CHANGELOG.md, docs/releases/v0.3.1.md, docs/history/HISTORY.md

**Summary:** KRNL0 0.20.0 was published; this release pins its web app (checked against KRNL0's SHA-256 when the release is built). Merging tags v0.3.1 and builds the draft; the owner's Publish ships it to updaters.

## 2026-12-08 — Data safety: durable writes, history, no silent wipe

**Type:** Bug Fix (architecture)
**PRs/Commits:** branch `fix/doc-history-wipe-guard`; KRNL0 issue theMindDeveloper/KRNL0#328, PR theMindDeveloper/KRNL0#329
**Files changed:** src/fsutil.ts, src/store/{docs,timelog,blank}.ts, src/http/app.ts, src/cli/{main,help}.ts, tests/{dataSafety,store}.test.ts, docs/architecture/{decisions (S15), protocol}.md, docs/requirements/data-safety.md

**Summary:** A desktop whose board was zeroed by a power cut uploaded an empty board; the server took it, kept no older version, and the phone showed an empty board. Now writes are flushed before the rename and time log appends are flushed (zeros are skipped, the next line starts fresh); every document keeps its last 50 versions, also after a delete (`GET /docs/:name/history`, `POST /docs/:name/restore` as a new revision, `krnl0 docs`); an empty board over a board with content is refused (409 `wipe`) unless the upload says `X-KRNL0-Intent: empty`; the board list is never deleted (409 `protected`). Typecheck clean; 111 tests green (12 new).

## 2026-12-04 — 0.3.0 published

**Type:** Release (published)
**PRs/Commits:** #35 (Views API), #36 (release 0.3.0)
**Files changed:** docs/history/HISTORY.md

**Summary:** Server 0.3.0 published with KRNL0 0.19.0: the Views API ships (off by default) with the website that carries `engine/views.mjs`. `updater verify`: signed by release.yml@refs/tags/v0.3.0, 9 files match; the Linux bundle has `dist/views/` and `web/engine/views.mjs`; the Published run moved `:latest`. Templates for TRMNL screens live in theMindDeveloper/krnl0-trmnl.

## 2026-12-04 — Release 0.3.0: Views API, the website is KRNL0 0.19.0

**Type:** Release
**PRs/Commits:** follow-krnl0 release PR
**Files changed:** web-version, package.json, package-lock.json, CHANGELOG.md, docs/releases/v0.3.0.md, docs/history/HISTORY.md

**Summary:** KRNL0 0.19.0 was published; this release pins its web app (checked against KRNL0's SHA-256 when the release is built). The Views API (merged in #35) ships here: it needs this website's `engine/views.mjs`, so it is a minor release. Merging tags v0.3.0 and builds the draft; the owner's Publish ships it to updaters.

## 2026-12-03 — Views API: read-only views for other services

**Type:** Feature
**PRs/Commits:** branch `feat/read-api` (not merged yet)
**Files changed:** src/views/ (keys, service, schema, watch), src/http/app.ts, src/sync/hub.ts, src/server.ts, src/config.ts, src/paths.ts, src/cli/ (main, help, doctor), tests/views.test.ts, tests/fixtures/views-web/, docs/architecture/ (decisions S14 and the S1 amendment, protocol, threat model), docs/requirements/ (views-api.md, server.md), docs/guides/views-api.md, AGENTS.md

**Summary:** Owner decision after weighing it with a friend who runs his own screen backend: KRNL0 gets no screen code; it offers a read-only Views API and the screen's own backend (Terminus, TRMNL's service, a friend's) draws. Off by default (`viewsApi`). Service keys `k0v_…` (hashed, scoped to views and boards, refused everywhere else) read `today`, `week` and `timer`, built by the KRNL0 app's own views module from the web bundle (`engine/views.mjs`) and checked against the server's version-1 schema before sending (503 `view-broken` otherwise). ETags (304 when nothing changed), `nextChangeAt`, and view-only WebSocket notices after board writes and at time-driven changes. `krnl0 keys` and `krnl0 views`. 15 tests; typecheck and all 99 tests green.

## 2026-12-03 — Release 0.2.11: the website is KRNL0 0.18.0

**Type:** Release
**PRs/Commits:** follow-krnl0 release PR
**Files changed:** web-version, package.json, package-lock.json, CHANGELOG.md, docs/releases/v0.2.11.md, docs/history/HISTORY.md

**Summary:** KRNL0 0.18.0 was published; this release pins its web app (checked against KRNL0's SHA-256 when the release is built). Merging tags v0.2.11 and builds the draft; the owner's Publish ships it to updaters.

## 2026-11-25 — 0.2.10 published

**Type:** Release (published)
**PRs/Commits:** #32, tag `v0.2.10`
**Files changed:** docs/history/HISTORY.md

**Summary:** Ships KRNL0 0.17.2's website (one touch rule: hold, then drag; cards above the keyboard; the first layout is Reset's). The release build passed; `updater verify` on the downloaded draft: signed by release.yml@refs/tags/v0.2.10, 9 files match, `release.json` says server 0.2.10, web 0.17.2. The owner said yes; the release was published.

## 2026-11-25 — Release 0.2.10: the website is KRNL0 0.17.2

**Type:** Release
**PRs/Commits:** follow-krnl0 release PR
**Files changed:** web-version, package.json, package-lock.json, CHANGELOG.md, docs/releases/v0.2.10.md, docs/history/HISTORY.md

**Summary:** KRNL0 0.17.2 was published; this release pins its web app (checked against KRNL0's SHA-256 when the release is built). Merging tags v0.2.10 and builds the draft; the owner's Publish ships it to updaters.

## 2026-11-25 — 0.2.9 published

**Type:** Release (published)
**PRs/Commits:** #30, tag `v0.2.9`
**Files changed:** docs/history/HISTORY.md

**Summary:** Ships KRNL0 0.17.1's website (the phone on its side as a dock, windows you choose, More as a popup). The release build passed; `updater verify` on the downloaded draft: signed by release.yml@refs/tags/v0.2.9, 9 files match, `release.json` says server 0.2.9, web 0.17.1. The owner said yes; the release was published. (The first merge of #30 hit a GitHub 504; the second went through.)

## 2026-11-25 — Release 0.2.9: the website is KRNL0 0.17.1

**Type:** Release
**PRs/Commits:** follow-krnl0 release PR
**Files changed:** web-version, package.json, package-lock.json, CHANGELOG.md, docs/releases/v0.2.9.md, docs/history/HISTORY.md

**Summary:** KRNL0 0.17.1 was published; this release pins its web app (checked against KRNL0's SHA-256 when the release is built). Merging tags v0.2.9 and builds the draft; the owner's Publish ships it to updaters.

## 2026-11-25 — 0.2.8 published

**Type:** Release (published)
**PRs/Commits:** #28, tag `v0.2.8`
**Files changed:** docs/history/HISTORY.md

**Summary:** Ships KRNL0 0.17.0's website. The release build passed; `updater verify` on the downloaded draft: signed by release.yml@refs/tags/v0.2.8, 9 files match, `release.json` says server 0.2.8, web 0.17.0. The owner said yes; the release was published and `:latest` was checked against the signed digest (sha256:98555547…). (The CI run on the follow PR's own branch started no jobs; CI on `main` after the merge passed.)

## 2026-11-25 — Release 0.2.8: the website is KRNL0 0.17.0

**Type:** Release
**PRs/Commits:** follow-krnl0 release PR
**Files changed:** web-version, package.json, package-lock.json, CHANGELOG.md, docs/releases/v0.2.8.md, docs/history/HISTORY.md

**Summary:** KRNL0 0.17.0 was published; this release pins its web app (checked against KRNL0's SHA-256 when the release is built). Merging tags v0.2.8 and builds the draft; the owner's Publish ships it to updaters.

## 2026-11-23 — Release 0.2.7: the website is KRNL0 0.16.2

**Type:** Release
**PRs/Commits:** follow-krnl0 release PR
**Files changed:** web-version, package.json, package-lock.json, CHANGELOG.md, docs/releases/v0.2.7.md, docs/history/HISTORY.md

**Summary:** KRNL0 0.16.2 was published; this release pins its web app (checked against KRNL0's SHA-256 when the release is built). Merging tags v0.2.7 and builds the draft; the owner's Publish ships it to updaters.

## 2026-11-23 — 0.2.6 published

**Type:** Release (published)
**PRs/Commits:** #25, tag `v0.2.6`
**Files changed:** docs/history/HISTORY.md

**Summary:** Ships KRNL0 0.16.1's website. The owner asked for the whole train to run. The release build passed; `release.json` says server 0.2.6, web 0.16.1 and the signed image digest; the release was published and `:latest` was checked against that digest. (The CI run on the follow PR's own branch started no jobs; CI on `main` after the merge passed. A failing CI on a dependency bot's PR is unrelated.)

## 2026-11-23 — Release 0.2.6: the website is KRNL0 0.16.1

**Type:** Release
**PRs/Commits:** follow-krnl0 release PR
**Files changed:** web-version, package.json, package-lock.json, CHANGELOG.md, docs/releases/v0.2.6.md, docs/history/HISTORY.md

**Summary:** KRNL0 0.16.1 was published; this release pins its web app (checked against KRNL0's SHA-256 when the release is built). Merging tags v0.2.6 and builds the draft; the owner's Publish ships it to updaters.

## 2026-11-23 — 0.2.5 published

**Type:** Release (published)
**PRs/Commits:** #23 (from the follow workflow after KRNL0 0.16.0)
**Files changed:** docs/history/HISTORY.md

**Summary:** The website is KRNL0 0.16.0: Today on one phone screen (date, the day on the clock, one timer), Todos and More tabs, What's new that fits a phone, and the other calendars shown beside your plans (they are synced by the desktop app; the server running calendars itself is planned for later). Release and CI runs green, signature checked in CI; `release.json` pins web 0.16.0 and the image digest `sha256:1f1ca71f…`; published at 05:39 UTC and `:latest` checked against that digest.

## 2026-11-23 — Release 0.2.5: the website is KRNL0 0.16.0

**Type:** Release
**PRs/Commits:** follow-krnl0 release PR
**Files changed:** web-version, package.json, package-lock.json, CHANGELOG.md, docs/releases/v0.2.5.md, docs/history/HISTORY.md

**Summary:** KRNL0 0.16.0 was published; this release pins its web app (checked against KRNL0's SHA-256 when the release is built). Merging tags v0.2.5 and builds the draft; the owner's Publish ships it to updaters.

## 2026-11-22 — 0.2.4 published

**Type:** Release (published)
**PRs/Commits:** #21 (from the follow workflow after KRNL0 0.15.0)
**Files changed:** docs/history/HISTORY.md

**Summary:** The website is KRNL0 0.15.0: a Calendar you can read, events that happen once, one way to move everything onto the Calendar, the phone's Today and full-screen views, and the layout menu. Draft verified (`krnl0 updater verify`: signature from release.yml@v0.2.4, 9 files match; the Linux bundle is 0.2.4 and carries the 0.15.0 website) and published at 09:52 UTC; `:latest` was checked against `release.json`. The image was not started this time (Docker was not running on the release computer); its digest on GHCR equals `release.json`. The follow PR's own CI run shows "failure" with no jobs (it stops when the PR merges, as with 0.2.3); the follow workflow's typecheck and tests passed, and CI on `main` passed after the merge.

## 2026-11-22 — Release 0.2.4: the website is KRNL0 0.15.0

**Type:** Release
**PRs/Commits:** follow-krnl0 release PR
**Files changed:** web-version, package.json, package-lock.json, CHANGELOG.md, docs/releases/v0.2.4.md, docs/history/HISTORY.md

**Summary:** KRNL0 0.15.0 was published; this release pins its web app (checked against KRNL0's SHA-256 when the release is built). Merging tags v0.2.4 and builds the draft; the owner's Publish ships it to updaters.

## 2026-11-21 — 0.2.3 published

**Type:** Release (published)
**PRs/Commits:** #19 (from the follow workflow after KRNL0 0.14.2)
**Files changed:** docs/history/HISTORY.md

**Summary:** The website is KRNL0 0.14.2: the board menu shows in Easy mode too and follows sync, so a board started on the website is always reachable. Draft verified (signature from release.yml@v0.2.3, 9 files, image runs 0.2.3 with the 0.14.2 website) and published; `:latest` was checked against `release.json`.

## 2026-11-21 — Release 0.2.3: the website is KRNL0 0.14.2

**Type:** Release
**PRs/Commits:** follow-krnl0 release PR
**Files changed:** web-version, package.json, package-lock.json, CHANGELOG.md, docs/releases/v0.2.3.md, docs/history/HISTORY.md

**Summary:** KRNL0 0.14.2 was published; this release pins its web app (checked against KRNL0's SHA-256 when the release is built). Merging tags v0.2.3 and builds the draft; the owner's Publish ships it to updaters.

## 2026-11-21 — 0.2.2 published

**Type:** Release (published)
**PRs/Commits:** #17 (from the follow workflow after KRNL0 0.14.1)
**Files changed:** docs/history/HISTORY.md

**Summary:** The website is KRNL0 0.14.1, which keeps the later edit when two devices changed the same value (KRNL0 Decision 53; its edit stamps travel inside the documents as `syncStamps`, which this server stores as part of the body). The draft verified (`krnl0 updater verify`: signature from release.yml@v0.2.2, 9 files, image runs 0.2.2 with the 0.14.1 website) and was published at 01:41 UTC; `:latest` was checked against `release.json`.

## 2026-11-21 — Release 0.2.2: the website is KRNL0 0.14.1

**Type:** Release
**PRs/Commits:** follow-krnl0 release PR
**Files changed:** web-version, package.json, package-lock.json, CHANGELOG.md, docs/releases/v0.2.2.md, docs/history/HISTORY.md

**Summary:** KRNL0 0.14.1 was published; this release pins its web app (checked against KRNL0's SHA-256 when the release is built). Merging tags v0.2.2 and builds the draft; the owner's Publish ships it to updaters.

## 2026-11-21 — 0.2.0 and 0.2.1 published

**Type:** Release (published)
**PRs/Commits:** #12, #13 (0.2.0), #15 (0.2.1, from the follow workflow)
**Files changed:** docs/history/HISTORY.md

**Summary:** 0.2.0 published after a real test of its draft: the Docker updater ran against the draft's signed files (Sigstore bundle v0.3, exact release.yml@v0.2.0 identity), pulled the image from GHCR by the digest in `release.json` and swapped 0.1.9 → 0.2.0 with its settings and a backup. `published.yml` then moved `:latest`, checked equal to `release.json`. KRNL0 0.14.0's Publish started `follow-krnl0.yml`, which opened 0.2.1 (website = KRNL0 0.14.0). Merging tagged it (`tag.yml` → `release.yml`); the draft verified (`krnl0 updater verify`: signature, 9 files, image runs 0.2.1 with the 0.14.0 website) and was published. Real one-click test: a 0.2.0 Docker server updated itself to 0.2.1 through `POST /api/v1/server/update` in 90 s, updater included, settings and backup kept. Note: the server checks for new versions once a day; Settings › Updates › Check now in the app asks at once.

## 2026-11-21 — Release 0.2.1: the website is KRNL0 0.14.0

**Type:** Release
**PRs/Commits:** follow-krnl0 release PR
**Files changed:** web-version, package.json, package-lock.json, CHANGELOG.md, docs/releases/v0.2.1.md, docs/history/HISTORY.md

**Summary:** KRNL0 0.14.0 was published; this release pins its web app (checked against KRNL0's SHA-256 when the release is built). Merging tags v0.2.1 and builds the draft; the owner's Publish ships it to updaters.

## 2026-11-21 — Sync design: the latest edit wins a clash

**Type:** Docs
**PRs/Commits:** `docs/sync-latest-edit-wins`
**Files changed:** docs/architecture/sync.md, docs/history/HISTORY.md

**Summary:** The failure table follows KRNL0 Decision 53: two devices changing the same value while apart now keep the later edit (stamps in server time inside the document, `syncStamps`), an edit beats a delete, and a polling browser takes the server's time from the `Date` header. The server itself does not change: it stores the stamps as part of the body and checks only size and `schemaVersion`.

## 2026-11-21 — Release 0.2.0

**Type:** Release
**PRs/Commits:** #12 (merged), release PR on `chore/release-v0.2.0`
**Files changed:** package.json, package-lock.json, CHANGELOG.md, docs/history/HISTORY.md

**Summary:** Version 0.1.0 → 0.2.0: one-click updates, Docker in one command, releases that follow KRNL0. Merging this tags v0.2.0 (`tag.yml`, its first real run) and builds the draft; the owner's Publish ships it. The website inside stays KRNL0 0.13.0 (`web-version`) until the follow workflow pins 0.14.0.

## 2026-11-21 — One-click updates, Docker in one command, releases that follow KRNL0

**Type:** Feature
**PRs/Commits:** `feat/server-updates`
**Files changed:** src/update/{files,release,info,linux,docker,runner}.ts, src/update/check.ts, src/http/app.ts, src/server.ts, src/cli/main.ts, packaging/{krnl0,krnl0.service,krnl0-update.*}, install.sh, docker.sh, docker.ps1, compose.yml, .env.example, Dockerfile, .github/workflows/{release,published,tag,follow-krnl0,ci}.yml, scripts/{release-json,follow-krnl0}.mjs, web-version, package.json (sigstore), docs, tests/update.test.ts

**Summary:** `POST /api/v1/server/update` and `PUT …/auto` with the owner's password under the login limits; `GET /api/v1/server` reports how the server updates. The privileged side (Decision S12) is a root systemd helper (path unit on the request, daily timer) or an `updater` container with the Docker socket and its own volume; both install only the newest published release, verified with Sigstore against `release.yml@refs/tags/vX.Y.Z`, Docker by the digest in the signed `release.json`; backup first, 90 s health check, automatic way back (restoring the backup when the data moved on), crash repair. `docker.sh`/`docker.ps1` install with Compose in one command and move a `docker run` server over with its volume, port, address and time zone. Releases (Decision S13): `web-version` file, `:latest` only on Publish, `tag.yml` and `follow-krnl0.yml`. Review fixes before any release: the updater's group access to its volume, unversioned Docker API (Engine 29 refuses 1.41), heartbeat during long pulls, Linux one-click from the CLI, install.sh's cosign for bundle v0.3 (checked in CI), night updates never on without a yes, release PRs authored by the owner. Tested for real on Docker Desktop 29.7 (Windows): a real image build (caught a Dockerfile line break), the updater's status and permissions, a request answered from GitHub, crash repair, the container swap with settings and labels kept, and both installers moving a `docker run` server over (data, port 28443, address and time zone kept; `.env` without BOM). The data volume became external after Compose warned about it. Linux, for real in a systemd container (Debian 12): a bundle built by `scripts/bundle.sh` installed by `install.sh` (it failed at the night question without a usable terminal: fixed by opening /dev/tty to test it, in docker.sh too), the units enabled, the helper writing its status as `krnl0` under its sandbox, a request firing the path unit, a real update 0.1.0 → 0.2.0 (backup, unpack, switch, units, restart, health) and a broken 0.2.1 rolled back to 0.2.0 by itself; and `krnl0 update` now trusts the Linux helper over looking like Docker.

## 2026-11-20 — 0.1.0 published; the repository and image are public

**Type:** Release
**PRs/Commits:** #10 (merged to `main`), tag `v0.1.0`
**Files changed:** README.md, CHANGELOG.md, docs/releases/v0.1.0.md, docs/history/HISTORY.md

**Summary:** Repository variable `KRNL0_WEB_VERSION=0.13.0` set after KRNL0 0.13.0 was published; tag `v0.1.0` built the Linux bundles (x64, arm64, each with the KRNL0 web app checked against its SHA-256), the signed `SHA256SUMS`, and the amd64/arm64 image with SBOM and provenance. The owner approved the draft and it was published. The repository was made public, and the owner made the GHCR package public in its settings (GitHub has no API for that). Checked logged out: the install script, both bundles, the Compose files and an anonymous pull of `:0.1.0` and `:latest`. The website's step-by-step guide went live at theminddev.com/krnl0/server.html.

## 2026-11-20 — The terminal look: setup, doctor and the start screen

**Type:** Feature
**PRs/Commits:** `feat/realtime-sync`
**Files changed:** src/cli/look.ts, src/cli/setup.ts, src/cli/main.ts, src/server.ts, package.json (uqr), tests/look.test.ts, docs

**Summary:** `krnl0 setup` on a real terminal in the owner's mix of the three drafts: the KRNL0 block letters, one boxed question at a time with arrow keys and space (Website / App sync, encryption, the address the certificate names — with Docker and Tailscale said plainly — and the time zone, the owner password), the path of answered steps, and a finish screen with DONE, a QR code of the address to open it on a phone, the facts and the `krnl0 doctor` checks. `krnl0 doctor` and the start screen (with the setup-code card) use the same colours. Logs, pipes, `--yes` and flags keep the plain typed setup. QR codes by `uqr` (MIT, no dependencies). Checked by driving the real setup in a pseudo-terminal and rendering it in xterm.js.

## 2026-11-20 — Designed pages, the web app in releases, sync hardening

**Type:** Feature
**PRs/Commits:** `feat/realtime-sync`
**Files changed:** src/http/pages.ts, src/http/app.ts, public/k0/*, Dockerfile, package.json, scripts/bundle.sh, .github/workflows/release.yml, src/store/docs.ts, src/sync/hub.ts, tests, docs

**Summary:** Setup, login and notice pages in the KRNL0 look (designs *Setup*, *PhoneLogin*), still script-free; fonts (OFL), the app icon and the cube are served from `/_k0/` before login (allow-listed). The release bundles the KRNL0 web app only when its SHA-256 matches KRNL0's. Sync hardening found by the KRNL0 simulations: atomic revision-named document writes swept on start, gzip in both directions with an output limit, the server time in the WebSocket hello and pong, `X-KRNL0-Asset` on asset downloads, URL-decoded path segments (`board%3Ab1`). Requirements F21–F22; sync protocol and state machine in `docs/architecture/sync.md` (S11).

## 2026-11-20 — Real-browser forms, setup-code renewal, proxy defaults

**Type:** Bug Fix
**PRs/Commits:** `fix/browser-forms-and-proxy`
**Files changed:** src/http/headers.ts, src/http/app.ts, src/http/util.ts, src/config.ts, src/auth/store.ts, tests, docs/requirements/server.md

**Summary:** `Referrer-Policy: no-referrer` made browsers send `Origin: null` on the plain setup and login forms, which the Origin check refused; now `same-origin`, and a form with `Origin: null` passes only with `Sec-Fetch-Site: same-origin`. An expired setup code is renewed and printed on the next try. The client IP comes from the last `X-Forwarded-For` entry (the one the proxy added). `trustProxy` defaults on in proxy mode, so browser writes behind a proxy are not refused.

## 2026-11-20 — CI: smoke-test container name, shellcheck notes

**Type:** Chore
**PRs/Commits:** 78c7e16
**Files changed:** .github/workflows/ci.yml, install.sh, packaging/krnl0

**Summary:** The Docker smoke test used a one-letter container name Docker refuses; renamed. `install.sh` lists old versions with `find`; the wrapper's intentional single quotes are marked for shellcheck.

## 2026-11-20 — Repository started: server core, security, Docker and installer

**Type:** Feature (initial)
**PRs/Commits:** initial commits on `main`
**Files changed:** everything (new repository)

**Summary:** KRNL0's self-hosted server as its own repository (owner's decision; Decision S1 keeps it from drifting: the server stores documents with revisions and never reads boards). Built: config with Website/App sync switches, data folder, Argon2id login with setup code, TOTP, rate limits and back-off, cookie sessions with CSRF and Origin checks, device tokens, TLS in self-signed/files/proxy modes with CA fingerprint, documents with conflict and schema-downgrade answers, time log, assets with inert serving and ranges, WebSocket change notices with protocol handshake, backups/restore/export, update check, the `krnl0` CLI (plain text until the design is picked), Docker image and Compose file with a Caddy profile, `install.sh` + hardened systemd unit, CI and signed draft releases. Terminal and AI are not on the server (Decision S2). Web pages, the coloured terminal setup and the phone view wait for design drafts (Decision S8).

## [2026-12-09] — v0.3.2: minimatch advisory, website KRNL0 0.20.0

**Type:** Release
**PRs/Commits:** `fix/audit-minimatch`
**Files changed:** `package.json`, `package-lock.json`, `CHANGELOG.md`, `docs/releases/v0.3.2.md`, `docs/history/HISTORY.md`

**Summary:**
- v0.3.1's release build stopped at `npm audit --omit=dev --audit-level=low`: minimatch 11.0.6–11.0.9 (GHSA-3924-r96c-gp9w, low). `npm audit fix` updated the lockfile; 0.3.1 was tagged but never released, so the fix ships as 0.3.2 with the same website (KRNL0 0.20.0).

## 2026-12-13 — 0.4.1 published

**Type:** Release
**PRs/Commits:** #47 (board history spread over time), #48 (release 0.4.1, website KRNL0 0.21.1)
**Files changed:** docs/history/HISTORY.md
**Summary:** Draft verified (`updater verify`: signed by release.yml@refs/tags/v0.4.1, 9 files match), published; `:latest` is the signed image `sha256:9bcc6603…`. Board history now keeps a month of versions spread over time.
