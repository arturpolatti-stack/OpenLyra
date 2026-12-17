import { useEffect, useMemo, useState } from 'react'
import { MotionConfig } from 'framer-motion'
import type { RuleId } from '@engine/rulesEngine'
import { QUIET_AFTER, type InsightVerdict } from '@engine/calibration'
import {
  Button,
  Chip,
  ConfidenceMeter,
  DayTimeline,
  DoneMark,
  FixAction,
  InsightCard,
  QuietState,
  RuleEyebrow,
  WhyList,
  type FixPhase,
} from '../components'
import { isQuietWeek } from '../lib/quiet'
import { RULES } from '../lib/rules'
import { haptic } from '../lib/haptics'
import { stagger } from '../lib/stagger'
import { analyzeCalibrated, analyzeFresh, type ClassAnswer, type FeedbackEntry } from './analyze'
import { ruleLabel } from '../lib/rules'
import { sampleWeeks } from './weeks'
import { WhatIfPanel } from './WhatIfPanel'
import { ClassQuestionsPanel } from './ClassQuestionsPanel'

type Speed = 1 | 4

export function App() {
  const [weekId, setWeekId] = useState(sampleWeeks[0].id)
  const [speed, setSpeed] = useState<Speed>(1)
  const [replay, setReplay] = useState(0)
  const week = sampleWeeks.find(w => w.id === weekId) ?? sampleWeeks[0]
  // What this person has answered so far. It lives in this page only: nothing is stored or sent.
  const [feedback, setFeedback] = useState<FeedbackEntry[]>([])
  // What this person said about the titles Lyra asked about. Also in this page only.
  const [classAnswers, setClassAnswers] = useState<ClassAnswer[]>([])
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
  const day = analysis.days.find(d => d.date === analysis.insight.affectedDate)
  const answer = (verdict: InsightVerdict) => {
    haptic('select')
    setFeedback(f => [...f, { ruleId: analysis.insight.ruleId, verdict }])
  }
  const balance = (id: RuleId) =>
    feedback.reduce((n, f) => (f.ruleId === id ? n + (f.verdict === 'not_useful' ? 1 : -1) : n), 0)
  const feedbackNote = feedbackMessage(
    analysis.insight.ruleId,
    analysis.insight.severity,
    balance(analysis.insight.ruleId),
  )
  const fired = new Set<RuleId>([
    ...analysis.days.flatMap(d => d.flags.map(f => f.ruleId)),
    ...analysis.flags.map(f => f.ruleId),
  ])

  // Slow motion is one variable: every duration in the system reads --ms.
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    document.documentElement.style.setProperty('--ms', reduce ? '.001' : String(speed))
  }, [speed])

  // Remount the stage so the entrance sequence plays again.
  const choose = (id: string) => {
    haptic('select')
    setWeekId(id)
    setClassAnswers([])
    setReplay(r => r + 1)
  }

  return (
    <MotionConfig reducedMotion="user">
      <a className="pg-skip" href="#stage">
        Skip to the insight
      </a>
      <header className="pg-header">
        <p className="ly-eyebrow" {...stagger(0)}>
          Lyra · UI
        </p>
        <h1 className="ly-hero" {...stagger(1)}>
          Your week looks fine. <span className="pg-dim">It doesn’t.</span>
        </h1>
        <p className="ly-lead pg-lede" {...stagger(2)}>
          Lyra’s insight components, driven by the real rules engine. Pick a week: the engine runs in your
          browser and the card shows what it decided, with the micro-interactions of the v7 prototype.
        </p>
      </header>

      <main className="pg-main">
        <section aria-labelledby="live-title">
          <div className="pg-bar">
            <h2 id="live-title" className="ly-eyebrow" data-tone="muted">
              Live engine
            </h2>
            <div className="pg-controls">
              <button
                type="button"
                className="pg-pill"
                aria-pressed={speed === 4}
                onClick={() => setSpeed(s => (s === 1 ? 4 : 1))}
              >
                Slow motion
              </button>
              <button type="button" className="pg-pill" onClick={() => setReplay(r => r + 1)}>
                Replay
              </button>
            </div>
          </div>

          <fieldset className="pg-weeks">
            <legend className="ly-visually-hidden">Sample week</legend>
            {sampleWeeks.map(w => (
              <label key={w.id} className="pg-pill pg-week" data-on={w.id === weekId || undefined}>
                <input
                  type="radio"
                  name="week"
                  value={w.id}
                  checked={w.id === weekId}
                  onChange={() => choose(w.id)}
                />
                <span>{w.label}</span>
                <span className="pg-week__persona">{w.persona}</span>
              </label>
            ))}
          </fieldset>

          <div className="pg-stage" id="stage">
            <div className="pg-device">
              <div className="pg-screen" key={`${week.id}-${replay}`}>
                {quiet ? (
                  <QuietState day="This week" />
                ) : (
                  <InsightCard
                    insight={analysis.insight}
                    day={day}
                    silentRules={RULES.length - fired.size}
                    onFeedback={answer}
                    feedbackNote={feedbackNote}
                  />
                )}
              </div>
            </div>

            <aside className="ly-card pg-readout" aria-label="Engine output">
              <p className="ly-eyebrow" data-tone="muted">
                Engine output
              </p>
              <dl className="pg-facts">
                <div>
                  <dt>Rule</dt>
                  <dd>{quiet ? '—' : analysis.insight.ruleId}</dd>
                </div>
                <div>
                  <dt>Severity</dt>
                  <dd>{quiet ? '—' : analysis.insight.severity}</dd>
                </div>
                <div>
                  <dt>Confidence</dt>
                  <dd>{quiet ? '—' : analysis.insight.confidence}</dd>
                </div>
                <div>
                  <dt>Fired</dt>
                  <dd>{fired.size ? [...fired].join(', ') : 'none'}</dd>
                </div>
                <div>
                  <dt>Events</dt>
                  <dd>{week.events.length}</dd>
                </div>
                <div>
                  <dt>Next</dt>
                  <dd>{analysis.secondaryInsight ? analysis.secondaryInsight.ruleId : 'none'}</dd>
                </div>
              </dl>
              <Learned quieted={quieted} answers={feedback.length} onReset={() => setFeedback([])} />
              <details>
                <summary>Raw insight</summary>
                <pre>{JSON.stringify(analysis.insight, null, 2)}</pre>
              </details>
            </aside>
          </div>
        </section>

        <ClassQuestionsPanel
          events={week.events}
          answers={classAnswers}
          onAnswer={(question, cls) => setClassAnswers(a => [...a, { question, cls }])}
          onForget={() => setClassAnswers([])}
          effect={classEffect}
        />

        <WhatIfPanel key={week.id} events={week.events} slots={week.whatIf} />

        <Gallery />
        <Tokens />
      </main>
    </MotionConfig>
  )
}

