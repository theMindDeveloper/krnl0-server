// A stand-in for the KRNL0 app's views module (engine/views.mjs), for tests:
// version-1 views from a tiny board shape. `plan` nodes become plans;
// `timerEndsAt` makes the timer turn "over" at that moment; `leak` adds a
// field version 1 never promised (the server must refuse to send it).
export const VIEWS_API = 1
export const VIEW_NAMES = ['today', 'week', 'timer']
export function boardFromDoc(b) { return b && Array.isArray(b.nodes) ? b : null }
const iso = (ms) => new Date(ms).toISOString().slice(0, 19) + '+00:00'
export function buildView(view, board, { nowMs, timeZone, board: ref }) {
  const date = { ymd: iso(nowMs).slice(0, 10), label: 'Thu 3 Dec', weekday: 'Thursday' }
  const ends = typeof board.timerEndsAt === 'number' ? board.timerEndsAt : null
  // Like the real module: a fixed moment (the next full hour), never "now + something".
  const next = ends !== null && ends > nowMs ? ends : Math.ceil((nowMs + 1) / 3600_000) * 3600_000
  const head = { version: 1, view, board: ref, timeZone, generatedAt: iso(nowMs), nextChangeAt: iso(next) }
  const timer = { status: ends === null ? 'idle' : nowMs >= ends ? 'over' : 'focus', observe: false, label: '', startedAt: null, endsAt: ends === null ? null : iso(ends), endsLabel: null, leftMin: null, sessionMin: 25, breakMin: 5, sessionsToday: 0, focusMinToday: 0 }
  if (view === 'timer') return { ...head, date, timer }
  if (view === 'week') return { ...head, date, days: Array.from({ length: 7 }, (_, i) => ({ ...date, today: i === 0, items: [], itemsCount: 0 })) }
  const plans = board.nodes.filter((n) => n.kind === 'plan').map((n) => ({ id: n.id, text: n.text, time: null, flag: null }))
  return {
    ...head, date, plans, plansCount: plans.length, plansDone: [], plansDoneCount: 0, agenda: [], agendaCount: 0, tomorrow: [], tomorrowCount: 0,
    timer, habits: [], habitsCount: 0, totals: { plansDone: 0, plansOpen: plans.length, habitsDone: 0, habitsDue: 0, focusMin: 0, sessions: 0 },
    ...(board.leak ? { leak: board.leak } : {}),
  }
}
