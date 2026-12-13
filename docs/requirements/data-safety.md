# Data safety on the server

*Decision S15. App side: KRNL0 Decision 71 and `docs/06-requirements/data-safety.md` in the KRNL0 repository.*

One damaged device must never empty a board on every device, and one bad version must be undoable without restoring a whole backup.

## Functional Requirements

| # | Requirement |
|---|---|
| F1 | **Durable writes.** Every document, meta, config and auth file is flushed to disk before it replaces the old one; time log lines are flushed after each append. |
| F2 | **Damage in the time log stays on its own line.** Zero bytes are skipped when reading; an append after a torn or zeroed end starts on a new line. |
| F3 | **History.** Earlier versions of every document are kept (which ones: F7), also after it is deleted. `GET /api/v1/docs/:name/history` lists them (time, size, windows and items). |
| F4 | **Restore.** `POST /api/v1/docs/:name/restore { rev }` stores that version as the newest; every connected device receives it. `krnl0 docs restore <doc> <rev>` does the same with the server stopped. |
| F5 | **No silent wipe.** An upload that would replace a board with content by an empty board is refused (409 `wipe`, with the stored board) unless it carries `X-KRNL0-Intent: empty`. |
| F6 | **The board list stays.** Deleting `boards` is refused (409 `protected`). |
| F7 | **History spread over time.** A burst of edits (the app pushes about one version a second while windows move) never pushes out older versions. Kept, judged each time a version is added (no timers): the newest version always; the newest 10 whatever their age; the newest 50 of the last 10 minutes; then the newest version of each minute for 10 minutes, of each 10 minutes for 24 hours, of each hour for 7 days and of each UTC day for 30 days. A version that a refused wipe, a reset (`X-KRNL0-Intent: empty`) or a restore would cover is held for 30 days (at most 10 held). Hard limits per document: 400 versions and 256 MB; over them the densest versions go first, held ones last, the newest never. `X-KRNL0-History: latest` (S16) still keeps only the newest. |

## Non-Functional Requirements

| # | Requirement |
|---|---|
| NF1 | Older apps never spread an empty board: they see a conflict, merge, are refused again and pause. |
| NF2 | History costs at most 400 versions or 256 MB per document, on disk and in each backup. A board edited in a few sessions a day keeps about 100 versions; nonstop editing for a month about 370. |

## Gherkin Scenarios (ATDD)

```gherkin
Feature: No silent wipe (F5)
  Scenario: A damaged desktop uploads an empty board
    Given the server holds a board with plans
    When a device uploads an empty board without X-KRNL0-Intent
    Then the server answers 409 wipe with the stored board
    And the board is unchanged on every device
  Scenario: A reset
    When a device uploads an empty board with X-KRNL0-Intent: empty
    Then the server stores it

Feature: History and restore (F3, F4)
  Scenario: Undo a bad version
    Given versions 1 to 3 of a board
    When the owner restores version 1
    Then version 4 holds the body of version 1 and every device receives it

Feature: History spread over time (F7)
  Scenario: A morning of moving cards does not erase yesterday
    Given a board edited every day for a month
    And the desktop pushes a version every second while the owner arranges windows
    When the owner looks at the board's history
    Then every version of the last few minutes is there
    And there is a version for every 10 minutes of yesterday's editing, every hour of last week's and every day of the month
    And the board never holds more than 400 versions or 256 MB
  Scenario: A refused wipe keeps the board it protected
    Given a refused wipe while the board was at version 10
    When the owner keeps editing for a minute
    Then version 10 is still in the history for 30 days

Feature: Durable time log (F2)
  Scenario: Zeros at the end of a month file
    Given a month file ending in zero bytes
    When new entries are appended
    Then every entry before and after reads back
```
