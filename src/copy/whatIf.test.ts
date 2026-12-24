import { describe, expect, it } from 'vitest'
import { EN_WHAT_IF_COPY, PT_BR_WHAT_IF_COPY } from './whatIf'

type Leaf = string | ((...a: string[]) => string)
type Tree = { [k: string]: Leaf | Tree }

const ARGS = ['ARG1', 'ARG2', 'ARG3']

/** Every sentence of a locale, rendered with marker arguments, by its path. */
function render(tree: Tree, path = ''): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(tree)) {
    const at = path ? `${path}.${key}` : key
    if (typeof value === 'string') out[at] = value
    else if (typeof value === 'function') out[at] = value(...ARGS)
    else Object.assign(out, render(value, at))
  }
  return out
}

const en = render(EN_WHAT_IF_COPY as unknown as Tree)
const pt = render(PT_BR_WHAT_IF_COPY as unknown as Tree)
const used = (s: string) => ARGS.filter(a => s.includes(a))

describe('what-if wording, English and Brazilian Portuguese', () => {
  it('has the same sentences in both languages', () => {
    expect(Object.keys(pt).sort()).toEqual(Object.keys(en).sort())
  })

  it('never leaves a sentence empty', () => {
    for (const [path, text] of [...Object.entries(en), ...Object.entries(pt)]) {
      expect(text.trim().length, path).toBeGreaterThan(0)
    }
  })

  it('puts the same facts into each sentence: no number or title is lost in translation', () => {
    for (const path of Object.keys(en)) expect(used(pt[path]), path).toEqual(used(en[path]))
  })

  it('is really translated, not copied', () => {
    const same = Object.keys(en).filter(p => en[p] === pt[p] && !p.startsWith('slot'))
    expect(same).toEqual([])
  })

  it('writes Portuguese as Portuguese', () => {
    expect(pt['status.clean']).toBe('Cabe')
    expect(pt['reasons.nonWorkDay']).toContain('não trabalha')
    expect(pt['comparison.none']).toMatch(/^Nenhum/)
  })
})
