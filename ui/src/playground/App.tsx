import { useMemo, useState } from 'react'
import { AnimatePresence, MotionConfig } from 'framer-motion'
import type { RuleId } from '@engine/rulesEngine'
import {
  ConfidenceMeter, DayStrip, EvidenceList, FixAction, InsightCard, QuietState, SeverityTag,
  type FixPhase,
} from '../components'
import { isQuietWeek } from '../lib/quiet'
import { haptic } from '../lib/haptics'
import { analyzeFresh } from './analyze'
import { sampleWeeks } from './weeks'

export function App() {
  const [weekId, setWeekId] = useState(sampleWeeks[0].id)
  const week = sampleWeeks.find(w => w.id === weekId) ?? sampleWeeks[0]
  const analysis = useMemo(() => analyzeFresh(week.events), [week])
  const quiet = isQuietWeek(analysis)
  const day = analysis.days.find(d => d.date === analysis.insight.affectedDate)

  return (
    <MotionConfig reducedMotion="user">
      <a className="pg-skip" href="#stage">Skip to the insight</a>
      <header className="pg-header">
        <p className="pg-kicker">Lyra · UI</p>
        <h1>One true thing about your week.</h1>
        <p className="pg-lede">
          These components render the output of the real rules engine. Pick a week; the engine runs in your
          browser and the card shows what it decided.
        </p>
      </header>

      <main className="pg-main">
        <section className="pg-live" aria-labelledby="live-title">
          <h2 id="live-title" className="pg-section-title">Live engine</h2>

          <fieldset className="pg-weeks">
            <legend className="ly-visually-hidden">Sample week</legend>
            {sampleWeeks.map(w => (
              <label key={w.id} className="pg-week" data-on={w.id === weekId || undefined}>
                <input
                  type="radio"
                  name="week"
                  value={w.id}
                  checked={w.id === weekId}
                  onChange={() => { haptic('select'); setWeekId(w.id) }}
                />
                <span className="pg-week__label">{w.label}</span>
                <span className="pg-week__persona">{w.persona}</span>
              </label>
            ))}
          </fieldset>

          <div className="pg-stage" id="stage">
            <div className="pg-phone">
              <AnimatePresence mode="wait">
                {quiet
                  ? <QuietState key="quiet" />
                  : <InsightCard key={week.id} insight={analysis.insight} day={day} />}
              </AnimatePresence>
            </div>

            <aside className="pg-readout" aria-label="Engine output">
              <p className="ly-eyebrow">Engine output</p>
              <dl>
                <dt>rule</dt><dd>{quiet ? '—' : analysis.insight.ruleId}</dd>
                <dt>severity</dt><dd>{quiet ? '—' : analysis.insight.severity}</dd>
                <dt>confidence</dt><dd>{quiet ? '—' : analysis.insight.confidence}</dd>
                <dt>flags raised</dt><dd>{analysis.days.reduce((n, d) => n + d.flags.length, 0) + analysis.flags.length}</dd>
                <dt>events</dt><dd>{week.events.length}</dd>
                <dt>second insight</dt><dd>{analysis.secondaryInsight ? analysis.secondaryInsight.ruleId : 'none'}</dd>
              </dl>
              <details>
                <summary>Raw insight</summary>
                <pre>{JSON.stringify(analysis.insight, null, 2)}</pre>
              </details>
            </aside>
          </div>
        </section>

        <Gallery />
        <Tokens />
      </main>
    </MotionConfig>
  )
}

const FAMILIES: { ruleId: RuleId; name: string; note: string }[] = [
  { ruleId: 'deceptive_safety', name: 'Structure', note: 'The day looks fine; its shape will not hold.' },
  { ruleId: 'meeting_saturation', name: 'Load', note: 'Too much is asked of one day.' },
  { ruleId: 'fragmentation', name: 'Drift', note: 'Work leaks, fragments or overruns.' },
]

const PHASES: FixPhase[] = ['idle', 'confirming', 'applied', 'settled']

const SAMPLE_FIX = 'Move "Partner review" to 11:00 so the trip to Itaim fits.'

