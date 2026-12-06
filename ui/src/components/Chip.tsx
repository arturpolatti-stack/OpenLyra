import type { ReactNode } from 'react'
import type { Tone } from '../lib/rules'

export interface ChipProps {
  tone?: Tone | 'raised'
  /** A slow halo that draws the eye without moving the layout. */
  pulse?: boolean
  children: ReactNode
}

export function Chip({ tone = 'icy', pulse, children }: ChipProps) {
  return (
    <span className="ly-chip" data-tone={tone} data-pulse={pulse || undefined}>
      {children}
    </span>
  )
}
