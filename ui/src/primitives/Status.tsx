import type { ReactNode } from 'react'
import './Status.css'

export interface StatusProps {
  tone: 'risk' | 'safe' | 'wait'
  /** The dot pops in, then rings three times to draw the eye once. */
  ring?: boolean
  children: ReactNode
}

/** A dot and a line: "Moved · checked in Google Calendar", "Still checking Calendly". */
export function Status({ tone, ring, children }: StatusProps) {
  return (
    <p className="ly-status" data-tone={tone}>
      {tone === 'wait' ? (
        <svg className="ly-status__spin" viewBox="0 0 14 14" aria-hidden="true">
          <path d="M7 1a6 6 0 1 1-6 6" />
        </svg>
      ) : (
        <i className="ly-status__dot" data-ring={ring || undefined} aria-hidden="true" />
      )}
      <span>{children}</span>
    </p>
  )
}
