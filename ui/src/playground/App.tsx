import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { MotionConfig } from 'framer-motion'
import type { RuleId, WeekAnalysis } from '@engine/rulesEngine'
import { QUIET_AFTER, type InsightVerdict } from '@engine/calibration'
import {
  DateLine,
  DayTimeline,
  FixAction,
  InsightCard,
  InsightHistory,
  QuietState,
  SlotComparison,
  TabBar,
  TrustLevels,
  WeekOverview,
  WhyList,
  historyTitle,
  type FixPhase,
  type HistoryEntry,
  type TabId,
  type TrustLevel,
} from '../components'
import { Badge, Button, Chevron, ConfidenceMeter, DoneMark, Segmented, Status } from '../primitives'
import { addDays, mondayOf, weekday, weekdayShort } from '../lib/format'
import { isQuietWeek } from '../lib/quiet'
import { RULES, ruleLabel } from '../lib/rules'
import { haptic } from '../lib/haptics'
import { stagger } from '../lib/stagger'
import {
  analyzeCalibrated,
  analyzeFresh,
  suggestFresh,
  type ClassAnswer,
  type FeedbackEntry,
  type SlotComparisonResult,
} from './analyze'
import { SAMPLE_HISTORY } from './history'
import { sampleWeeks } from './weeks'
import { WhatIfPanel } from './WhatIfPanel'
import { ClassQuestionsPanel } from './ClassQuestionsPanel'
import { Block, Inspector, TRUST_LABEL, type Sub, type View } from './Inspector'
import { WeekPicker, type WeekChoice } from './WeekPicker'

type Speed = '1' | '4'
type Mode = 'paper' | 'night'

const SECTIONS = [
  { id: 'explore', label: 'Explore' },
  { id: 'components', label: 'Components' },
  { id: 'tokens', label: 'Tokens' },
] as const

function startMode(): Mode {
  if (typeof location === 'undefined') return 'paper'
  return new URLSearchParams(location.search).get('mode') === 'night' ? 'night' : 'paper'
}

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

