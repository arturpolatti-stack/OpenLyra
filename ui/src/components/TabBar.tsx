import type { ReactNode } from 'react'
import { haptic } from '../lib/haptics'
import './TabBar.css'

export type TabId = 'today' | 'week' | 'availability'

export interface TabBarProps {
  value: TabId
  onChange: (tab: TabId) => void
}

const TABS: Array<{ id: TabId; label: string; glyph: ReactNode }> = [
  {
    id: 'today',
    label: 'Today',
    // a day: the time rail, now, one block done and one to come
    glyph: (
      <>
        <path d="M5 3.8V24.2" strokeWidth="1.3" />
        <rect className="f" x="9" y="4" width="15" height="7.2" rx="2" />
        <rect x="9.75" y="15.25" width="13.5" height="8" rx="2" strokeWidth="1.5" />
        <path d="M3 13.2H25" strokeWidth="1.6" />
        <circle className="f" cx="5" cy="13.2" r="2.4" />
      </>
    ),
  },
  {
    id: 'week',
    label: 'Week',
    // five days as bars, Thursday the tallest
    glyph: (
      <>
        <rect className="f" x="3.6" y="14.2" width="3.4" height="9.4" rx="1.2" />
        <rect className="f" x="8.5" y="11.2" width="3.4" height="12.4" rx="1.2" />
        <rect className="f" x="13.4" y="6" width="3.4" height="17.6" rx="1.2" />
        <rect className="f" x="18.3" y="4.4" width="3.4" height="19.2" rx="1.2" />
        <rect className="f" x="23.2" y="15.8" width="3.4" height="7.8" rx="1.2" />
      </>
    ),
  },
  {
    id: 'availability',
    label: 'Availability',
    // booked stretches filled, open ones outlined
    glyph: (
      <>
        <rect className="f" x="3.4" y="5.2" width="10.4" height="4.6" rx="1.6" />
        <rect x="16" y="5.9" width="8.6" height="3.2" rx="1.6" strokeWidth="1.4" />
        <rect className="f" x="3.4" y="11.7" width="5.2" height="4.6" rx="1.6" />
        <rect x="10.8" y="12.4" width="13.8" height="3.2" rx="1.6" strokeWidth="1.4" />
        <rect className="f" x="3.4" y="18.2" width="17" height="4.6" rx="1.6" />
      </>
    ),
  },
]

/**
 * Three tabs instead of a chat box: today, the week, and what others can book.
 * Navigation that answers the questions people would otherwise type.
 */
export function TabBar({ value, onChange }: TabBarProps) {
  return (
    <nav className="ly-tabbar" aria-label="Lyra">
      {TABS.map(t => (
        <button
          key={t.id}
          type="button"
          aria-current={t.id === value ? 'page' : undefined}
          onClick={() => {
            if (t.id === value) return
            haptic('select')
            onChange(t.id)
          }}
        >
          <svg viewBox="0 0 28 28" aria-hidden="true">
            {t.glyph}
          </svg>
          <span>{t.label}</span>
        </button>
      ))}
    </nav>
  )
}
