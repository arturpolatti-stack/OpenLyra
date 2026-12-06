// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { findKeyword, hasKeyword, hasWholeWord } from './textMatch'
import { isFocusBlock, isLifeEvent, isMeeting, isStakesEvent, isFreeBlock } from './eventPredicates'
import type { CalendarEvent } from './types'

const ev = (title: string): CalendarEvent => ({
  id: 'e',
  title,
  date: '2026-05-19',
  startTime: '09:00',
  endTime: '10:00',
  location: null,
  attendees: [],
})

describe('hasKeyword (matches at the start of a word)', () => {
  it('matches the keyword, its plural and longer forms', () => {
    expect(hasKeyword('team sync', ['sync'])).toBe(true)
    expect(hasKeyword('weekly syncs', ['sync'])).toBe(true)
    expect(hasKeyword('morning runs', ['morning'])).toBe(true)
  })

  it('requires a whole word for keywords of three letters or fewer', () => {
    expect(hasKeyword('run club', ['run'])).toBe(true)
    expect(hasKeyword('5k run!', ['run'])).toBe(true)
    expect(hasKeyword('runbook walkthrough', ['run'])).toBe(false)
    expect(hasKeyword('ceo offsite', ['ceo'])).toBe(true)
    expect(hasKeyword('ceos forum', ['ceo'])).toBe(false)
  })

  it('does not match inside another word', () => {
    expect(hasKeyword('async design', ['sync'])).toBe(false)
    expect(hasKeyword('factory tour', ['cto'])).toBe(false)
    expect(hasKeyword('prune the backlog', ['run'])).toBe(false)
  })

  it('treats accented letters as letters', () => {
    expect(hasKeyword('reunião geral', ['reunião'])).toBe(true)
    expect(hasKeyword('áreunião', ['reunião'])).toBe(false)
  })

  it('handles keywords with punctuation', () => {
    expect(hasKeyword('1:1 with ana', ['1:1'])).toBe(true)
    expect(hasKeyword('check-in', ['check-in'])).toBe(true)
  })

  it('findKeyword returns the first keyword in list order', () => {
    expect(findKeyword('board pitch', ['pitch', 'board'])).toBe('pitch')
    expect(findKeyword('lunch', ['pitch'])).toBeNull()
  })
})

describe('hasWholeWord', () => {
  it('requires a complete word', () => {
    expect(hasWholeWord('free time', ['free'])).toBe(true)
    expect(hasWholeWord('freelance project', ['free'])).toBe(false)
  })
})

describe('event predicates use word-start matching', () => {
  it('no longer treats words that merely contain a keyword as that kind of event', () => {
    expect(isStakesEvent(ev('Factory tour'))).toBe(false)
    expect(isMeeting(ev('Async design'))).toBe(false)
    expect(isLifeEvent(ev('Prune the backlog'))).toBe(false)
    expect(isFreeBlock(ev('Freelance project'))).toBe(false)
  })

  it('still recognises the real thing, including plurals', () => {
    expect(isStakesEvent(ev('CEO review'))).toBe(true)
    expect(isMeeting(ev('Design syncs'))).toBe(true)
    expect(isLifeEvent(ev('Running'))).toBe(true)
    expect(isFreeBlock(ev('Free'))).toBe(true)
    expect(isFocusBlock(ev('Focus time'))).toBe(true)
  })
})
