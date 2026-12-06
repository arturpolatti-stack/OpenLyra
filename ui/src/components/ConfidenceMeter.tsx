import type { Confidence } from '@engine/rulesEngine'

const LEVEL: Record<Confidence, number> = { low: 1, medium: 2, high: 3 }

/** Three bars. The engine's confidence, shown without a number that implies false precision. */
export function ConfidenceMeter({ confidence }: { confidence: Confidence }) {
  const level = LEVEL[confidence]
  return (
    <span className="ly-confidence" role="img" aria-label={`Confidence: ${confidence}`}>
      {[1, 2, 3].map(i => (
        <span key={i} className="ly-confidence__bar" data-on={i <= level || undefined} />
      ))}
      <span className="ly-confidence__label" aria-hidden="true">{confidence}</span>
    </span>
  )
}
