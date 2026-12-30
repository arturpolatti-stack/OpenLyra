/**
 * Keyword matching for event titles.
 *
 * A keyword matches only where a word starts, so "sync" matches "Sync" and
 * "Syncs" but not "Async design", and "cto" no longer matches "Factory tour".
 * Keywords of three letters or fewer ("run", "ceo", "gym") must be a whole
 * word, so "run" does not match "Runbook". Matching is Unicode-aware (accented letters count as letters) and avoids
 * regex lookbehind, which older iOS WebViews do not support.
 *
 * Accents are ignored on both sides, so "reuniao" matches "reunião": calendars are
 * typed on phone keyboards, and people drop diacritics.
 *
 * Callers pass lowercased text.
 */

import { memo } from './memo'

const cache = new Map<string, RegExp>()
const finders = new WeakMap<readonly string[], (folded: string) => string | null>()
const wholeCache = new Map<string, RegExp>()

/** Strips combining marks: "reunião" → "reuniao". */
export const foldAccents = memo((s: string): string => s.normalize('NFD').replace(/\p{M}/gu, ''))

const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const MAX_WHOLE_WORD_LENGTH = 3
const START = '(?:^|[^\\p{L}\\p{N}])'
const END = '(?:$|[^\\p{L}\\p{N}])'

function wordStart(keyword: string): RegExp {
  let re = cache.get(keyword)
  if (!re) {
    const end = keyword.length <= MAX_WHOLE_WORD_LENGTH ? END : ''
    re = new RegExp(`${START}${escapeRegExp(foldAccents(keyword))}${end}`, 'u')
    cache.set(keyword, re)
  }
  return re
}

function wholeWord(word: string): RegExp {
  let re = wholeCache.get(word)
  if (!re) {
    re = new RegExp(`${START}${escapeRegExp(foldAccents(word))}${END}`, 'u')
    wholeCache.set(word, re)
  }
  return re
}

/** First keyword of the list (in list order) found at a word start, or null. */
export function findKeyword(text: string, keywords: readonly string[]): string | null {
  let find = finders.get(keywords)
  if (!find) {
    find = memo(folded => keywords.find(k => wordStart(k).test(folded)) ?? null)
    finders.set(keywords, find)
  }
  return find(foldAccents(text))
}

export function hasKeyword(text: string, keywords: readonly string[]): boolean {
  return findKeyword(text, keywords) !== null
}

/** True when `word` appears as a complete word (not just a prefix of one). */
export function hasWholeWord(text: string, words: readonly string[]): boolean {
  const folded = foldAccents(text)
  return words.some(w => wholeWord(w).test(folded))
}
