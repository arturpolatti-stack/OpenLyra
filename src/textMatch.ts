/**
 * Keyword matching for event titles.
 *
 * A keyword matches only where a word starts, so "sync" matches "Sync" and
 * "Syncs" but not "Async design", and "cto" no longer matches "Factory tour".
 * Matching is Unicode-aware (accented letters count as letters) and avoids
 * regex lookbehind, which older iOS WebViews do not support.
 *
 * Callers pass lowercased text.
 */

const cache = new Map<string, RegExp>()

const escapeRegExp = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

function wordStart(keyword: string): RegExp {
  let re = cache.get(keyword)
  if (!re) {
    re = new RegExp(`(?:^|[^\\p{L}\\p{N}])${escapeRegExp(keyword)}`, 'u')
    cache.set(keyword, re)
  }
  return re
}

/** First keyword of the list (in list order) found at a word start, or null. */
export function findKeyword(text: string, keywords: readonly string[]): string | null {
  return keywords.find(k => wordStart(k).test(text)) ?? null
}

export function hasKeyword(text: string, keywords: readonly string[]): boolean {
  return findKeyword(text, keywords) !== null
}

/** True when `word` appears as a complete word (not just a prefix of one). */
export function hasWholeWord(text: string, words: readonly string[]): boolean {
  return words.some(w =>
    new RegExp(`(?:^|[^\\p{L}\\p{N}])${escapeRegExp(w)}(?:$|[^\\p{L}\\p{N}])`, 'u').test(text),
  )
}
