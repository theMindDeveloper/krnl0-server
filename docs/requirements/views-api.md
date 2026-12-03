# KRNL0 Server — Views API for other services

*Decision: [S14](../architecture/decisions.md). Threats: [threat-model.md](../architecture/threat-model.md). Protocol: [protocol.md](../architecture/protocol.md). App side: KRNL0 `docs/06-requirements/views-api.md`.*

A read-only API that other services use to show what is on the owner's board: an e-ink screen's backend (Terminus, TRMNL's service, a friend's own backend), Home Assistant, a phone shortcut, a script. KRNL0 itself has no screen code and no backend for devices (owner decision, 2026-12-03): **KRNL0 gives out data; the other service decides how to show it and talks to its devices.**

```
KRNL0 server (Views API)  ←  Terminus / TRMNL service / own backend  →  e-ink screen
                          ←  Home Assistant, scripts, shortcuts
```

The data is ready to show: the server reads the board with the app's own rules (what counts as today's plans, which habits are due, when the timer ends), so every service shows what the app shows, and nobody outside KRNL0 parses board files.

## Functional Requirements

| # | Requirement |
|---|---|
| F33 | **A third switch.** `viewsApi` is on or off, **off by default**. Set by `krnl0 setup`, `krnl0 config set viewsApi on`, `/data/config.json` or `KRNL0_VIEWS_API`. A change applies on restart. With it off, every Views API route answers 404 and service keys are refused. It works with Website on or off. |
| F34 | **Service keys.** The owner creates a key with a name ("Terminus in the hall"), the views it may read and the boards it may read (default: the first board). The key `k0v_…` (256-bit) is shown once and stored only as a SHA-256 hash. Keys can be listed (name, views, boards, created, last used) and deleted; a deleted key stops working at once. At most 20 keys. Created from the KRNL0 app, the website, or `krnl0 keys`. |
| F35 | **Read only, nothing else.** A service key is accepted only by the Views API routes (F36–F38). Every other authenticated route refuses it with 401, including documents, assets, time log, devices, the key routes (F48) and the document notices on the WebSocket. (Public routes such as `health` and `/ca.crt` stay public.) A device token or browser session is not accepted by the Views API routes either (one kind of credential per purpose). |
| F36 | **List.** `GET /api/v1/views` answers what this key may read: `{ version: 1, views: [...], boards: [{ id, name }] }`. |
| F37 | **A view.** `GET /api/v1/views/<view>?board=<id>` answers the view as JSON (shape: below). Without `board`, the key's first board. A view the key may not read: 403 `not-allowed`; a board it may not read or that does not exist: 404 `not-found` (the same answer for both, so a key cannot probe board ids). |
| F38 | **Views in version 1.** `today` (date, plans, agenda for today and tomorrow, timer, habits, totals), `week` (seven days from Monday with their timed and untimed items), `timer` (the focus timer only, small enough to ask for often). New views may be added; existing ones only gain fields. |
| F39 | **Ready to show.** Every time comes twice: as an ISO 8601 moment with offset (`"2026-12-03T14:00:00+01:00"`) and as display text in the server's time zone (`"14:00"`, `"Thu 3 Dec"`), because templates (Liquid) cannot do time-zone arithmetic. Keys sit at the root of the answer. Every answer has `version`, `view`, `board`, `timeZone`, `generatedAt` and `nextChangeAt`. Views carry no "current time" field (a screen shows the time it drew, from its own clock), so a view stays the same between real changes. |
| F40 | **Nothing changed: almost nothing sent.** Every view has an `ETag`: a hash of its content without `generatedAt`, so it changes only when what a screen would show changes. A request with `If-None-Match` that matches gets 304 with no body. A service that polls every minute costs one tiny answer when nothing changed. |
| F41 | **When to ask again.** `nextChangeAt` is the next moment the view changes by itself: midnight, the timer's end, an event starting or ending. A service that can schedule its next fetch uses it instead of fixed polling. |
| F42 | **Live notices.** A service key may open the WebSocket `/api/v1/sync` (protocol 1 hello with `client: "service"`). It receives only `{ type: "change", kind: "view", view, board, etag }` for views it may read, and only when the view's content really changed: after a board write that changes the view (a write that changes nothing in the view sends nothing), and at the view's `nextChangeAt` (the timer ended, an event started, midnight). The server checks the views of open service sockets only, so with no socket open it does no work. |
| F43 | **Only what the views name.** A view carries only the fields in its schema: titles, times, done state, places of events, habit names and counts, the timer. Never notes, descriptions, links, attachments, assets, other boards, other nodes or settings. |
| F44 | **The schema is the promise.** The server checks every view it builds against its own version-1 schema before sending it. A view that does not match (a newer web bundle drifted) is not sent: 503 `view-broken`, and `krnl0 doctor` says which side to update. A service never receives a shape it was not promised. |
| F45 | **Limits.** Per key: 240 requests per 15 minutes (429 with `Retry-After` beyond); lists in a view stop at 100 items, with the full count beside them (`plansCount`), so a service can say "and 3 more". Answers are gzip-compressed when the service accepts it. |
| F46 | **CLI.** `krnl0 keys list`, `krnl0 keys add <name> [--views today,week,timer] [--board <id>]…`, `krnl0 keys remove <id>`, and `krnl0 views <view> [--board <id>]` to print a view as a service would get it. |
| F47 | **Setup guide.** `docs/guides/views-api.md` shows, step by step, how to connect Terminus (an Extension with a poll exchange, the key in an `authorization` header, a starter template) and any other backend, and how the other service trusts the server's certificate: a domain (the compose `domain` profile), `files` mode (e.g. `tailscale cert`), or the server's `ca.crt` added to the other service's trusted certificates. It says plainly that with TRMNL's own cloud service the key and the data pass through TRMNL's servers and the server must be reachable from the internet, while with Terminus everything stays on the owner's machines. |
| F48 | **Managing keys.** `GET /api/v1/service-keys` (list, never the keys), `POST /api/v1/service-keys` `{ name, views, boards }` → 201 `{ id, key, … }` (the key, this once), `DELETE /api/v1/service-keys/:id`. They take the owner's device token or browser session (with CSRF, like every write); a service key is refused. With the switch off they answer 404. `GET /api/v1/health` and `GET /api/v1/server` carry `viewsApi: true|false` beside `website` and `appSync`, so the app knows whether to offer keys. |

