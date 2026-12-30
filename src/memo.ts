/**
 * Remembers the answers of a pure function of one string. Trying hundreds of versions of a week asks the
 * same question about the same titles and dates every time. Bounded: when full, it starts again.
 */
export function memo<T>(answer: (text: string) => T, max = 500): (text: string) => T {
  const known = new Map<string, T>()
  return text => {
    if (known.has(text)) return known.get(text) as T
    if (known.size >= max) known.clear()
    const value = answer(text)
    known.set(text, value)
    return value
  }
}
