import type { Confidence } from '@engine/rulesEngine'

const LEVEL: Record<Confidence, number> = { low: 1, medium: 2, high: 3 }

/** Three bars for the engine's confidence, without a number that implies false precision. */
export function ConfidenceMeter({ confidence }: { confidence: Confidence }) {
  const level = LEVEL[confidence]
  return (
    <span className="ly-conf" role="img" aria-label={`Confidence: ${confidence}`}>
      {[1, 2, 3].map(i => (
        <i key={i} data-on={i <= level || undefined} style={{ '--k': i } as React.CSSProperties} />
      ))}
      <span aria-hidden="true">{confidence}</span>
    </span>
  )
}
