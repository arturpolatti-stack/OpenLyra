// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { handleLine, SERVER_NAME, type ServerContext } from './server'
import type { CalendarEvent } from '../types'

const SECRET_TITLES = ['SECRET-board-prep', 'SECRET-therapy', 'SECRET-layoffs']
const SECRET_PEOPLE = ['ana.secret@example.com', 'bruno.secret@example.com']

const ev = (
  id: string,
  title: string,
  s: string,
  e: string,
  extra: Partial<CalendarEvent> = {},
): CalendarEvent => ({
  id,
  title,
  date: '2026-06-04', // a Thursday
  startTime: s,
  endTime: e,
  location: 'SECRET-room-12',
  attendees: SECRET_PEOPLE,
  selfResponseStatus: 'accepted',
  ...extra,
})

const week = (): CalendarEvent[] => [
  ev('a', SECRET_TITLES[0], '09:00', '11:30'),
  ev('b', SECRET_TITLES[1], '12:00', '14:00'),
  ev('c', SECRET_TITLES[2], '16:00', '17:00', { attendees: ['me'] }),
]

const ctx = (events: CalendarEvent[] = week(), rules?: unknown): ServerContext => ({
  loadWeek: () => events,
  loadRules: rules === undefined ? undefined : () => rules,
})

const send = (method: string, params?: unknown, c: ServerContext = ctx(), id: number | string = 1) =>
  JSON.parse(handleLine(JSON.stringify({ jsonrpc: '2.0', id, method, params }), c) as string)
const call = (name: string, args: unknown, c: ServerContext = ctx()) =>
  send('tools/call', { name, arguments: args }, c)

describe('the protocol', () => {
  it('initialises and echoes a protocol version it speaks', () => {
    const r = send('initialize', {
      protocolVersion: '2025-03-26',
      capabilities: {},
      clientInfo: { name: 't', version: '1' },
    })
    expect(r.result.protocolVersion).toBe('2025-03-26')
    expect(r.result.serverInfo.name).toBe(SERVER_NAME)
    expect(r.result.capabilities.tools).toBeDefined()
    expect(r.result.instructions).toMatch(/never tells you what is in the calendar/)
  })

  it('offers its own newest version when the client asks for one it does not know', () => {
    expect(send('initialize', { protocolVersion: '1999-01-01' }).result.protocolVersion).toBe('2025-06-18')
    expect(send('initialize').result.protocolVersion).toBe('2025-06-18')
  })

  it('lists three read-only tools with schemas', () => {
    const { tools } = send('tools/list').result
    expect(tools.map((t: { name: string }) => t.name)).toEqual([
      'check_slots',
      'suggest_slots',
      'focus_window',
    ])
    for (const t of tools) {
      expect(t.annotations.readOnlyHint).toBe(true)
      expect(t.annotations.destructiveHint).toBe(false)
      expect(t.inputSchema.type).toBe('object')
    }
  })

  it('answers ping, stays silent on notifications, and reports bad input as JSON-RPC errors', () => {
    expect(send('ping').result).toEqual({})
    expect(
      handleLine(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }), ctx()),
    ).toBeNull()
    expect(JSON.parse(handleLine('{not json', ctx()) as string).error.code).toBe(-32700)
    expect(JSON.parse(handleLine('[1,2]', ctx()) as string).error.code).toBe(-32600)
    expect(
      JSON.parse(handleLine('{"jsonrpc":"1.0","id":3,"method":"ping"}', ctx()) as string).error.code,
    ).toBe(-32600)
    expect(send('resources/list').error.code).toBe(-32601)
    expect(send('tools/call', { name: 'book_meeting', arguments: {} }).error.code).toBe(-32602)
  })

  it('echoes the request id, whatever its type', () => {
    expect(send('ping', undefined, ctx(), 'abc-1').id).toBe('abc-1')
  })
})

