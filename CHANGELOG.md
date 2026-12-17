# Changelog

## 0.4.5 — 2026-12-17

- The website is KRNL0 0.22.1.

## 0.4.4 — 2026-12-17

- The website is KRNL0 0.22.0.

## 0.4.3 — 2026-12-14

- The website is KRNL0 0.21.3.

## 0.4.2 — 2026-12-13

- The website is KRNL0 0.21.2.

## 0.4.1 — 2026-12-13

- The website is KRNL0 0.21.1.
- Board history is spread over time instead of the last 50 versions: everything from the last 10 minutes, then per minute, per 10 minutes for a day, hourly for a week, daily for 30 days; wipe guards held 30 days; capped at 400 versions and 256 MB per document (S15).

## 0.4.0 — 2026-12-13

- The website is KRNL0 0.21.0.
- Health data and the coach's log sync through the server, local first; forget reaches the server, its backups and every device (S16).
- The server can sync Google Health for the owner, off by default (`healthSync`, S17).
- Durable writes, 50 versions per document with restore, and no silent wipe of a board (S15).

## 0.3.2 — 2026-12-09

- The website is KRNL0 0.20.0.
- minimatch updated for a low-severity advisory (GHSA-3924-r96c-gp9w); the release check stopped 0.3.1, which was tagged but never released.

## 0.3.1 — 2026-12-09 (not released)

- The website is KRNL0 0.20.0.

## 0.3.0 — 2026-12-04

- **Views API** (Decision S14, off by default: `krnl0 config set viewsApi on`): other apps and e-ink screens read ready-to-show views of your day (`today`, `week`, `timer`) with read-only service keys (`k0v_…`, stored as a hash, shown once, at most 20). ETag/304, `nextChangeAt`, WebSocket view notices, 240 requests per key per 15 minutes. Keys from the KRNL0 app (Settings › Connected services), `krnl0 keys`, or `krnl service-key`. Guide: docs/guides/views-api.md.
- The website is KRNL0 0.19.0, which carries the views module (`engine/views.mjs`).

## 0.2.11 — 2026-12-03

- The website is KRNL0 0.18.0.

## 0.2.10 — 2026-11-25

- The website is KRNL0 0.17.2.

## 0.2.9 — 2026-11-25

- The website is KRNL0 0.17.1.

## 0.2.8 — 2026-11-25

- The website is KRNL0 0.17.0.

## 0.2.7 — 2026-11-23

- The website is KRNL0 0.16.2.

## 0.2.6 — 2026-11-23

- The website is KRNL0 0.16.1.

## 0.2.5 — 2026-11-23

- The website is KRNL0 0.16.0.

## 0.2.4 — 2026-11-22

- The website is KRNL0 0.15.0.

## 0.2.3 — 2026-11-21

- The website is KRNL0 0.14.2.

## 0.2.2 — 2026-11-21

- The website is KRNL0 0.14.1.

## 0.2.1 — 2026-11-21

- The website is KRNL0 0.14.0.

## 0.2.0 — 2026-11-21

- One-click updates (F24–F31, Decision S12): the update API with the owner's password, a Linux helper (systemd path, service and timer) and a Docker updater container; signed releases only (Sigstore, exact release.yml@tag identity), backup first, health check, automatic way back, crash repair; night updates (off unless turned on); `krnl0 update`.
- Docker in one command: `docker.sh` and `docker.ps1`, including moving a `docker run` server over with its data and settings; the data volume is external.
- Releases follow KRNL0 (Decision S13): `web-version`, `release.json`, `:latest` moves on Publish, `tag.yml`, `follow-krnl0.yml`.

## 0.1.0 — 2026-11-20

First version.

- One server, two switches: Website and App sync.
- Always encrypted: self-signed (default, with a fingerprint the app pins), your own certificate files (Tailscale, certbot), or behind your reverse proxy; Caddy profile for an own domain.
- Owner account claimed with a one-time setup code; Argon2id passwords; optional two-factor codes with recovery codes; login limits and lock-out.
- Browser sessions (CSRF-protected) and paired devices, both revocable.
- Sync API: documents with revisions and conflict answers, time log, images and media, live change notices over WebSocket, version handshake.
- Daily backups (14 kept), backup before every new version, restore and export.
- `krnl0` command: setup, status, doctor, config, fingerprint, 2fa, devices, sessions, backup, restore, export, help.
- Docker image (non-root, read-only), Compose file, one-command Linux installer with a sandboxed systemd service.
- Serves the KRNL0 web app (phone, iPad and computer layouts) after login; the app's version is pinned per release and its SHA-256 checked.
- Setup, login and notice pages in the KRNL0 look, with no scripts.
- `krnl0 setup` in the terminal: the KRNL0 header, questions you answer with the arrow keys, and a finish screen with a QR code for your phone. Plain text when it is not a terminal.
- Real-time sync: atomic document writes, gzip both ways, server time in the handshake.
