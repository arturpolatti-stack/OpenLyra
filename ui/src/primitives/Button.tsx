import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react'
import './Button.css'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /**
   * primary: the one action a screen asks for, in the blue fill.
   * secondary: a quiet outlined button. text: a plain action under the primary.
   * link: a text action in the link colour.
   */
  kind?: 'primary' | 'secondary' | 'text' | 'link'
  /** Small buttons sit inline (36px); the default is the 54px footer size. */
  size?: 'm' | 's'
  /** Fills the width of its container, as the buttons in a screen's footer do. */
  block?: boolean
  /** Shows a spinner and blocks presses while work is in flight. */
  busy?: boolean
  children: ReactNode
}

/**
 * Press scales to .972 on a fast ease-out and springs back on release.
 * No highlight sweeps across: the press is the only feedback a button needs.
 */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { kind = 'primary', size = 'm', block, busy, children, className, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={['ly-btn', `ly-btn--${kind}`, busy && 'is-busy', className].filter(Boolean).join(' ')}
      data-size={size === 's' ? 's' : undefined}
      data-block={block || undefined}
      aria-busy={busy || undefined}
      {...rest}
    >
      {busy && (
        <svg className="ly-btn__spin" viewBox="0 0 14 14" aria-hidden="true">
          <path d="M7 1a6 6 0 1 1-6 6" />
        </svg>
      )}
      <span className="ly-btn__lbl">{children}</span>
    </button>
  )
})
