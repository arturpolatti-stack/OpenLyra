import './DoneMark.css'
/** The confirmation mark: a soft green circle pops in, then the tick draws itself. */
export function DoneMark() {
  return (
    <span className="ly-done-mark" aria-hidden="true">
      <svg viewBox="0 0 10.5 8.5">
        <path pathLength={1} d="M1 4.5l3 3L9.5 1" />
      </svg>
    </span>
  )
}
