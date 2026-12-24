import { useMemo, useState, type ReactNode } from 'react'
import {
  DateLine,
  DayTimeline,
  FixAction,
  InsightCard,
  InsightHistory,
  QuietState,
  TabBar,
  TrustLevels,
  WeekOverview,
  WhyList,
  type FixPhase,
  type TabId,
  type TrustLevel,
} from '../components'
import { Badge, Button, ConfidenceMeter, DoneMark, Status } from '../primitives'
import { analyzeFresh } from './analyze'
import { SAMPLE_HISTORY } from './history'
import { sampleWeeks } from './weeks'

/** One column per step; the two ways a change can end share the last one. */
const PHASES: Array<Array<[FixPhase, string]>> = [
  [['idle', 'Proposed']],
  [['confirming', 'Review']],
  [['applied', 'Done, undo open']],
  [
    ['settled', 'Kept'],
    ['reverted', 'Undone'],
  ],
]
const SAMPLE_FIX = 'Add 30 min of travel buffer or move the second event.'

/** Every component on its own, in the states the phone passes through. */
export function Gallery() {
  const [markKey, setMarkKey] = useState(0)
  const [tab, setTab] = useState<TabId>('week')
  const [trust, setTrust] = useState<TrustLevel>('tap')
  const travel = useMemo(() => analyzeFresh(sampleWeeks.find(w => w.id === 'travel')!.events), [])
  const full = useMemo(() => analyzeFresh(sampleWeeks.find(w => w.id === 'full')!.events), [])
  const inviteWeek = sampleWeeks.find(w => w.id === 'invite')!
  const pending = useMemo(() => analyzeFresh(inviteWeek.events), [inviteWeek])
  // The engine judges the committed week, so its day excludes the invite.
  // The timeline shows the whole day, invite included.
  const pendingDay = inviteWeek.events.filter(e => e.date === pending.insight.affectedDate)

  return (
    <section id="components" className="pg-gallery" aria-labelledby="gallery-title">
      <h2 id="gallery-title" className="pg-h2">
        Components
      </h2>
      <p className="ly-callout pg-lede">Each one on its own, in the states the phone passes through.</p>

      <div className="pg-grid">
        <Specimen title="Buttons" note="Press springs back from .972. No highlight sweeps across.">
          <div className="ly-stack">
            <Button block>Review change</Button>
            <Button kind="secondary" block>
              Show the 11 checks
            </Button>
            <Button block busy>
              Checking your calendar
            </Button>
            <div className="pg-row">
              <Button kind="text">Cancel</Button>
              <Button kind="link">Other ways to fix it</Button>
            </div>
          </div>
        </Specimen>

        <Specimen
          title="Date line, badges, status"
          note="Sentence case throughout. Risk and safe carry their tint; neutral stays quiet."
        >
          <div className="ly-stack">
            <DateLine date="2026-06-18" severity="critical" ruleId="impossible_transition" />
            <DateLine date="2026-06-19" tone="safe" />
            <div className="pg-row">
              <Badge tone="safe">Acted</Badge>
              <Badge>Dismissed</Badge>
              <Badge tone="risk">Wrong</Badge>
              <Badge>Soon</Badge>
            </div>
            <Status tone="safe" ring>
              Moved · checked in Google Calendar
            </Status>
            <Status tone="risk">Focus starts as travel ends</Status>
            <Status tone="wait">Still checking Calendly</Status>
            <div className="pg-row">
              {(['low', 'medium', 'high'] as const).map(c => (
                <ConfidenceMeter key={c} confidence={c} />
              ))}
            </div>
          </div>
        </Specimen>

        <Specimen
          title="Day timeline"
          note="Drawn to scale. Where two events nearly touch, a red line marks the break and a note names it."
        >
          <DayTimeline
            date={travel.insight.affectedDate}
            events={travel.days.find(d => d.date === travel.insight.affectedDate)!.events}
            flaggedIds={travel.insight.affectedEventIds}
            ruleId={travel.insight.ruleId}
          />
        </Specimen>

        <Specimen
          title="Pending invite"
          note="Pending invitations appear with a dashed outline. Lyra leaves them out of your schedule until you accept."
        >
          <DayTimeline
            date={pending.insight.affectedDate}
            events={pendingDay}
            flaggedIds={pending.insight.affectedEventIds}
            ruleId={pending.insight.ruleId}
          />
        </Specimen>

        <Specimen
          title="Why"
          note="The engine’s own evidence. Three facts show; the rest open with a grid-rows accordion."
        >
          <WhyList
            confidence={travel.insight.confidence}
            evidence={[
              ...travel.insight.evidence,
              'Both meetings have external attendees',
              'No buffer is free before 11:00',
            ]}
          />
        </Specimen>

        <Specimen title="Done mark" note="The circle pops in, then the tick draws itself.">
          <div className="pg-row">
            <p className="ly-okline" key={markKey}>
              <DoneMark />
              <span>Checked in Google Calendar</span>
            </p>
            <Button kind="secondary" size="s" onClick={() => setMarkKey(k => k + 1)}>
              Draw again
            </Button>
          </div>
        </Specimen>
      </div>

      <Specimen
        title="Fix: review, confirm, undo"
        note="Nothing changes on one tap. Focus moves to the next action, each phase is announced to screen readers, and the toast counts down the undo window."
        wide
      >
        <div className="pg-phases">
          {PHASES.map(column => (
            <div key={column[0][0]} className="pg-phases__col">
              {column.map(([p, label]) => (
                <div key={p} className="pg-phase">
                  <p className="ly-fn-s ly-c3">{label}</p>
                  <FixAction
                    fix={SAMPLE_FIX}
                    details={[
                      ['Day', 'Monday, 1 June'],
                      ['Events', 'Client review, Partner review'],
                    ]}
                    calendar="Google Calendar"
                    initialPhase={p}
                    undoWindowMs={p === 'applied' ? 600000 : undefined}
                  />
                </div>
              ))}
            </div>
          ))}
        </div>
      </Specimen>

      <div className="pg-grid">
        <Specimen
          title="Tab bar"
          note="Three tabs instead of a chat box. The glyphs are drawn for Lyra, not taken from an icon set."
        >
          <div className="pg-tabbar-demo">
            <TabBar value={tab} onChange={setTab} />
          </div>
        </Specimen>

        <Specimen
          title="Trust & autonomy"
          note="The third level is earned: it unlocks after 10 accepted moves."
        >
          <TrustLevels value={trust} onChange={setTrust} accepted={7} />
        </Specimen>

        <Specimen
          title="Week overview"
          note="One strip per day. The title counts the days that need you; each reason names the check in plain words."
        >
          <WeekOverview analysis={full} />
        </Specimen>

        <Specimen
          title="History"
          note="What Lyra raised and what you did. Wrong answers stay: they are what it learns from."
        >
          <InsightHistory entries={SAMPLE_HISTORY} />
        </Specimen>

        <Specimen
          title="Pending invite insight"
          note="When only an unaccepted invite breaks the day, Lyra says so and suggests declining."
        >
          <InsightCard insight={pending.insight} />
        </Specimen>

        <Specimen
          title="Checks"
          note="Silence is the feature. The 11 checks tick in, in the order the engine runs them."
        >
          <QuietState day="Friday" open />
        </Specimen>
      </div>
    </section>
  )
}

function Specimen({
  title,
  note,
  wide,
  children,
}: {
  title: string
  note: string
  wide?: boolean
  children: ReactNode
}) {
  return (
    <figure className="pg-specimen" data-wide={wide || undefined}>
      <div className="pg-specimen__canvas">{children}</div>
      <figcaption>
        <strong>{title}</strong>
        <span>{note}</span>
      </figcaption>
    </figure>
  )
}