describe('the tools', () => {
  it('check_slots: a time that splits the only two-hour stretch costs, an empty one is free, and the best is the free one', () => {
    const r = call('check_slots', {
      slots: [
        { date: '2026-06-04', startTime: '14:00', endTime: '15:00' },
        { date: '2026-06-05', startTime: '10:00', endTime: '11:00' },
        { date: '2026-06-04', startTime: '16:30', endTime: '17:30' },
      ],
    })
    expect(r.result.isError).toBe(false)
    const out = r.result.structuredContent
    expect(out.mayBook).toBe(false)
    expect(out.best).toMatchObject({ date: '2026-06-05', status: 'free' })
    const byTime = Object.fromEntries(
      out.slots.map((s: { date: string; startTime: string; status: string }) => [
        `${s.date} ${s.startTime}`,
        s.status,
      ]),
    )
    expect(byTime['2026-06-05 10:00']).toBe('free')
    expect(byTime['2026-06-04 16:30']).toBe('costs') // over a solo appointment: movable, so a cost, not a block
    expect(byTime['2026-06-04 14:00']).toBe('costs')
    expect(
      out.slots.find((s: { startTime: string; date: string }) => s.startTime === '14:00').focusLostMin,
    ).toBeGreaterThan(0)
  })

  it('suggest_slots: clean times only, not overlapping, and never more than three', () => {
    const r = call('suggest_slots', { dates: ['2026-06-04', '2026-06-05'], durationMin: 60 })
    const { suggestions, mayBook } = r.result.structuredContent
    expect(mayBook).toBe(false)
    expect(suggestions.length).toBeGreaterThan(0)
    expect(suggestions.length).toBeLessThanOrEqual(3)
    for (const s of suggestions) expect(s.status).toBe('free')
  })

  it('suggest_slots: an empty list is a valid answer', () => {
    const full = [ev('all', 'SECRET-offsite', '00:00', '24:00', { isAllDay: true, eventType: 'outOfOffice' })]
    const r = call('suggest_slots', { dates: ['2026-06-04'], durationMin: 60 }, ctx(full))
    expect(r.result.structuredContent.suggestions).toEqual([])
  })

  it('focus_window: the longest stretch, the wish and whether it is kept', () => {
    const r = call('focus_window', { date: '2026-06-04' }, ctx(week(), { minFocusMin: 120 }))
    expect(r.result.structuredContent).toMatchObject({
      date: '2026-06-04',
      longestMin: 120,
      wantedMin: 120,
      kept: true,
      mayBook: false,
    })
    const cut = [...week(), ev('d', 'SECRET-sync', '14:00', '15:00')]
    expect(
      call('focus_window', { date: '2026-06-04' }, ctx(cut, { minFocusMin: 120 })).result.structuredContent
        .kept,
    ).toBe(false)
  })

  it("uses the person's rules file, with or without its envelope", () => {
    const rules = { minFocusMin: 180 }
    for (const file of [rules, { format: 'lyra-rules', version: 1, rules }, JSON.stringify(rules)]) {
      const r = call('focus_window', { date: '2026-06-04' }, ctx(week(), file))
      expect(r.result.structuredContent).toMatchObject({ wantedMin: 180, kept: false })
    }
  })

  it('reads an empty focusDays as every day', () => {
    const r = call('focus_window', { date: '2026-06-04' }, ctx(week(), { focusDays: [] }))
    expect(r.result.structuredContent.applies).toBe(true)
  })

  it('refuses to answer from a rules file it cannot use, and names the rule but not its value', () => {
    const slots = [{ date: '2026-06-05', startTime: '10:00', endTime: '11:00' }]
    const bad = [
      { minFocusMin: 180, workDays: 'SECRET-value' },
      { format: 'lyra-rules', version: 99, rules: {} },
      'not json',
      null,
    ]
    for (const file of bad) {
      const r = call('check_slots', { slots }, ctx(week(), file))
      expect(r.result.isError).toBe(true)
      expect(r.result.structuredContent).toBeUndefined()
      expect(JSON.stringify(r)).not.toContain('SECRET')
    }
    const named = call('check_slots', { slots }, ctx(week(), bad[0]))
    expect(named.result.content[0].text).toContain('workDays')
  })

  it('reads the week again on every call', () => {
    let events: CalendarEvent[] = []
    const live: ServerContext = { loadWeek: () => events }
    const input = { slots: [{ date: '2026-06-04', startTime: '10:00', endTime: '11:00' }] }
    expect(call('check_slots', input, live).result.structuredContent.best).not.toBeNull()
    events = [ev('x', 'SECRET', '09:00', '12:00', { eventType: 'outOfOffice', isAllDay: true })]
    expect(call('check_slots', input, live).result.structuredContent.slots[0].status).toBe('blocked')
  })
})

