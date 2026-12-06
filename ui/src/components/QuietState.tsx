import { motion, useReducedMotion } from 'framer-motion'

export interface QuietStateProps {
  title?: string
  body?: string
}

/**
 * Saying nothing is a feature. When no risk survives triage, Lyra says so
 * plainly and gets out of the way.
 */
export function QuietState({
  title = 'Nothing to fix this week.',
  body = 'No day breaks and no focus block is at risk. Lyra will speak up if that changes.',
}: QuietStateProps) {
  const reduce = useReducedMotion()
  return (
    <section className="ly-quiet" aria-label="Quiet week">
      <motion.span
        className="ly-quiet__pulse"
        aria-hidden="true"
        animate={reduce ? undefined : { scale: [1, 1.35, 1], opacity: [0.9, 0.35, 0.9] }}
        transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
      />
      <h2 className="ly-quiet__title">{title}</h2>
      <p className="ly-quiet__body">{body}</p>
    </section>
  )
}
