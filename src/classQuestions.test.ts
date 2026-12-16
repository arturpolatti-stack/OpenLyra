// @vitest-environment node
import { describe, expect, it } from 'vitest'
import {
  answerClassQuestion,
  classQuestions,
  DEFAULT_MAX_QUESTIONS,
  describeClassQuestion,
  resetSkippedClassQuestions,
  skipClassQuestion,
} from './classQuestions'
import { classifyEvent } from './eventInference'
import { PT_BR_COPY, type Copy } from './copy'
import { resetCorrections } from './corrections'
import { toShareable } from './whatIfShare'
import { compareSlots } from './whatIf'
import type { CalendarEvent } from './types'

const TUE = '2026-06-02'
const WED = '2026-06-03'
const THU = '2026-06-04'

const ev = (
  id: string,
  title: string,
  date: string,
  s: string,
  e: string,
  extra: Partial<CalendarEvent> = {},
): CalendarEvent => ({
  id,
  title,
  date,
  startTime: s,
  endTime: e,
  location: null,
  attendees: ['me@example.com'],
  ...extra,
})

// Titles the classifier says nothing about: no keyword, nothing in the circumstances.
const ZORB = (id: string, date = TUE) => ev(id, 'Zorbing plan', date, '15:00', '15:45')

describe('which events Lyra asks about', () => {
  it('the premise: these titles are ones the classifier stays silent about', () => {
    expect(classifyEvent(ZORB('a'))).toBeNull()
    expect(classifyEvent(ev('b', 'Quokka hour', TUE, '15:00', '15:45'))).toBeNull()
  })

  it('asks about an event it cannot classify, with its title, time and the engine’s classes', () => {
    const [q, ...rest] = classQuestions([ZORB('a')])
    expect(rest).toEqual([])
    expect(q).toMatchObject({
      title: 'Zorbing plan',
      eventIds: ['a'],
      count: 1,
      date: TUE,
      startTime: '15:00',
      endTime: '15:45',
    })
    expect(q.options).toEqual([
      'deep-work',
      'collaborative',
      'high-stakes',
      'administrative',
      'social',
      'personal',
      'travel',
      'recovery',
    ])
  })

  it('does not ask about what it can already classify', () => {
    const week = [
      ev('a', 'Flight to NYC', TUE, '08:00', '16:00'),
      ev('b', 'Board meeting', WED, '10:00', '11:00'),
    ]
    expect(classQuestions(week)).toEqual([])
  })

  it('asks once per title however many times it appears, and says how many', () => {
    const week = [ZORB('a', TUE), ZORB('b', THU), ZORB('c', WED)]
    const qs = classQuestions(week)
    expect(qs).toHaveLength(1)
    expect(qs[0]).toMatchObject({ count: 3, date: TUE })
    expect(qs[0].eventIds.sort()).toEqual(['a', 'b', 'c'])
  })

  it('treats the same title in a different case as the same title', () => {
    const qs = classQuestions([ZORB('a'), ev('b', 'ZORBING PLAN', WED, '15:00', '15:45')])
    expect(qs).toHaveLength(1)
    expect(qs[0].count).toBe(2)
  })

  it('never asks about all-day events, declined events, free or busy blocks, or empty titles', () => {
    const week = [
      ev('a', 'Quokka day', TUE, '00:00', '23:59', { isAllDay: true }),
      ev('b', 'Zorbing plan', TUE, '15:00', '15:45', { selfResponseStatus: 'declined' }),
      ev('c', 'Free', TUE, '10:00', '11:00'),
      ev('d', '   ', TUE, '12:00', '12:45'),
    ]
    expect(classQuestions(week)).toEqual([])
  })

  it('asks at most three by default, the ones that repeat first, then the longest', () => {
    const week = [
      ev('a1', 'Quokka hour', TUE, '15:00', '15:45'),
      ev('a2', 'Quokka hour', WED, '15:00', '15:45'),
      ev('b', 'Wombat session', TUE, '09:30', '12:30'),
      ev('c', 'Numbat chat', TUE, '13:00', '13:45'),
      ev('d', 'Dingo thing', TUE, '17:00', '17:45'),
      ev('e', 'Echidna visit', TUE, '18:00', '19:30'),
    ]
    const qs = classQuestions(week)
    expect(DEFAULT_MAX_QUESTIONS).toBe(3)
    expect(qs.map(q => q.title)).toEqual(['Quokka hour', 'Wombat session', 'Echidna visit'])
    expect(classQuestions(week, { max: 1 }).map(q => q.title)).toEqual(['Quokka hour'])
    expect(classQuestions(week, { max: 0 })).toEqual([])
    expect(classQuestions(week, { max: 10 })).toHaveLength(5)
  })

  it('does not depend on the order the events arrive in', () => {
    const week = [
      ev('a', 'Quokka hour', TUE, '15:00', '15:45'),
      ev('b', 'Wombat session', WED, '09:30', '10:15'),
      ev('c', 'Numbat chat', THU, '13:00', '13:45'),
    ]
    expect(classQuestions([...week].reverse())).toEqual(classQuestions(week))
  })

  it('ignores events that are not valid events instead of throwing', () => {
    const week = [null, { id: 3 }, ZORB('a')] as unknown as CalendarEvent[]
    expect(classQuestions(week).map(q => q.title)).toEqual(['Zorbing plan'])
  })
})

