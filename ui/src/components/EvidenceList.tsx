import { useId, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { duration, ease } from '../tokens/tokens'

export interface EvidenceListProps {
  evidence: string[]
  /** How many facts show before the rest fold away. */
  visible?: number
}

/** The facts behind an insight. Short lists show whole; long ones fold. */
export function EvidenceList({ evidence, visible = 3 }: EvidenceListProps) {
  const [open, setOpen] = useState(false)
  const listId = useId()
  const head = evidence.slice(0, visible)
  const rest = evidence.slice(visible)

  return (
    <div className="ly-evidence">
      <p className="ly-eyebrow">Why</p>
      <ul className="ly-evidence__list" id={listId}>
        {head.map(item => <li key={item}>{item}</li>)}
        <AnimatePresence initial={false}>
          {open && rest.map((item, i) => (
            <motion.li
              key={item}
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0, transition: { duration: duration.base, ease: ease.out, delay: i * 0.04 } }}
              exit={{ opacity: 0, transition: { duration: duration.fast } }}
            >
              {item}
            </motion.li>
          ))}
        </AnimatePresence>
      </ul>
      {rest.length > 0 && (
        <button
          type="button"
          className="ly-link-button"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen(o => !o)}
        >
          {open ? 'Show less' : `Show ${rest.length} more`}
        </button>
      )}
    </div>
  )
}
