/**
 * Lyra as a time-rules layer for any assistant: a small, read-only MCP server (Model Context
 * Protocol, JSON-RPC 2.0, one message per line) over the engine's what-if layer.
 *
 * An assistant that is negotiating a meeting can ask "does this time cost the person something?"
 * and get one of three words and a number, never a title, a name or a reason. It cannot book, move
 * or answer anything: there is no write tool, and every answer says `mayBook: false`.
 *
 * This file has no input or output of its own. `handleLine` takes one line of JSON and returns the
 * line to send back (or `null` for a notification); `main.ts` connects it to stdin and stdout.
 */

import { focusWindow, compareSlots, type Slot, type WhatIfOptions } from '../whatIf'
import { suggestSlots } from '../suggestSlots'
import { parseRulesFile } from '../rulesFile'
import { toShareable, toShareableSlot } from '../whatIfShare'
import type { CalendarEvent } from '../types'

export const SERVER_NAME = 'lyra'
export const SERVER_VERSION = '0.1.0'
/** Protocol versions this server can speak. The client's is echoed back when it is one of them. */
export const SUPPORTED_PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'] as const

const MAX_SLOTS = 5
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^(?:[01]\d|2[0-3]):[0-5]\d$/

export interface ServerContext {
  /** Read on every call, so the host can refresh the week without restarting the server. */
  loadWeek: () => CalendarEvent[]
  /** The person's rules file (its text or parsed JSON, see `rulesFile.ts`), read on every call. */
  loadRules?: () => unknown
}

type Json = null | boolean | number | string | Json[] | { [k: string]: Json }
interface Request {
  jsonrpc?: unknown
  id?: unknown
  method?: unknown
  params?: unknown
}

const INSTRUCTIONS =
  "Lyra knows the person's calendar and their own rules for it (a stretch of free time to keep, hours without " +
  'meetings, a limit on back-to-back meetings). Ask it before proposing or accepting a time. It answers "free", ' +
  '"costs" (with the minutes of focus lost) or "blocked", and never tells you what is in the calendar. Do not ' +
  'propose a "blocked" time. A "costs" time is the person\'s call, not yours. Nothing here books or moves anything.'

const SLOT_PROPERTIES = {
  date: { type: 'string', description: "YYYY-MM-DD, the person's local day." },
  startTime: { type: 'string', description: 'HH:MM, 24 hours, local time.' },
  endTime: { type: 'string', description: 'HH:MM. With endDate, on that day.' },
  endDate: { type: 'string', description: 'Only for a meeting that runs past midnight.' },
} as const

const TOOLS = [
  {
    name: 'check_slots',
    title: 'Check proposed times',
    description:
      'Does each proposed time cost the person something? Returns every slot ranked best first, each as ' +
      '"free", "costs" (plus focusLostMin, how many minutes their longest free stretch shrinks) or "blocked", ' +
      'and the first free one as "best" (null when none is). Contains no titles or names.',
    inputSchema: {
      type: 'object',
      properties: {
        slots: {
          type: 'array',
          minItems: 1,
          maxItems: MAX_SLOTS,
          items: { type: 'object', properties: SLOT_PROPERTIES, required: ['date', 'startTime', 'endTime'] },
        },
      },
      required: ['slots'],
    },
  },
  {
    name: 'suggest_slots',
    title: 'Suggest times that fit',
    description:
      "Times on the given days that fit the person's rules, best first and not overlapping, at most three. " +
      'An empty list is a valid answer: nothing fits cleanly.',
    inputSchema: {
      type: 'object',
      properties: {
        dates: {
          type: 'array',
          minItems: 1,
          maxItems: 14,
          items: { type: 'string', description: 'YYYY-MM-DD' },
        },
        durationMin: { type: 'integer', minimum: 5, maximum: 480 },
        from: { type: 'string', description: "Earliest start, HH:MM (default: the person's day start)." },
        to: { type: 'string', description: "Latest end, HH:MM (default: the person's day end)." },
      },
      required: ['dates', 'durationMin'],
    },
  },
  {
    name: 'focus_window',
    title: 'Is the focus window intact?',
    description:
      'For one day: the longest free stretch, the length the person wants kept, whether their focus rule covers ' +
      'that weekday, and whether the window is kept. Pending invites do not count as busy.',
    inputSchema: { type: 'object', properties: { date: SLOT_PROPERTIES.date }, required: ['date'] },
  },
].map(t => ({ ...t, annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false } }))

class ToolError extends Error {}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

function date(v: unknown, name: string): string {
  if (typeof v !== 'string' || !DATE_RE.test(v) || Number.isNaN(Date.parse(`${v}T00:00:00Z`)))
    throw new ToolError(`${name} must be a date written YYYY-MM-DD`)
  return v
}
function time(v: unknown, name: string): string {
  if (typeof v !== 'string' || !TIME_RE.test(v))
    throw new ToolError(`${name} must be a time written HH:MM (24 hours)`)
  return v
}