export function App() {
  const [weekId, setWeekId] = useState(sampleWeeks[0].id)
  const [speed, setSpeed] = useState<Speed>('1')
  const [mode, setMode] = useState<Mode>(startMode)
  const [replay, setReplay] = useState(0)
  // Where the phone is. The page keeps it, so the panel beside the phone can follow it.
  const [view, setView] = useState<View>({ tab: 'today' })
  const week = sampleWeeks.find(w => w.id === weekId) ?? sampleWeeks[0]
  // What this person has answered so far. It lives in this page only: nothing is stored or sent.
  const [feedback, setFeedback] = useState<FeedbackEntry[]>([])
  // What this person said about the titles Lyra asked about. Also in this page only.
  const [classAnswers, setClassAnswers] = useState<ClassAnswer[]>([])
  // What happened to each insight, on top of a few sample weeks. Also in this page only.
  const [history, setHistory] = useState<HistoryEntry[]>(SAMPLE_HISTORY)
  const [trust, setTrust] = useState<TrustLevel>('tap')
  const section = useCurrentSection()
  const { analysis, quieted } = useMemo(
    () => analyzeCalibrated(week.events, feedback, classAnswers),
    [week, feedback, classAnswers],
  )
  const classEffect = useMemo(() => {
    if (!classAnswers.some(a => a.cls)) return undefined
    const without = analyzeCalibrated(
      week.events,
      feedback,
      classAnswers.filter(a => !a.cls),
    ).analysis.insight
    const now = analysis.insight
    return without.ruleId === now.ruleId && without.headline === now.headline
      ? 'The week’s insight stays the same.'
      : 'This changed the week’s insight.'
  }, [week, feedback, classAnswers, analysis])
  const quiet = isQuietWeek(analysis)
  const insight = analysis.insight
  const balance = (id: RuleId) =>
    feedback.reduce((n, f) => (f.ruleId === id ? n + (f.verdict === 'not_useful' ? 1 : -1) : n), 0)
  const feedbackNote = feedbackMessage(insight.ruleId, insight.severity, balance(insight.ruleId))
  const fired = firedRules(analysis)
  const accepted = history.filter(h => h.outcome === 'acted').length
  const insightKey = `${week.id}:${insight.ruleId}:${insight.affectedDate}`
  const monday = mondayOf(analysis.days[0]?.date ?? insight.affectedDate)
  const slots = useMemo(
    () =>
      suggestFresh(
        week.events,
        Array.from({ length: 5 }, (_, i) => addDays(monday, i)),
        30,
      ),
    [week.events, monday],
  )
  // What each week raises before anyone has answered anything.
  const fresh = useMemo(() => new Map(sampleWeeks.map(w => [w.id, analyzeFresh(w.events)])), [])
  // Every week with what the engine finds in it, re-read when an answer quiets a check.
  const choices = useMemo<WeekChoice[]>(
    () =>
      sampleWeeks.map(w => {
        const a = w.id === week.id ? analysis : analyzeCalibrated(w.events, feedback, []).analysis
        const before = fresh.get(w.id)!
        if (isQuietWeek(a) && !isQuietWeek(before) && quieted.includes(before.insight.ruleId))
          return {
            id: w.id,
            label: w.label,
            fires: `You quieted ${ruleLabel(before.insight.ruleId).toLowerCase()}`,
            tone: 'muted',
          }
        if (isQuietWeek(a)) return { id: w.id, label: w.label, fires: 'Nothing fires', tone: 'calm' }
        return {
          id: w.id,
          label: w.label,
          fires: `${ruleLabel(a.insight.ruleId)} · ${weekdayShort(a.insight.affectedDate)}`,
          tone: a.insight.severity === 'critical' ? 'risk' : 'warn',
        }
      }),
    [week.id, analysis, feedback, fresh, quieted],
  )

  const answer = (verdict: InsightVerdict) => {
    haptic('select')
    setFeedback(f => [...f, { ruleId: insight.ruleId, verdict }])
    if (verdict === 'not_useful')
      setHistory(h => [
        ...h,
        {
          id: `wrong-${insightKey}-${h.length}`,
          date: insight.affectedDate,
          headline: insight.headline,
          action: 'You said it wasn’t useful',
          outcome: 'wrong',
        },
      ])
  }
  const applied = () =>
    setHistory(h => [
      ...h.filter(e => e.id !== `fix-${insightKey}`),
      {
        id: `fix-${insightKey}`,
        date: insight.affectedDate,
        headline: insight.headline,
        action: `Confirmed: ${insight.fix}`,
        outcome: 'acted',
      },
    ])
  const undone = () =>
    setHistory(h =>
      h.map(e =>
        e.id === `fix-${insightKey}` ? { ...e, action: 'Undid the change', outcome: 'dismissed' } : e,
      ),
    )

  // Slow motion is one variable: every duration in the system reads --ms.
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    document.documentElement.style.setProperty('--ms', reduce ? '.001' : speed)
  }, [speed])

  useEffect(() => {
    document.documentElement.dataset.mode = mode
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', mode === 'night' ? '#0e0f11' : '#f6f5f2')
  }, [mode])

  // A new week remounts the phone, so its entrance plays. The tab stays where it was,
  // so two weeks can be compared on the same screen.
  const choose = (id: string) => {
    haptic('select')
    setWeekId(id)
    setClassAnswers([])
    setView(v => ({ tab: v.tab }))
  }

  return (
    <MotionConfig reducedMotion="user">
      <a className="pg-skip" href="#stage">
        Skip to the phone
      </a>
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
              onChange={setMode}
              options={[
                { value: 'paper', label: 'Paper' },
                { value: 'night', label: 'Night' },
              ]}
            />
            <Segmented<Speed>
              label="Motion"
              value={speed}
              onChange={setSpeed}
              options={[
                { value: '1', label: 'Real time' },
                { value: '4', label: 'Slow ×4' },
              ]}
            />
          </div>
        </div>
      </header>

      <div className="pg-intro" id="top">
        <h1 className="ly-title pg-hero" {...stagger(0)}>
          Lyra’s components, running on the real rules engine.
        </h1>
        <p className="ly-callout pg-lede" {...stagger(1)}>
          Pick a week. The rules engine runs in your browser, the phone draws what it returns, and Under the
          hood says why. Nothing is stored or sent.
        </p>
      </div>

      <main className="pg-main">
        <section id="explore" aria-labelledby="explore-title" className="pg-explore">
          <h2 id="explore-title" className="ly-visually-hidden">
            Explore
          </h2>
          <div className="pg-bench">
            <WeekPicker weeks={choices} value={week.id} onChange={choose} />

            <div className="pg-stage" id="stage">
              <Phone
                key={`${week.id}-${replay}`}
                view={view}
                onView={setView}
                analysis={analysis}
                quiet={quiet}
                fired={fired}
                slots={slots}
                history={history}
                accepted={accepted}
                trust={trust}
                onTrust={setTrust}
                onApply={applied}
                onUndo={undone}
                onFeedback={answer}
                feedbackNote={feedbackNote}
              />
              <Button kind="text" size="s" onClick={() => setReplay(r => r + 1)}>
                Play the entrance again
              </Button>
            </div>

            <Inspector
              view={view}
              onView={setView}
              analysis={analysis}
              quiet={quiet}
              quietedHere={
                quiet && !isQuietWeek(fresh.get(week.id)!) ? fresh.get(week.id)!.insight.ruleId : undefined
              }
              fired={fired}
              history={history}
              trust={trust}
              slots={slots}
              learned={
                <Learned quieted={quieted} answers={feedback.length} onReset={() => setFeedback([])} />
              }
              questions={
                <ClassQuestionsPanel
                  events={week.events}
                  answers={classAnswers}
                  onAnswer={(question, cls) => setClassAnswers(a => [...a, { question, cls }])}
                  onForget={() => setClassAnswers([])}
                  effect={classEffect}
                />
              }
              assistant={<WhatIfPanel key={week.id} events={week.events} slots={week.whatIf} />}
            />
          </div>
        </section>

        <Gallery />
        <Tokens />
      </main>
    </MotionConfig>
  )
}

