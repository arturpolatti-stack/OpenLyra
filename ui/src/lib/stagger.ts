import type { CSSProperties } from 'react'

/**
 * Staggered entrance, as in the prototype: each [data-s] element rises in
 * 55ms after the previous one. Spread the result onto the element.
 */
export function stagger(i: number): { 'data-s': true; style: CSSProperties } {
  return { 'data-s': true, style: { '--i': i } as CSSProperties }
}