function slotFrom(raw: unknown, at: string): Slot {
  if (!isObject(raw)) throw new ToolError(`${at} must be an object`)
  const slot: Slot = {
    date: date(raw.date, `${at}.date`),
    startTime: time(raw.startTime, `${at}.startTime`),
    endTime: time(raw.endTime, `${at}.endTime`),
  }
  if (raw.endDate !== undefined) slot.endDate = date(raw.endDate, `${at}.endDate`)
  return slot
}

/**
 * A rules file that cannot be read stops the answer. Falling back to the defaults could call a time
 * "free" that the person protects. The message names rules, never their values.
 */
function rulesFrom(ctx: ServerContext): WhatIfOptions['rules'] {
  if (!ctx.loadRules) return undefined
  const file = parseRulesFile(ctx.loadRules())
  if (!file.ok) {
    const fields = file.fields.length > 0 ? `: ${file.fields.join(', ')}` : ''
    throw new ToolError(
      `The person's rules file cannot be used (${file.problem}${fields}), so no time can be checked. ` +
        'Do not treat any time as free; ask the person to fix the file.',
    )
  }
  return file.rules
}

function runTool(name: string, args: unknown, ctx: ServerContext): Json {
  const input = isObject(args) ? args : {}
  const week = ctx.loadWeek()
  const options: WhatIfOptions = { rules: rulesFrom(ctx) }

  if (name === 'check_slots') {
    const list = input.slots
    if (!Array.isArray(list) || list.length < 1 || list.length > MAX_SLOTS)
      throw new ToolError(`slots must be a list of 1 to ${MAX_SLOTS} times`)
    const slots = list.map((s, i) => slotFrom(s, `slots[${i}]`))
    return toShareable(compareSlots(week, slots, options)) as unknown as Json
  }
  if (name === 'suggest_slots') {
    const dates = input.dates
    if (!Array.isArray(dates) || dates.length < 1 || dates.length > 14)
      throw new ToolError('dates must be a list of 1 to 14 days')
    const durationMin = input.durationMin
    if (
      typeof durationMin !== 'number' ||
      !Number.isInteger(durationMin) ||
      durationMin < 5 ||
      durationMin > 480
    )
      throw new ToolError('durationMin must be a whole number of minutes, 5 to 480')
    const impacts = suggestSlots(
      week,
      {
        dates: dates.map((d, i) => date(d, `dates[${i}]`)),
        durationMin,
        ...(input.from !== undefined ? { from: time(input.from, 'from') } : {}),
        ...(input.to !== undefined ? { to: time(input.to, 'to') } : {}),
      },
      options,
    )
    return { suggestions: impacts.map(toShareableSlot), mayBook: false } as unknown as Json
  }
  if (name === 'focus_window') {
    const w = focusWindow(week, date(input.date, 'date'), options)
    return { ...w, mayBook: false } as unknown as Json
  }
  throw new RangeError(`unknown tool: ${name}`)
}

const reply = (id: unknown, result: Json) => JSON.stringify({ jsonrpc: '2.0', id, result })
const fail = (id: unknown, code: number, message: string) =>
  JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } })

/** One incoming line in, the line to send back out (`null` when nothing is to be sent). Never throws. */
export function handleLine(line: string, ctx: ServerContext): string | null {
  let message: Request
  try {
    const parsed: unknown = JSON.parse(line)
    if (!isObject(parsed)) return fail(null, -32600, 'Invalid request')
    message = parsed
  } catch {
    return fail(null, -32700, 'Parse error')
  }
  const { id, method, params } = message
  const isNotification = id === undefined
  if (message.jsonrpc !== '2.0' || typeof method !== 'string') {
    return isNotification ? null : fail(id, -32600, 'Invalid request')
  }
  if (isNotification) return null // notifications/initialized, cancellations: nothing to answer

  try {
    if (method === 'initialize') {
      const asked = isObject(params) ? params.protocolVersion : undefined
      const version = (SUPPORTED_PROTOCOLS as readonly unknown[]).includes(asked)
        ? (asked as string)
        : SUPPORTED_PROTOCOLS[0]
      return reply(id, {
        protocolVersion: version,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: SERVER_NAME, title: 'Lyra', version: SERVER_VERSION },
        instructions: INSTRUCTIONS,
      })
    }
    if (method === 'ping') return reply(id, {})
    if (method === 'tools/list') return reply(id, { tools: TOOLS as unknown as Json })
    if (method === 'tools/call') {
      const p = isObject(params) ? params : {}
      const name = typeof p.name === 'string' ? p.name : ''
      if (!TOOLS.some(t => t.name === name)) return fail(id, -32602, `Unknown tool: ${name || '(none)'}`)
      try {
        const out = runTool(name, p.arguments, ctx)
        return reply(id, {
          content: [{ type: 'text', text: JSON.stringify(out) }],
          structuredContent: out,
          isError: false,
        })
      } catch (e) {
        if (e instanceof ToolError)
          return reply(id, { content: [{ type: 'text', text: e.message }], isError: true })
        throw e
      }
    }
    return fail(id, -32601, `Method not found: ${method}`)
  } catch {
    // Never echo an internal error: it could carry something from the calendar.
    return fail(id, -32603, 'Internal error')
  }
}