function firedRules(analysis: WeekAnalysis): Set<RuleId> {
  return new Set<RuleId>([
    ...analysis.days.flatMap(d => d.flags.map(f => f.ruleId)),
    ...analysis.flags.map(f => f.ruleId),
  ])
}

interface PhoneProps {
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
function Phone(p: PhoneProps) {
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

/** What an answer just did, in the card's own words. Criticals are never quieted. */
export function feedbackMessage(ruleId: RuleId, severity: string, balance: number): string | undefined {
  if (balance === 0) return undefined
  if (balance < 0) return 'Noted. Lyra will not quiet this check.'
  if (severity === 'critical')
    return 'Noted. Lyra keeps telling you about critical days, whatever you answer.'
  const left = QUIET_AFTER - balance
  const what = ruleLabel(ruleId).toLowerCase()
  return left > 0
    ? `Noted. ${left} more "not useful" and Lyra stays quiet about warnings for ${what}.`
    : `Lyra will stay quiet about warnings for ${what}. Pick the week again to see it.`
}

function Learned({ quieted, answers, onReset }: { quieted: RuleId[]; answers: number; onReset: () => void }) {
  return (
    <Block title="What Lyra has learned">
      <p className="ly-callout">
        {quieted.length
          ? `Quiet about: ${quieted.map(r => ruleLabel(r).toLowerCase()).join(', ')}.`
          : answers
            ? `${answers} answer${answers === 1 ? '' : 's'} so far. Nothing quieted yet.`
            : 'Nothing yet. Answer “Was this useful?” under the insight on the phone.'}
      </p>
      <p className="ly-fine">
        {QUIET_AFTER} “Not useful” answers quiet a warning. Critical days always speak. It stays on this page;
        nothing is uploaded.
      </p>
      {answers > 0 && (
        <Button kind="link" size="s" onClick={onReset}>
          Forget these answers
        </Button>
      )}
    </Block>
  )
}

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

function Gallery() {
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
          note="An invite you have not accepted is not real yet. It shows dashed, without counting."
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

const COLORS = [
  'bg-app',
  'bg-surface',
  'bg-sunken',
  'ev',
  'hair',
  'strong',
  'tx',
  'tx2',
  'tx3',
  'fill',
  'link',
  'risk',
  'risk-t',
  'safe',
  'safe-t',
  'note',
]
const MOTION = [
  ['d-fast · d-base · d-slow · d-hero', '120 · 240 · 420 · 720ms'],
  ['e-out', 'cubic-bezier(.2, .8, .2, 1)'],
  ['e-emph', 'cubic-bezier(.05, .7, .1, 1)'],
  ['e-inout', 'cubic-bezier(.65, 0, .35, 1)'],
  ['e-spring', 'linear() spring, overshoot 1.1'],
  ['--ms', 'scales every duration · .001 under reduced motion'],
]

function Tokens() {
  return (
    <section id="tokens" className="pg-tokens" aria-labelledby="tokens-title">
      <h2 id="tokens-title" className="pg-h2">
        Tokens
      </h2>
      <p className="ly-callout pg-lede">
        Paper is the reference mode and Night the dark one. Only these values change between them.
      </p>
      <div className="pg-swatches" role="list">
        {COLORS.map(c => (
          <div key={c} className="pg-swatch" role="listitem">
            <span style={{ background: `var(--${c})` }} />
            <code>{c}</code>
          </div>
        ))}
      </div>
      <div className="pg-type">
        <p className="ly-title">Newsreader is Lyra’s voice.</p>
        <p className="ly-note">Margin notes, in italic, say what a gap means.</p>
        <p className="ly-callout">Schibsted Grotesk is the interface: body, rows, buttons and labels.</p>
        <p className="ly-fine">12 · 13 · 15 · 16 · 17 px, with 24 and 32 for Newsreader.</p>
      </div>
      <dl className="ly-card pg-facts pg-motion">
        {MOTION.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