describe('bad arguments are a tool error the assistant can read, not a crash', () => {
  const bad: Array<[string, unknown]> = [
    ['check_slots', {}],
    ['check_slots', { slots: [] }],
    [
      'check_slots',
      {
        slots: Array.from({ length: 6 }, () => ({
          date: '2026-06-04',
          startTime: '10:00',
          endTime: '11:00',
        })),
      },
    ],
    ['check_slots', { slots: [{ date: '2026-13-45', startTime: '10:00', endTime: '11:00' }] }],
    ['check_slots', { slots: [{ date: '2026-06-04', startTime: '25:00', endTime: '26:00' }] }],
    ['check_slots', { slots: ['10:00'] }],
    ['suggest_slots', { dates: ['2026-06-04'], durationMin: 3 }],
    ['suggest_slots', { dates: ['2026-06-04'], durationMin: '60' }],
    ['suggest_slots', { dates: [], durationMin: 60 }],
    ['focus_window', { date: 'tomorrow' }],
    ['focus_window', null],
  ]
  it.each(bad)('%s %j', (name, args) => {
    const r = call(name, args)
    expect(r.error).toBeUndefined()
    expect(r.result.isError).toBe(true)
    expect(typeof r.result.content[0].text).toBe('string')
  })

  it('a broken week file is an internal error that carries nothing from the calendar', () => {
    const broken: ServerContext = {
      loadWeek: () => {
        throw new Error('SECRET-path /home/ana/calendar.json')
      },
    }
    const r = call('focus_window', { date: '2026-06-04' }, broken)
    expect(r.error.code).toBe(-32603)
    expect(JSON.stringify(r)).not.toContain('SECRET')
  })
})

describe('privacy: nothing from the calendar is ever in an answer', () => {
  it("no title, guest, place or id appears in any tool's output", () => {
    const outputs = [
      call('check_slots', {
        slots: [
          { date: '2026-06-04', startTime: '09:30', endTime: '10:30' },
          { date: '2026-06-04', startTime: '14:00', endTime: '15:00' },
          { date: '2026-06-05', startTime: '10:00', endTime: '11:00' },
        ],
      }),
      call('suggest_slots', { dates: ['2026-06-04', '2026-06-05'], durationMin: 45 }),
      call('focus_window', { date: '2026-06-04' }),
      send('tools/list'),
      send('initialize', { protocolVersion: '2025-06-18' }),
    ]
    const text = JSON.stringify(outputs)
    for (const secret of [...SECRET_TITLES, ...SECRET_PEOPLE, 'SECRET-room-12', 'SECRET'])
      expect(text).not.toContain(secret)
    for (const id of ['"a"', '"b"', '"c"']) expect(text).not.toContain(`"id":${id}`)
  })

  it('answers only with fields from an allow-list', () => {
    const slot = call('check_slots', {
      slots: [{ date: '2026-06-04', startTime: '14:00', endTime: '15:00' }],
    }).result.structuredContent.slots[0]
    expect(Object.keys(slot).sort()).toEqual(['date', 'endTime', 'focusLostMin', 'startTime', 'status'])
  })

  it('has no tool that writes anything', () => {
    const names = send('tools/list').result.tools.map((t: { name: string }) => t.name)
    expect(
      names.some((n: string) => /book|move|create|delete|update|send|accept|decline|write/.test(n)),
    ).toBe(false)
  })
})