### What `today` looks like (example)

```json
{
  "version": 1,
  "view": "today",
  "board": { "id": "b1", "name": "Home" },
  "timeZone": "Europe/Berlin",
  "generatedAt": "2026-12-03T09:12:04+01:00",
  "nextChangeAt": "2026-12-03T10:00:00+01:00",
  "date": { "ymd": "2026-12-03", "label": "Thu 3 Dec", "weekday": "Thursday" },
  "plans": [
    { "id": "p1", "text": "Send the invoice", "time": "10:00", "flag": null },
    { "id": "p2", "text": "Call the bank", "time": null, "flag": "overdue" }
  ],
  "plansCount": 2,
  "plansDone": [{ "id": "p0", "text": "Gym" }],
  "plansDoneCount": 1,
  "agenda": [
    { "title": "Team call", "place": "Zoom", "start": "2026-12-03T10:00:00+01:00", "end": "2026-12-03T10:30:00+01:00", "startLabel": "10:00", "endLabel": "10:30", "kind": "event" }
  ],
  "agendaCount": 1,
  "tomorrow": [],
  "tomorrowCount": 0,
  "timer": { "status": "focus", "label": "Write report", "endsAt": "2026-12-03T09:37:00+01:00", "endsLabel": "09:37", "leftMin": null, "sessionsToday": 2, "focusMinToday": 50 },
  "habits": [
    { "id": "h1", "name": "Water", "done": false, "count": { "n": 3, "target": 8, "unit": "glasses" }, "countLabel": "3/8 glasses", "streak": 4, "streakUnit": "day", "week": [true, true, true, false, false, false, false] }
  ],
  "habitsCount": 1,
  "totals": { "plansDone": 1, "plansOpen": 2, "habitsDone": 0, "habitsDue": 1, "focusMin": 50, "sessions": 2 }
}
```

The exact schema lives in `src/views/schema.ts` and in [protocol.md](../architecture/protocol.md).

## Non-Functional Requirements

| # | Requirement |
|---|---|
| NF13 | **One source of truth for "what the board says".** The server builds views with the app's own views module (`engine/views.mjs` in the KRNL0 web bundle, which ships in the Docker image and the Linux bundle whether the website is on or not). The server writes no board logic of its own, so a board schema change never needs a server change (Decision S14). |
| NF14 | **Fast and cheap.** A view is built from a board already in memory; the result is cached per board revision until its `nextChangeAt`, so a hundred polls of an unchanged board cost one build. A build of a typical board takes under 20 ms. |
| NF15 | Logs never contain view content or keys. Making and deleting a key is logged with its id and name; a view that cannot be built is logged with the view's name only (at most once an hour). |
| NF16 | **No new outgoing connection.** The Views API only answers requests; it never calls out (webhooks are not in this version, see below). NF8 stays true. |

## Not in this version

