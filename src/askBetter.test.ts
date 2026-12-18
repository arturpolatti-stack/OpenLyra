// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest'
import { EN_COPY, PT_BR_COPY } from './copy'
import { answerClassQuestion, classQuestions, describeClassQuestion } from './classQuestions'
import { createMemoryStorage, setStorage } from './storage'
import type { CalendarEvent } from './types'

const ev = (title: string, date: string, start = '10:00', end = '10:30'): CalendarEvent => ({
  id: `${title}-${date}`,
  title,
  date,
  startTime: start,
  endTime: end,
  isAllDay: false,
  location: null,
  attendees: ['me@example.com'],
})
const titles = () => classQuestions(week).map(q => q.title)
// Quokka sketch is longer, so on its own it would be asked first; the two Zorbing titles share a word.
const week = [
  ev('Quokka sketch', '2026-06-02', '09:00', '10:30'),
  ev('Zorbing ideas', '2026-06-03'),
  ev('Zorbing notes', '2026-06-04'),
]

beforeEach(() => setStorage(createMemoryStorage()))

describe('asking the question that settles the most', () => {
  it('the titles all tell Lyra nothing', () => {
    expect(titles().sort()).toEqual(['Quokka sketch', 'Zorbing ideas', 'Zorbing notes'])
  })

  it('a title that shares a word with another is asked before a longer one that stands alone', () => {
    const [first] = classQuestions(week)
    expect(first.title).toMatch(/^Zorbing/)
    expect(first.related).toHaveLength(1)
    expect(first.related?.[0]).toMatch(/^Zorbing/)
  })

  it('after one answer, the title with the same word is the next question', () => {
    const [first] = classQuestions(week)
    answerClassQuestion(first, 'social')
    const next = classQuestions(week)
    expect(next[0].title).toMatch(/^Zorbing/)
    expect(next[0].title).not.toBe(first.title)
  })

  it('after two answers the word is learned and nothing more is asked about it', () => {
    const first = classQuestions(week)[0]
    answerClassQuestion(first, 'social')
    answerClassQuestion(classQuestions(week)[0], 'social')
    expect(titles()).toEqual(['Quokka sketch'])
    expect(classQuestions([...week, ev('Zorbing party', '2026-06-05')]).map(q => q.title)).toEqual([
      'Quokka sketch',
    ])
  })

  it('a title with nothing in common is asked by size, as before', () => {
    const alone = [ev('Quokka sketch', '2026-06-02', '09:00', '10:30'), ev('Wombat chat', '2026-06-03')]
    expect(classQuestions(alone).map(q => q.title)).toEqual(['Quokka sketch', 'Wombat chat'])
    expect(classQuestions(alone)[0].related).toEqual([])
  })

  it('says which other title it helps with, in both languages, with an English fallback', () => {
    const q = classQuestions(week)[0]
    expect(describeClassQuestion(q, EN_COPY).hint).toMatch(/^Also helps with “Zorbing/)
    expect(describeClassQuestion(q, PT_BR_COPY).hint).toMatch(/^Também ajuda com “Zorbing/)
    const old = { ...EN_COPY, classQuestions: { ...EN_COPY.classQuestions!, related: undefined } }
    expect(describeClassQuestion(q, old).hint).toMatch(/^Also helps with/)
    const alone = classQuestions([ev('Quokka sketch', '2026-06-02')])[0]
    expect(describeClassQuestion(alone, EN_COPY).hint).toBe('')
  })

  it('a question stored without `related` (an older host) still reads', () => {
    const q = { ...classQuestions(week)[0] }
    delete q.related
    expect(describeClassQuestion(q, EN_COPY).hint).toBe('')
  })
})
