/** The confirmation mark: the circle draws, then the check. */
export function DoneMark() {
  return (
    <svg className="ly-done-mark" viewBox="0 0 44 44" aria-hidden="true">
      <circle pathLength={1} cx="22" cy="22" r="20" />
      <path pathLength={1} d="M13.5 22.5l6 6 11-12.5" />
    </svg>
  )
}
