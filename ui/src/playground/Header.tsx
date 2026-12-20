import { useEffect, useState } from 'react'
import { Segmented } from '../primitives'

export type Speed = '1' | '4'
export type Mode = 'paper' | 'night'

const SECTIONS = [
  { id: 'explore', label: 'Explore' },
  { id: 'components', label: 'Components' },
  { id: 'tokens', label: 'Tokens' },
] as const

/** Which section is in the middle of the screen, for the bar at the top. */
function useCurrentSection(): string {
  const [current, setCurrent] = useState<string>(SECTIONS[0].id)
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      entries => {
        for (const e of entries) if (e.isIntersecting) setCurrent(e.target.id)
      },
      { rootMargin: '-45% 0px -50% 0px' },
    )
    for (const s of SECTIONS) {
      const el = document.getElementById(s.id)
      if (el) io.observe(el)
    }
    return () => io.disconnect()
  }, [])
  return current
}

export interface HeaderProps {
  mode: Mode
  onMode: (mode: Mode) => void
  speed: Speed
  onSpeed: (speed: Speed) => void
}

/** The bar at the top: where you are on the page, and the two switches that change every screen. */
export function Header({ mode, onMode, speed, onSpeed }: HeaderProps) {
  const section = useCurrentSection()
  return (
    <header className="pg-bar">
      <div className="pg-bar__in">
        <a className="pg-brand" href="#top">
          Lyra UI <span>v9</span>
        </a>
        <nav className="pg-sections" aria-label="Sections">
          {SECTIONS.map(s => (
            <a key={s.id} href={`#${s.id}`} aria-current={section === s.id ? 'true' : undefined}>
              {s.label}
            </a>
          ))}
        </nav>
        <div className="pg-bar__controls">
          <Segmented<Mode>
            label="Appearance"
            value={mode}
            onChange={onMode}
            options={[
              { value: 'paper', label: 'Paper' },
              { value: 'night', label: 'Night' },
            ]}
          />
          <Segmented<Speed>
            label="Motion"
            value={speed}
            onChange={onSpeed}
            options={[
              { value: '1', label: 'Real time' },
              { value: '4', label: 'Slow ×4' },
            ]}
          />
        </div>
      </div>
    </header>
  )
}
