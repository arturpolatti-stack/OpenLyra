import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  kind?: 'primary' | 'ghost' | 'link'
  /** Trailing arrow that nudges right on hover. */
  arrow?: boolean
  /** Shows a spinner and blocks presses while work is in flight. */
  busy?: boolean
  children: ReactNode
}

/**
 * Press scales to .972 on a fast ease-out and springs back. The primary
 * button sweeps a highlight across on hover.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { kind = 'primary', arrow, busy, children, className, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={['ly-btn', `ly-btn--${kind}`, busy && 'is-busy', className].filter(Boolean).join(' ')}
      aria-busy={busy || undefined}
      {...rest}
    >
      {busy && <span className="ly-btn__spin" aria-hidden="true" />}
      <span className="ly-btn__lbl">
        {children}
        {arrow && <Arrow />}
      </span>
    </button>
  )
})

export function Arrow() {
  return (
    <svg className="ly-ar" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2.5 8h10M8.5 4l4 4-4 4" />
    </svg>
  )
}