/** What an answer just did, in the card's own words. Criticals are never quieted. */
export function feedbackMessage(ruleId: RuleId, severity: string, balance: number): string | undefined {
  if (balance === 0) return undefined
  if (balance < 0) return 'Noted. Lyra will not quiet this rule.'
  if (severity === 'critical')
    return 'Noted. Lyra keeps telling you about critical days, whatever you answer.'
  const left = QUIET_AFTER - balance
  return left > 0
    ? `Noted. ${left} more "not useful" and Lyra stays quiet about ${ruleLabel(ruleId).toLowerCase()} warnings.`
    : `Lyra will stay quiet about ${ruleLabel(ruleId).toLowerCase()} warnings. Pick the week again to see it.`
}

function Learned({ quieted, answers, onReset }: { quieted: RuleId[]; answers: number; onReset: () => void }) {
  return (
    <div className="pg-learned">
      <p className="ly-eyebrow" data-tone="muted">
        What Lyra has learned
      </p>
      <p className="ly-logic">
        {quieted.length
          ? `Quiet about: ${quieted.map(r => ruleLabel(r).toLowerCase()).join(', ')}.`
          : answers
            ? `${answers} answer${answers === 1 ? '' : 's'} so far; nothing quieted yet.`
            : 'Nothing yet. Answer "was this useful?" under an insight.'}{' '}
        Stays in this tab; nothing is uploaded.
      </p>
      <Button kind="link" onClick={onReset} disabled={!answers}>
        Forget what it learned
      </Button>
    </div>
  )
}

const PHASES: FixPhase[] = ['idle', 'confirming', 'applied', 'settled', 'reverted']
const SAMPLE_FIX = 'Add 30 min of travel buffer or move the second event.'

