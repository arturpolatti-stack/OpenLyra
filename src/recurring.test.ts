import { beforeEach, describe, expect, it } from 'vitest'
import { createMemoryStorage, recurringProblems, setStorage, type CalendarEvent } from './index'

const MONDAY = Date.parse('2026-11-30T00:00:00Z')
const at = (week: number, day: number) =>
  new Date(MONDAY + (week * 7 + day) * 86_400_000).toISOString().slice(0, 10)

const weekly = (
  title: string,
  day: number,
  startTime: string,
  endTime: string,
  extra: Partial<CalendarEvent> = {},
  weeks = [0, 1, 2, 3, 4, 5],
): CalendarEvent[] =>
  weeks.map(week => ({
    id: `${title}-${day}-${week}`,
    title,
    date: at(week, day),
    startTime,
    endTime,
    location: null,
    attendees: ['me@co.com', 'a@co.com', 'b@co.com'],
    isOrganizer: true,
    ...extra,
  }))
const theirs = { isOrganizer: false }
const clash = [
  ...weekly('Client call', 1, '10:00', '11:00', theirs),
  ...weekly('Copy review', 1, '10:30', '11:30'),
]

beforeEach(() => setStorage(createMemoryStorage()))

describe('recurringProblems', () => {
  it('finds the clash of every Tuesday, and the one change that would have ended it', () => {
    const [problem, ...others] = recurringProblems(clash)
    expect(others).toEqual([])
    expect(problem).toMatchObject({
      weekday: 2,
      of: 6,
      flag: { kind: 'double_booking' },
      fix: {
        kind: 'move',
        series: { title: 'Copy review', weeks: 6 },
        replay: { settled: 6, of: 6, clashes: 0 },
      },
      held: [],
    })
    expect(problem.dates).toHaveLength(6)
    expect(problem.causes.map(c => c.title).sort()).toEqual(['Client call', 'Copy review'])
  })

  it('does not ask other people for what the person can do alone', () => {
    const [{ fix, alternatives }] = recurringProblems(clash)
    expect([fix!, ...alternatives].map(f => f.kind)).not.toContain('ask')
  })

  it('counts the weeks in which the new time would not have worked', () => {
    // Between the client call and 14:00 there is room, except in the week of the site visit.
    const events = [...clash, ...weekly('Site visit', 1, '11:00', '14:00', theirs, [2])]
    const [{ fix }] = recurringProblems(events, {
      rules: { dayStart: '10:00', dayEnd: '14:00', workDays: [2] },
    })
    expect(fix).toMatchObject({ kind: 'move', replay: { settled: 5, of: 6, clashes: 1 } })
  })

  it('tells a day with too many regular events from one with something different each time', () => {
    const packed = ['09:00', '10:30', '12:00', '13:30', '15:00', '16:30'].flatMap((start, i) =>
      weekly(`Account ${i}`, 0, start, `${Number(start.slice(0, 2)) + 1}${start.slice(2)}`, theirs),
    )
    const [full] = recurringProblems(packed)
    expect(full.regulars).toHaveLength(6)
    const varied = [0, 1, 2, 3].flatMap(week => [
      ...weekly(`Visit ${week}`, 4, `1${week}:00`, `1${week + 1}:00`, theirs, [week]),
      ...weekly(`Talk ${week}`, 4, `1${week}:30`, `1${week + 1}:30`, {}, [week]),
    ])
    const [different] = recurringProblems(varied)
    expect(different).toMatchObject({ fix: null, causes: [], regulars: [] })
  })

  it('follows a series by its id through a new title, and leaves out an occurrence moved by hand', () => {
    const renamed = clash.map((e, i) =>
      e.title === 'Copy review' ? { ...e, seriesId: 's1', title: `Copy review #${i}` } : e,
    )
    renamed[7] = { ...renamed[7], startTime: '15:00', endTime: '16:00' }
    const [problem] = recurringProblems(renamed)
    expect(problem.dates).toHaveLength(5)
    expect(problem.fix).toMatchObject({ kind: 'move', series: { id: 's1', weeks: 5 } })
  })

  it('leaves a series the person wants left, and says so', () => {
    const [{ fix }] = recurringProblems(clash)
    const [again] = recurringProblems(clash, { keep: [fix!.series.id] })
    expect(again.fix?.kind).toBe('ask')
    const [neither] = recurringProblems(clash, { keep: again.causes.map(c => c.id) })
    expect(neither.fix).toBeNull()
    expect(neither.held.map(h => h.why)).toEqual(['kept', 'kept'])
  })

  it('never offers to change an appointment', () => {
    const events = [
      ...weekly('Dermatologist', 3, '10:00', '11:00', { attendees: [] }),
      ...weekly('Vendor call', 3, '10:00', '11:00', theirs),
    ]
    for (const { fix, alternatives } of recurringProblems(events))
      for (const f of [fix, ...alternatives]) expect(f?.series.title).not.toBe('Dermatologist')
  })

  it('is silent with too little to go on, and with options it cannot use', () => {
    expect(recurringProblems(clash.filter(e => e.date < at(2, 0)))).toEqual([])
    expect(recurringProblems([])).toEqual([])
    expect(recurringProblems(clash, { minWeeks: 1 })).toEqual([])
    expect(recurringProblems(clash, { stepMin: 0 })).toEqual([])
    expect(recurringProblems([{ ...clash[0], date: 'soon' }, null as never])).toEqual([])
  })

  it('gives the same answer whatever order the events come in', () => {
    const pick = (events: CalendarEvent[]) =>
      recurringProblems(events).map(p => [p.id, p.fix?.series.id, p.fix?.to])
    expect(pick([...clash].reverse())).toEqual(pick(clash))
  })
})