function Gallery() {
  const travel = useMemo(() => analyzeFresh(sampleWeeks.find(w => w.id === 'travel')!.events), [])
  const inviteWeek = sampleWeeks.find(w => w.id === 'invite')!
  const pending = useMemo(() => analyzeFresh(inviteWeek.events), [inviteWeek])
  // The engine judges the committed week, so its day excludes the invite.
  // The strip shows the whole day, invite included, to make the point visible.
  const pendingDayEvents = inviteWeek.events.filter(e => e.date === pending.insight.affectedDate)

  return (
    <section className="pg-gallery" aria-labelledby="gallery-title">
      <h2 id="gallery-title" className="pg-section-title">States</h2>

      <div className="pg-grid">
        <Specimen title="Severity tag" note="Accent by rule family. A filled dot is critical, a ring is a warning.">
          <div className="pg-stack">
            {FAMILIES.map(f => (
              <div key={f.ruleId} className="pg-family">
                <SeverityTag ruleId={f.ruleId} severity="critical" date="2026-06-04" />
                <SeverityTag ruleId={f.ruleId} severity="warning" />
                <p className="pg-note"><strong>{f.name}.</strong> {f.note}</p>
              </div>
            ))}
          </div>
        </Specimen>

        <Specimen title="Confidence" note="Low-confidence warnings never reach the person; the meter explains the rest.">
          <div className="pg-stack">
            {(['low', 'medium', 'high'] as const).map(c => <ConfidenceMeter key={c} confidence={c} />)}
          </div>
        </Specimen>

        <Specimen title="Day strip" note="Hatched block: an invite not yet accepted. Accent: the events the insight is about.">
          <DayStrip date={pending.insight.affectedDate} events={pendingDayEvents} highlightIds={pending.insight.affectedEventIds} ruleId={pending.insight.ruleId} />
        </Specimen>

        <Specimen title="Evidence" note="Three facts show; the rest fold away.">
          <div data-family="load">
            <EvidenceList evidence={[...travel.insight.evidence, 'Both meetings have external attendees', 'No buffer is free before 11:00']} />
          </div>
        </Specimen>
      </div>

      <Specimen title="Fix: review, confirm, undo" note="Nothing changes on one tap. Each phase moves focus to the next action and is announced to screen readers." wide>
        <div className="pg-phases">
          {PHASES.map(p => (
            <div key={p} className="pg-phase" data-family="load">
              <p className="pg-phase__name">{p}</p>
              <FixAction fix={SAMPLE_FIX} initialPhase={p} undoWindowMs={p === 'applied' ? 600000 : undefined} />
            </div>
          ))}
        </div>
      </Specimen>

      <div className="pg-grid">
        <Specimen title="Pending invite" note="When only an unaccepted invite breaks the day, Lyra says so and suggests declining.">
          <InsightCard insight={pending.insight} />
        </Specimen>
        <Specimen title="Quiet week" note="Saying nothing is a feature.">
          <QuietState />
        </Specimen>
      </div>
    </section>
  )
}

function Specimen({ title, note, wide, children }: { title: string; note: string; wide?: boolean; children: React.ReactNode }) {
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

const INK = ['#080808', '#0E0E0E', '#181818', '#2A2A2A', '#252525', '#303030', '#565656', '#888888', '#AAAAAA', '#D0D0D0', '#E0E0E0', '#F5F5F5', '#FFFFFF']

function Tokens() {
  return (
    <section className="pg-tokens" aria-labelledby="tokens-title">
      <h2 id="tokens-title" className="pg-section-title">Tokens</h2>
      <div className="pg-swatches" role="list">
        {INK.map((hex, i) => (
          <div key={hex} className="pg-swatch" role="listitem">
            <span style={{ background: hex }} />
            <code>ink-{i}</code>
          </div>
        ))}
      </div>
      <div className="pg-swatches" role="list">
        {(['structure', 'load', 'drift'] as const).map(f => (
          <div key={f} className="pg-swatch pg-swatch--accent" data-family={f} role="listitem">
            <span />
            <code>accent-{f}</code>
          </div>
        ))}
        {(['ok', 'warn', 'err'] as const).map(s => (
          <div key={s} className="pg-swatch" role="listitem">
            <span style={{ background: `var(--signal-${s})` }} />
            <code>signal-{s}</code>
          </div>
        ))}
      </div>
      <p className="pg-note">
        Motion: <code>150 / 250 / 400ms</code>, ease-out <code>cubic-bezier(0, 0, .2, 1)</code>. All durations drop to zero
        under <code>prefers-reduced-motion</code>.
      </p>
    </section>
  )
}
