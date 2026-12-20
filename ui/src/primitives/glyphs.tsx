import './glyphs.css'

/** The lock beside a fix Lyra cannot make on its own, and beside a level not yet earned. */
export function Lock() {
  return (
    <svg className="ly-lock" viewBox="0 0 10 13" aria-hidden="true">
      <path d="M2.5 5.2V3.4C2.5.2 7.5.2 7.5 3.4v1.8" />
      <rect y="5.5" width="10" height="7.5" rx="2" />
    </svg>
  )
}

/** The chevron at the end of a row that opens something. */
export function Chevron() {
  return (
    <svg className="ly-chev" viewBox="0 0 7 13" aria-hidden="true">
      <path d="M1 1l5 5.5L1 12" />
    </svg>
  )
}

/**
 * The selection mark in every choice list: a ring that fills and ticks.
 * It is only the picture; the radio input beside it carries the state.
 */
export function ChoiceMark() {
  return (
    <i className="ly-choice-mark" aria-hidden="true">
      <svg viewBox="-1 -1 12 9.5">
        <path d="M0 4l3.5 3.5L10 0" />
      </svg>
    </i>
  )
}
