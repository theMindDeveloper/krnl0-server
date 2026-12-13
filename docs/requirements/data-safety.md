# Data safety on the server

*Decision S15. App side: KRNL0 Decision 71 and `docs/06-requirements/data-safety.md` in the KRNL0 repository.*

One damaged device must never empty a board on every device, and one bad version must be undoable without restoring a whole backup.

## Functional Requirements

| # | Requirement |
|---|---|
| F1 | **Durable writes.** Every document, meta, config and auth file is flushed to disk before it replaces the old one; time log lines are flushed after each append. |
| F2 | **Damage in the time log stays on its own line.** Zero bytes are skipped when reading; an append after a torn or zeroed end starts on a new line. |
| F3 | **History.** The last 50 versions of every document are kept, also after it is deleted. `GET /api/v1/docs/:name/history` lists them (time, size, windows and items). |
| F4 | **Restore.** `POST /api/v1/docs/:name/restore { rev }` stores that version as the newest; every connected device receives it. `krnl0 docs restore <doc> <rev>` does the same with the server stopped. |
| F5 | **No silent wipe.** An upload that would replace a board with content by an empty board is refused (409 `wipe`, with the stored board) unless it carries `X-KRNL0-Intent: empty`. |
| F6 | **The board list stays.** Deleting `boards` is refused (409 `protected`). |

## Non-Functional Requirements

| # | Requirement |
|---|---|
| NF1 | Older apps never spread an empty board: they see a conflict, merge, are refused again and pause. |
| NF2 | History costs at most about 50 × the board's size per board, on disk and in each backup. |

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

Feature: Durable time log (F2)
  Scenario: Zeros at the end of a month file
    Given a month file ending in zero bytes
    When new entries are appended
    Then every entry before and after reads back
```
