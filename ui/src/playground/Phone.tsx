import { useState } from 'react'
import type { RuleId, WeekAnalysis } from '@engine/rulesEngine'
import type { InsightVerdict } from '@engine/calibration'
import {
  InsightCard,
  InsightHistory,
  QuietState,
  SlotComparison,
  TabBar,
  TrustLevels,
  WeekOverview,
  historyTitle,
  type HistoryEntry,
  type TabId,
  type TrustLevel,
} from '../components'
import { Chevron } from '../primitives'
import { mondayOf, weekday } from '../lib/format'
import { RULES } from '../lib/rules'
import { haptic } from '../lib/haptics'
import { stagger } from '../lib/stagger'
import type { SlotComparisonResult } from './analyze'
import { TRUST_LABEL, type Sub, type View } from './Inspector'

export interface PhoneProps {
  view: View
  onView: (view: View) => void
  analysis: WeekAnalysis
  quiet: boolean
  fired: Set<RuleId>
  slots?: SlotComparisonResult
  history: HistoryEntry[]
  accepted: number
  trust: TrustLevel
  onTrust: (t: TrustLevel) => void
  onApply: () => void
  onUndo: () => void
  onFeedback: (v: InsightVerdict) => void
  feedbackNote?: string
}

/**
 * The app as the person meets it: three tabs, no chat field. Every pane stays
 * mounted, so a fix in progress survives a look at the week, and a tab that
 * has been seen does not draw itself again.
 */
export function Phone(p: PhoneProps) {
  const { tab, sub } = p.view
  // How often each tab has been opened. From the second time on it shows at once, without the entrance.
  const [visits, setVisits] = useState<Record<TabId, number>>(() => {
    const v: Record<TabId, number> = { today: 0, week: 0, availability: 0 }
    v[tab] = 1
    return v
  })
  const bump = (t: TabId) => setVisits(v => ({ ...v, [t]: v[t] + 1 }))
  const again = (t: TabId) => visits[t] > 1 || undefined
  const insight = p.analysis.insight
  const day = p.analysis.days.find(d => d.date === insight.affectedDate)
  const monday = mondayOf(p.analysis.days[0]?.date ?? insight.affectedDate)
  const slots = p.slots
  const go = (t: TabId) => {
    p.onView({ tab: t })
    bump(t)
  }
  const setSub = (s: Sub) => p.onView({ tab, sub: s })
  const openDay = (date: string) => {
    haptic('select')
    const d = p.analysis.days.find(x => x.date === date)
    if (date === insight.affectedDate && !p.quiet) go('today')
    else if (d && d.flags.length === 0) setSub({ kind: 'checks', date })
    else go('today')
  }
  const back = (label: string) => (
    <button
      type="button"
      className="pg-back"
      onClick={() => {
        p.onView({ tab })
        bump(tab)
      }}
      aria-label={`Back to ${label}`}
    >
      <svg viewBox="0 0 10 18" aria-hidden="true">
        <path d="M9 1L1 9l8 8" />
      </svg>
      <span>{label}</span>
    </button>
  )

  return (
    <div className="pg-device" data-mode-frame>
      <StatusBar />

      <div className="pg-scroll">
        {sub ? (
          <div className="pg-pane" key={sub.kind}>
            <div className="pg-nav" {...stagger(0)}>
              {back('Week')}
            </div>
            {sub.kind === 'history' && (
              <div className="pg-sub">
                <h2 className="ly-title" {...stagger(1)}>
                  {historyTitle(p.history)}
                </h2>
                <div {...stagger(2)}>
                  <InsightHistory entries={p.history} />
                </div>
              </div>
            )}
            {sub.kind === 'trust' && (
              <div className="pg-sub">
                <h2 className="ly-title" {...stagger(1)}>
                  Lyra moves things only after you say yes.
                </h2>
                <p className="ly-callout" {...stagger(2)}>
                  It earns more room by being right, and you can take it back anytime.
                </p>
                <div {...stagger(3)}>
                  <TrustLevels value={p.trust} onChange={p.onTrust} accepted={p.accepted} />
                </div>
                <p className="ly-note" {...stagger(4)}>
                  When there’s too little to go on, Lyra will say so instead of guessing.
                </p>
              </div>
            )}
            {sub.kind === 'checks' && <QuietState day={weekday(sub.date)} open />}
          </div>
        ) : null}

        <div className="pg-pane" hidden={!!sub || tab !== 'today'} data-again={again('today')}>
          <Topbar monday={monday} onAvatar={() => setSub({ kind: 'trust' })} />
          {p.quiet ? (
            <QuietState />
          ) : (
            <InsightCard
              insight={insight}
              day={day}
              silentRules={RULES.length - p.fired.size}
              calendar="Google Calendar"
              onApply={p.onApply}
              onUndo={p.onUndo}
              onFeedback={p.onFeedback}
              feedbackNote={p.feedbackNote}
            />
          )}
        </div>

        {visits.week > 0 && (
          <div className="pg-pane" hidden={!!sub || tab !== 'week'} data-again={again('week')}>
            <Topbar monday={monday} onAvatar={() => setSub({ kind: 'trust' })} />
            <WeekOverview analysis={p.analysis} readAt="Read today at 07:30" onOpenDay={openDay} />
            <p className="ly-fn ly-c2 pg-beyond">Beyond this week</p>
            <div className="ly-card pg-navrows">
              <button type="button" onClick={() => setSub({ kind: 'history' })}>
                <span>Earlier weeks</span>
                <em>{p.history.length} insights</em>
                <Chevron />
              </button>
              <button type="button" onClick={() => setSub({ kind: 'trust' })}>
                <span>Trust & autonomy</span>
                <em>{TRUST_LABEL[p.trust]}</em>
                <Chevron />
              </button>
            </div>
          </div>
        )}

        {visits.availability > 0 && (
          <div
            className="pg-pane"
            hidden={!!sub || tab !== 'availability'}
            data-again={again('availability')}
          >
            <Topbar monday={monday} onAvatar={() => setSub({ kind: 'trust' })} />
            <p className="ly-dateline" {...stagger(0)}>
              Someone asks for 30 minutes
            </p>
            <h2 className="ly-title" {...stagger(1)}>
              {slots
                ? `${['', 'One time fits', 'Two times fit', 'Three times fit'][slots.comparison.slots.length] ?? 'These times fit'} without costing you anything.`
                : 'No time this week fits without a cost.'}
            </h2>
            <p className="ly-callout" {...stagger(2)}>
              Lyra checks each time against the same rules as your week. It suggests; nothing is booked.
            </p>
            {slots && (
              <div {...stagger(3)}>
                <SlotComparison comparison={slots.comparison} />
              </div>
            )}
          </div>
        )}
      </div>

      <TabBar value={tab} onChange={go} />
    </div>
  )
}