describe('the person answers', () => {
  it('an answer classifies that title from then on, and Lyra stops asking', () => {
    const week = [ZORB('a', TUE), ZORB('b', THU)]
    const [q] = classQuestions(week)
    answerClassQuestion(q, 'social')
    expect(classQuestions(week)).toEqual([])
    expect(classifyEvent(ZORB('a'))?.class).toBe('social')
    expect(classifyEvent(ZORB('z', WED))?.class).toBe('social') // another event with the same title
  })

  it('the answer is the person’s correction, so it carries to other titles that share a word', () => {
    const asked = (title: string, id: string) => classQuestions([ev(id, title, TUE, '15:00', '15:45')])[0]
    answerClassQuestion(asked('Zorbing plan', 'a'), 'social')
    // one corrected title is not enough to teach a word
    expect(classQuestions([ev('x', 'Zorbing club', TUE, '15:00', '15:45')])).toHaveLength(1)
    answerClassQuestion(asked('Zorbing day', 'b'), 'social')
    // two corrected titles share "zorbing": a third is classified, so it is not asked
    expect(classQuestions([ev('c', 'Zorbing weekend', TUE, '15:00', '15:45')])).toEqual([])
    expect(classifyEvent(ev('c', 'Zorbing weekend', TUE, '15:00', '15:45'))?.class).toBe('social')
  })

  it('an answer outside the engine’s classes is ignored', () => {
    const [q] = classQuestions([ZORB('a')])
    answerClassQuestion(q, 'fitness' as never)
    expect(classQuestions([ZORB('a')])).toHaveLength(1)
  })

  it('skipping stops the question for that title only', () => {
    const week = [ZORB('a'), ev('b', 'Quokka hour', WED, '15:00', '15:45')]
    const [first] = classQuestions(week)
    skipClassQuestion(first)
    expect(classQuestions(week).map(q => q.title)).not.toContain(first.title)
    expect(classQuestions(week)).toHaveLength(1)
    expect(classifyEvent(ZORB('a'))).toBeNull() // skipping does not classify anything
  })

  it('skipped titles can be asked about again on request, and answers are not touched by it', () => {
    const week = [ZORB('a'), ev('b', 'Quokka hour', WED, '15:00', '15:45')]
    const qs = classQuestions(week)
    answerClassQuestion(
      qs.find(q => q.title === 'Quokka hour')!,
      'personal',
    )
    skipClassQuestion(qs.find(q => q.title === 'Zorbing plan')!)
    expect(classQuestions(week)).toEqual([])
    resetSkippedClassQuestions()
    expect(classQuestions(week).map(q => q.title)).toEqual(['Zorbing plan'])
    expect(classifyEvent(ev('b', 'Quokka hour', WED, '15:00', '15:45'))?.class).toBe('personal')
  })

  it('forgetting the corrections brings the question back', () => {
    const [q] = classQuestions([ZORB('a')])
    answerClassQuestion(q, 'travel')
    expect(classQuestions([ZORB('a')])).toEqual([])
    resetCorrections()
    expect(classQuestions([ZORB('a')])).toHaveLength(1)
  })

  it('a skip never reaches the shareable view, and nothing here books or moves anything', () => {
    const week = [ZORB('a')]
    skipClassQuestion(classQuestions(week)[0])
    const shared = JSON.stringify(
      toShareable(compareSlots(week, [{ date: WED, startTime: '10:00', endTime: '10:30' }])),
    )
    expect(shared).not.toContain('Zorbing')
    expect(shared).toContain('"mayBook":false')
  })
})

describe('the question in words', () => {
  it('says what it is asking, when, and offers the classes by their own labels', () => {
    const q = classQuestions([ZORB('a', TUE), ZORB('b', THU)])[0]
    const text = describeClassQuestion(q)
    expect(text.prompt).toBe('What kind of event is “Zorbing plan”?')
    expect(text.context).toBe('Tuesday 15:00–15:45, and 1 more this week')
    expect(text.skipLabel).toBe('None of these')
    expect(text.options.map(o => o.class)).toEqual([...q.options])
    expect(text.options.every(o => o.label.length > 0)).toBe(true)
  })

  it('a single event has no "more this week"', () => {
    expect(describeClassQuestion(classQuestions([ZORB('a')])[0]).context).toBe('Tuesday 15:00–15:45')
  })

  it('speaks Portuguese with the Portuguese catalog', () => {
    const text = describeClassQuestion(classQuestions([ZORB('a', TUE), ZORB('b', THU)])[0], PT_BR_COPY)
    expect(text.prompt).toBe('Que tipo de evento é “Zorbing plan”?')
    expect(text.context).toContain('e mais 1 nesta semana')
    expect(text.skipLabel).toBe('Nenhum destes')
  })

  it('a catalog without the wording gets English', () => {
    const bare: Copy = { ...PT_BR_COPY, classQuestions: undefined }
    const text = describeClassQuestion(classQuestions([ZORB('a')])[0], bare)
    expect(text.prompt).toBe('What kind of event is “Zorbing plan”?')
  })
})
