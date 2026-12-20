import type { ReactNode } from 'react'
import type { Tone } from '../lib/rules'
import './Badge.css'

export interface BadgeProps {
  tone?: Tone
  children: ReactNode
}

/** A small label for a state: Acted, Wrong, Soon, Not accepted. Risk and safe carry their tint. */
export function Badge({ tone = 'neutral', children }: BadgeProps) {
  return (
    <span className="ly-badge" data-tone={tone}>
      {children}
    </span>
  )
}