- **Webhooks** (the server calling a service when something changes). They are a new outgoing connection to addresses the owner types, often on the home network, which needs its own decision, a switch and guards against being used to reach other machines. The WebSocket notices (F42) and `nextChangeAt` (F41) cover live updates without them. Terminus cannot receive pushes anyway: it fetches on its own schedule.
- **Writing** through a service key (ticking a habit from a screen). Later, as separate keys with their own scope.
- **Pictures.** The server never draws screens. The other service draws them from the data.
- **Ready-made templates** for Terminus and TRMNL's service. Built after the API, in their own repository: one template per platform, because the two use different template variables and have no shared import format.

## Use Cases

- **UC-S10:** The owner turns on the Views API, creates the key "Terminus" for `today` in the KRNL0 app, pastes the server's address and the key into a Terminus Extension (header `authorization: Bearer k0v_…`), pastes the starter template, and the hall screen shows today's plans and the next event at its next wake.
- **UC-S11:** A friend runs his own screen backend. The owner of a KRNL0 server (the friend himself) creates a key for `today` and `timer`; his backend keeps the WebSocket open, and when a plan is ticked on the phone, it gets a notice and redraws the screen within seconds.
- **UC-S12:** A key is leaked. The owner deletes it in the app (or `krnl0 keys remove`); the next request with it gets 401.
- **UC-S13:** A KRNL0 app update changes the board schema. The web bundle in the next server release carries the matching views module; services see the same view shape as before.

## User Stories

- As a screen owner, I want my e-ink screen's own backend to show my KRNL0 day next to the weather, so that I keep one backend for everything.
- As an owner, I want a key that can only read the views I choose, so that a screen in the hall cannot change or see the rest of my board.
- As a backend developer, I want ready-to-show data with display times, so that my template stays short.
- As a battery-powered screen, I want to know when the data will change next, so that I wake only when there is something new.

## Gherkin Scenarios (ATDD)

```gherkin
Feature: The switch (F33)
  Scenario: Off by default
    Given a new server
    When a service asks for "/api/v1/views" with any key
    Then it gets 404

Feature: Service keys (F34, F35, F48)
  Scenario: A key is shown once and stored as a hash
    Given the Views API is on
    When the owner creates the key "Terminus" for "today"
    Then the answer holds a key starting with "k0v_"
    And the server's files hold only its SHA-256
  Scenario: A service key cannot read documents
    Given a service key
    When it asks for "/api/v1/docs/board:b1"
    Then it gets 401
  Scenario: A service key cannot make keys
    Given a service key
    When it posts to "/api/v1/service-keys"
    Then it gets 401
  Scenario: A device token cannot read views
    Given a paired device's token
    When it asks for "/api/v1/views/today"
    Then it gets 401
  Scenario: A deleted key stops at once
    Given the key "Terminus" was deleted
    When it asks for "/api/v1/views/today"
    Then it gets 401

Feature: Views (F36–F39, F43)
  Scenario: Today
    Given a board with an open plan "Send the invoice" at 10:00 and the server time zone "Europe/Berlin"
    When the key asks for "/api/v1/views/today" at 09:12
    Then "plans" holds "Send the invoice" with time "10:00"
    And "nextChangeAt" is "2026-12-03T10:00:00+01:00"
    And the answer holds no note, link or asset of the board
  Scenario: A view the key may not read
    Given the key may read only "timer"
    When it asks for "/api/v1/views/today"
    Then it gets 403 "not-allowed"
  Scenario: A board the key may not read
    When the key asks for a board it was not given
    Then it gets 404, the same as a board that does not exist

Feature: Cheap polling (F40, F41)
  Scenario: Nothing changed
    Given the service fetched "today" and got ETag "X"
    When it asks again with "If-None-Match: X" and the board did not change
    Then it gets 304 with no body
  Scenario: A minute passing changes nothing
    Given the service fetched "today" at 09:12 and got ETag "X"
    When it asks again at 09:13 with "If-None-Match: X" and nothing on the board or the clock's next change was reached
    Then it gets 304

Feature: Live notices (F42)
  Scenario: A ticked plan
    Given a service key's WebSocket is open for "today"
    When the app ticks a plan on that board
    Then the socket receives a "view" change for "today" with the new ETag
  Scenario: A change outside the view
    When the app moves a card on the canvas
    Then the socket receives nothing
  Scenario: A time-driven change
    Given a service key's WebSocket is open for "today" and a focus session ends at 09:37
    When the clock reaches 09:37
    Then the socket receives a "view" change for "today"
  Scenario: No document notices
    When the app writes any document
    Then the service key's socket never receives a "doc" change

Feature: The schema is the promise (F44)
  Scenario: A drifted views module
    Given the web bundle's views module returns a field of the wrong type
    When the key asks for "today"
    Then it gets 503 "view-broken"
    And "krnl0 doctor" names the problem

Feature: Limits (F45)
  Scenario: Too many requests
    When one key sends 241 requests within 15 minutes
    Then the last gets 429 with "Retry-After"
```
