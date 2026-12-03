// The version-1 shape of every view: what this server promises other
// services (Decision S14, requirements F44). A copy of the KRNL0 app's
// src/shared/views/schema.ts: keep the two the same. Every view is checked
// against it before it is sent; a view that does not match is not sent.
// Fields are only ever added; strict objects make an unpromised field fail.

import { z } from 'zod'

const iso = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}[+-]\d{2}:\d{2}$/)
const hm = z.string().regex(/^\d{2}:\d{2}$/)
const id = z.string().max(200)
const text = z.string().max(2000)
const count = z.number().int().min(0)
const list = <T extends z.ZodTypeAny>(t: T) => z.array(t).max(100)

const board = z.object({ id, name: z.string().max(200) }).strict()
const date = z.object({ ymd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), label: z.string().max(40), weekday: z.string().max(20) }).strict()

const head = {
  version: z.literal(1),
  board,
  timeZone: z.string().max(80),
  generatedAt: iso,
  nextChangeAt: iso,
}

const timer = z.object({
  status: z.enum(['idle', 'focus', 'paused', 'break', 'over']),
  observe: z.boolean(),
  label: text,
  startedAt: iso.nullable(),
  endsAt: iso.nullable(),
  endsLabel: hm.nullable(),
  leftMin: count.nullable(),
  sessionMin: z.number().min(0),
  breakMin: z.number().min(0),
  sessionsToday: count,
  focusMinToday: count,
}).strict()

const agenda = z.object({
  id,
  title: text,
  place: text.nullable(),
  start: iso,
  end: iso,
  startLabel: hm,
  endLabel: hm,
  kind: z.enum(['event', 'plan']),
}).strict()

const habit = z.object({
  id,
  name: text,
  done: z.boolean(),
  count: z.object({ n: z.number().min(0), target: z.number().min(0), unit: z.string().max(40) }).strict().nullable(),
  countLabel: z.string().max(80).nullable(),
  streak: count,
  streakUnit: z.enum(['day', 'week']),
  week: z.array(z.boolean()).length(7),
  weekDue: z.array(z.boolean()).length(7),
}).strict()

export const todayViewSchema = z.object({
  ...head,
  view: z.literal('today'),
  date,
  plans: list(z.object({ id, text, time: hm.nullable(), flag: z.enum(['overdue', 'due']).nullable() }).strict()),
  plansCount: count,
  plansDone: list(z.object({ id, text }).strict()),
  plansDoneCount: count,
  agenda: list(agenda),
  agendaCount: count,
  tomorrow: list(agenda),
  tomorrowCount: count,
  timer,
  habits: list(habit),
  habitsCount: count,
  totals: z.object({ plansDone: count, plansOpen: count, habitsDone: count, habitsDue: count, focusMin: count, sessions: count }).strict(),
}).strict()

export const weekViewSchema = z.object({
  ...head,
  view: z.literal('week'),
  date,
  days: z.array(date.extend({ today: z.boolean(), items: list(z.object({ title: text, time: hm.nullable() }).strict()), itemsCount: count }).strict()).length(7),
}).strict()

export const timerViewSchema = z.object({ ...head, view: z.literal('timer'), date, timer }).strict()

export const viewSchema = z.discriminatedUnion('view', [todayViewSchema, weekViewSchema, timerViewSchema])