function Topbar({ monday, onAvatar }: { monday: string; onAvatar: () => void }) {
  const d = new Date(monday + 'T12:00:00')
  return (
    <div className="pg-topbar">
      <span className="ly-sub-s">
        Week of {d.getDate()} {d.toLocaleDateString('en-GB', { month: 'long' })}
      </span>
      <button type="button" className="pg-avatar" onClick={onAvatar} aria-label="Trust & autonomy">
        L
      </button>
    </div>
  )
}

/** The phone's own status bar. Drawn, so it looks the same on every machine. */
function StatusBar() {
  return (
    <div className="pg-statusbar" aria-hidden="true">
      <span>9:41</span>
      <svg width="70" height="13" viewBox="0 0 70 13" fill="currentColor">
        <rect x="0" y="8" width="3" height="4" rx="1" />
        <rect x="4.7" y="6" width="3" height="6" rx="1" />
        <rect x="9.4" y="3" width="3" height="9" rx="1" />
        <rect x="14.1" y="1" width="3" height="11" rx="1" />
        <path
          d="M26.6 4.6a9 9 0 0 1 11.8 0M29 7.2a5.4 5.4 0 0 1 7 0"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle cx="32.5" cy="10.3" r="1.6" />
        <rect
          x="41.5"
          y=".5"
          width="24"
          height="12"
          rx="3.8"
          fill="none"
          stroke="currentColor"
          opacity=".4"
        />
        <rect x="43.5" y="2.5" width="19" height="8" rx="2" />
      </svg>
    </div>
  )
}