function Gallery() {
  const [markKey, setMarkKey] = useState(0)
  const travel = useMemo(() => analyzeFresh(sampleWeeks.find(w => w.id === 'travel')!.events), [])
  const inviteWeek = sampleWeeks.find(w => w.id === 'invite')!
  const pending = useMemo(() => analyzeFresh(inviteWeek.events), [inviteWeek])
  // The engine judges the committed week, so its day excludes the invite.
  // The timeline shows the whole day, invite included.
  const pendingDay = inviteWeek.events.filter(e => e.date === pending.insight.affectedDate)

  return (
    <section className="pg-gallery" aria-labelledby="gallery-title">
      <h2 id="gallery-title" className="ly-eyebrow" data-tone="muted">
        States
      </h2>

      <div className="pg-grid">
        <Specimen
          title="Buttons"
          note="Press springs from .972. Primary sweeps a highlight on hover; the arrow nudges."
        >
          <div className="ly-stack">
            <Button arrow>Apply this fix</Button>
            <Button kind="ghost" arrow>
              Show the 11 checks
            </Button>
            <Button busy>Saving</Button>
            <Button kind="link">Dismiss: I know about this</Button>
          </div>
        </Specimen>

        <Specimen
          title="Eyebrow, chips, confidence"
          note="Warn marks a critical day, icy a warning. Err is kept for failures."
        >
          <div className="ly-stack">
            <RuleEyebrow ruleId="deceptive_safety" severity="critical" date="2026-07-09" />
            <RuleEyebrow ruleId="late_day_spill" severity="warning" date="2026-07-07" />
            <div className="pg-chips">
              <Chip tone="warn" pulse>
                No prep
              </Chip>
              <Chip>Recommended</Chip>
              <Chip tone="ok">Done</Chip>
              <Chip tone="err">Failed</Chip>
              <Chip tone="raised">Soon</Chip>
            </div>
            <div className="pg-chips">
              {(['low', 'medium', 'high'] as const).map(c => (
                <ConfidenceMeter key={c} confidence={c} />
              ))}
            </div>
          </div>
        </Specimen>

        <Specimen
          title="Day timeline"
          note="The flag bar grows in, the chip pulses, and a dashed bridge names a gap too short to travel."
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
          note="An invite you have not accepted is not real yet. It shows, muted, without counting."
        >
          <DayTimeline
            date={pending.insight.affectedDate}
            events={pendingDay}
            flaggedIds={pending.insight.affectedEventIds}
            ruleId={pending.insight.ruleId}
          />
        </Specimen>

        <Specimen title="Why" note="Three facts show; the rest open with a grid-rows accordion.">
          <WhyList
            evidence={[
              ...travel.insight.evidence,
              'Both meetings have external attendees',
              'No buffer is free before 11:00',
            ]}
          />
        </Specimen>

        <Specimen title="Done mark" note="The circle draws, then the check.">
          <div className="pg-mark">
            <DoneMark key={markKey} />
            <Button kind="ghost" onClick={() => setMarkKey(k => k + 1)}>
              Draw again
            </Button>
          </div>
        </Specimen>
      </div>

      <Specimen
        title="Fix: review, confirm, undo"
        note="Nothing changes on one tap. Focus moves to the next action; each phase is announced to screen readers. The toast counts down the undo window."
        wide
      >
        <div className="pg-phases">
          {PHASES.map(p => (
            <div key={p} className="pg-phase">
              <p className="ly-eyebrow" data-tone="muted">
                {p}
              </p>
              <FixAction
                fix={SAMPLE_FIX}
                initialPhase={p}
                undoWindowMs={p === 'applied' ? 600000 : undefined}
              />
            </div>
          ))}
        </div>
      </Specimen>

      <div className="pg-grid">
        <Specimen
          title="Pending invite insight"
          note="When only an unaccepted invite breaks the day, Lyra says so and suggests declining."
        >
          <InsightCard insight={pending.insight} />
        </Specimen>
        <Specimen title="Quiet week" note="Silence is the feature. The 11 checks tick in one by one.">
          <QuietState day="Thursday" />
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
  children: React.ReactNode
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
  'bg-raised',
  'line',
  'pressed',
  'muted',
  'text',
  'icy',
  'warn',
  'ok',
  'err',
  's-icy',
  's-warn',
  's-ok',
  's-err',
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
    <section className="pg-tokens" aria-labelledby="tokens-title">
      <h2 id="tokens-title" className="ly-eyebrow" data-tone="muted">
        Tokens
      </h2>
      <div className="pg-swatches" role="list">
        {COLORS.map(c => (
          <div key={c} className="pg-swatch" role="listitem">
            <span style={{ background: `var(--${c})` }} />
            <code>{c}</code>
          </div>
        ))}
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
