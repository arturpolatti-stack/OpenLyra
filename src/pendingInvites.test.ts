// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { EN_COPY, PT_BR_COPY, type Copy } from './copy'
import { describeImpact } from './whatIfText'
import { isPendingInvite } from './eventPredicates'
import { compareSlots, whatIf } from './whatIf'
import { toShareable } from './whatIfShare'
import { analyzeWeek } from './rulesEngine'
import type { CalendarEvent } from './types'

const TUE = '2026-06-02'
const ev = (
  id: string,
  title: string,
  start: string,
  end: string,
  x: Partial<CalendarEvent> = {},
): CalendarEvent => ({
  id,
  title,
  date: TUE,
  startTime: start,
  endTime: end,
  isAllDay: false,
  location: null,
  attendees: ['me@example.com'],
  ...x,
})
const slot = (startTime: string, endTime: string) => ({ date: TUE, startTime, endTime })

describe('isPendingInvite', () => {
  it('counts isPending and needsAction, not tentative or accepted', () => {
    expect(isPendingInvite(ev('a', 'x', '10:00', '11:00', { isPending: true }))).toBe(true)
    expect(isPendingInvite(ev('a', 'x', '10:00', '11:00', { selfResponseStatus: 'needsAction' }))).toBe(true)
    expect(isPendingInvite(ev('a', 'x', '10:00', '11:00', { selfResponseStatus: 'tentative' }))).toBe(false)
    expect(isPendingInvite(ev('a', 'x', '10:00', '11:00', { selfResponseStatus: 'accepted' }))).toBe(false)
  })
})

describe('pending invites in whatIf', () => {
  const pending = ev('p', 'Roadmap sync', '10:00', '11:00', { selfResponseStatus: 'needsAction' })

  it('overlapping one is a soft cost: costly, movable, never blocked', () => {
    const i = whatIf([pending], slot('10:00', '10:30'))
    expect(i.verdict).toBe('costly')
    expect(i.conflicts).toEqual([expect.objectContaining({ id: 'p', movable: true, pending: true })])
  })

  it('a pending invite elsewhere does not take part in the rules', () => {
    const i = whatIf([pending], slot('14:00', '14:30'))
    expect(i.verdict).toBe('clean')
    expect(i.conflicts).toEqual([])
  })

  it('a tentative invite is real: it overlaps like a confirmed one', () => {
    const t = ev('t', 'Roadmap sync', '10:00', '11:00', { selfResponseStatus: 'tentative' })
    const i = whatIf([t], slot('10:00', '10:30'))
    expect(i.conflicts[0]?.pending).toBeUndefined()
  })

  it('compareSlots ranks the free slot above the one on a pending invite', () => {
    const c = compareSlots([pending], [slot('10:00', '10:30'), slot('14:00', '14:30')])
    expect(c.best?.slot.startTime).toBe('14:00')
  })

  it('says it in both languages and falls back to English on an old catalog', () => {
    const i = whatIf([pending], slot('10:00', '10:30'))
    expect(describeImpact(i, EN_COPY).reasons.join(' ')).toMatch(/not answered/)
    expect(describeImpact(i, PT_BR_COPY).reasons.join(' ')).toMatch(/ainda não respondeu/)
    const old = {
      ...EN_COPY,
      whatIf: { ...EN_COPY.whatIf!, reasons: { ...EN_COPY.whatIf!.reasons, pendingOverlap: undefined } },
    } as Copy
    expect(describeImpact(i, old).reasons.join(' ')).toMatch(/not answered/)
  })

  it('the assistant view keeps no titles', () => {
    const shared = JSON.stringify(toShareable(compareSlots([pending], [slot('10:00', '10:30')])))
    expect(shared).not.toContain('Roadmap')
  })
})

describe('needsAction alone counts as pending in the week analysis', () => {
  it('gives the same week with isPending or with needsAction', () => {
    const base = [ev('a', 'Standup', '09:00', '09:30'), ev('b', 'Review', '09:30', '12:30')]
    const withFlag = [...base, ev('p', 'Big meeting', '12:30', '17:30', { isPending: true })]
    const withStatus = [
      ...base,
      ev('p', 'Big meeting', '12:30', '17:30', { selfResponseStatus: 'needsAction' }),
    ]
    expect(analyzeWeek(withStatus).insight).toEqual(analyzeWeek(withFlag).insight)
  })
})
