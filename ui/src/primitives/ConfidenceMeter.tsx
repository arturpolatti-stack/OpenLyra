import type { CSSProperties } from 'react'
import type { Confidence } from '@engine/rulesEngine'
import './ConfidenceMeter.css'

const LEVEL: Record<Confidence, number> = { low: 1, medium: 2, high: 3 }
const WORDS: Record<Confidence, string> = {
  low: 'Lyra is unsure',
  medium: 'Fairly sure',
  high: 'Sure',
}

/** Three bars and a few words for the engine's confidence, without a number that implies false precision. */
export function ConfidenceMeter({ confidence }: { confidence: Confidence }) {
  const level = LEVEL[confidence]
  return (
    <span className="ly-conf" role="img" aria-label={`Confidence: ${confidence}`}>
      <span className="ly-conf__bars" aria-hidden="true">
        {[1, 2, 3].map(i => (
          <i key={i} data-on={i <= level || undefined} style={{ '--k': i } as CSSProperties} />
        ))}
      </span>
      <span aria-hidden="true">{WORDS[confidence]}</span>
    </span>
  )
}
