import type { ReactNode } from 'react'
import type { RuleId, WeekAnalysis } from '@engine/rulesEngine'
import { DEFAULT_WHAT_IF_RULES } from '@engine/whatIf'
import { type HistoryEntry, type TabId, type TrustLevel } from '../components'
import { Button, ConfidenceMeter } from '../primitives'
import { addDays, dayOfMonth, longDate, mondayOf, weekday, weekdayShort } from '../lib/format'
import { RULES, ruleLabel } from '../lib/rules'
import type { SlotComparisonResult } from './analyze'

export type Sub = { kind: 'history' } | { kind: 'trust' } | { kind: 'checks'; date: string }
/** Where the phone is: a tab, and maybe a screen opened from it. */
export interface View {
  tab: TabId
  sub?: Sub
}

export const TRUST_LABEL: Record<TrustLevel, string> = {
  suggest: 'Suggest only',
  tap: 'One tap',
  auto: 'On its own',
}
/** Accepted moves before Lyra may move things on its own. TrustLevels unlocks at the same count. */
const EARNED_AT = 10

const TAB_NAME: Record<TabId, string> = { today: 'Today', week: 'Week', availability: 'Availability' }

export function placeName(view: View): string {
  if (view.sub?.kind === 'history') return 'Earlier weeks'
  if (view.sub?.kind === 'trust') return 'Trust & autonomy'
  if (view.sub?.kind === 'checks') return `${weekday(view.sub.date)}’s checks`
  return TAB_NAME[view.tab]
}

export interface InspectorProps {
  view: View
  onView: (view: View) => void
  analysis: WeekAnalysis
  quiet: boolean
  /** The check that would have spoken this week, when the person's answers quieted it. */
  quietedHere?: RuleId
  fired: Set<RuleId>
  history: HistoryEntry[]
  trust: TrustLevel
  slots?: SlotComparisonResult
  /** Today: what the answers under the insight taught Lyra. */
  learned: ReactNode
  /** Today: the titles Lyra could not tell. */
  questions: ReactNode
  /** Availability: an assistant proposing times. */
  assistant: ReactNode
}

/**
 * The engine behind whatever the phone shows. It follows the phone: open a tab
 * or a screen there and this panel says what produced it, and what to try.
 */
export function Inspector(p: InspectorProps) {
  const { view } = p
  const onAvailability = view.tab === 'availability' && !view.sub
  return (
    <aside className="pg-hood" aria-labelledby="hood-title">
      <div className="pg-hood__head">
        <h3 id="hood-title" className="pg-h3">
          Under the hood
        </h3>
        <p className="ly-fn ly-c2" aria-live="polite">
          Following <b>{placeName(view)}</b> on the phone.
        </p>
      </div>
      {view.sub?.kind === 'history' ? (
        <HistoryHood history={p.history} />
      ) : view.sub?.kind === 'trust' ? (
        <TrustHood history={p.history} trust={p.trust} />
      ) : view.sub?.kind === 'checks' ? (
        <ChecksHood date={view.sub.date} />
      ) : view.tab === 'week' ? (
        <WeekHood analysis={p.analysis} onView={p.onView} />
      ) : onAvailability ? (
        <RankingHood slots={p.slots} />
      ) : (
        <>
          <TodayHood analysis={p.analysis} quiet={p.quiet} quietedHere={p.quietedHere} fired={p.fired} />
          {p.learned}
          {p.questions}
          <details className="pg-block pg-raw">
            <summary className="ly-fn-s">Raw insight, as the engine returned it</summary>
            <pre>{JSON.stringify(p.analysis.insight, null, 2)}</pre>
          </details>
        </>
      )}
      {/* Stays mounted, so the times and decisions survive a look at another tab. */}
      <div className="pg-hood__keep" hidden={!onAvailability}>
        {p.assistant}
      </div>
    </aside>
  )
}

export function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="pg-block">
      <h4 className="pg-h4">{title}</h4>
      {children}
    </section>
  )
}

export function Fact({ k, children }: { k: string; children: ReactNode }) {
  return (
    <div>
      <dt>{k}</dt>
      <dd>{children}</dd>
    </div>
  )
}

const SEVERITY: Record<string, string> = { critical: 'Critical', warning: 'Warning', info: 'Info' }
const severityWord = (s: string) => SEVERITY[s] ?? s

function TodayHood({
  analysis,
  quiet,
  quietedHere,
  fired,
}: {
  analysis: WeekAnalysis
  quiet: boolean
  quietedHere?: RuleId
  fired: Set<RuleId>
}) {
  const { insight } = analysis
  if (quietedHere)
    return (
      <Block title="What the engine returned">
        <p className="ly-callout">
          {ruleLabel(quietedHere)} still fires this week, but your answers asked Lyra to stay quiet about that
          warning, so the phone shows a quiet week. Forget the answers below to hear it again.
        </p>
      </Block>
    )
  if (quiet)
    return (
      <Block title="What the engine returned">
        <p className="ly-callout">
          Nothing fired. All 11 checks passed, so the phone shows a quiet week instead of an insight.
        </p>
      </Block>
    )
  const also = [...fired].filter(r => r !== insight.ruleId)
  return (
    <Block title="What the engine returned">
      <dl className="pg-facts">
        <Fact k="Check">
          {ruleLabel(insight.ruleId)}
          <code>{insight.ruleId}</code>
        </Fact>
        <Fact k="Severity">{severityWord(insight.severity)}</Fact>
        <Fact k="Confidence">
          <ConfidenceMeter confidence={insight.confidence} />
        </Fact>
        <Fact k="Day">{longDate(insight.affectedDate)}</Fact>
        <Fact k="Also fired">{also.length ? also.map(ruleLabel).join(', ') : 'Nothing else'}</Fact>
        <Fact k="Next in line">
          {analysis.secondaryInsight ? analysis.secondaryInsight.headline : 'Nothing'}
        </Fact>
      </dl>
      <p className="ly-fine">
        The checks run in a fixed order and the first one that fires is the one you hear about. The rest wait
        their turn.
      </p>
    </Block>
  )
}

/** Monday to Friday, plus a weekend day only when something is booked on it. */
function weekDates(analysis: WeekAnalysis): string[] {
  const monday = mondayOf(analysis.days[0]?.date ?? analysis.insight.affectedDate)
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i)).filter(
    (d, i) => i < 5 || analysis.days.some(x => x.date === d && x.events.length > 0),
  )
}

function WeekHood({ analysis, onView }: { analysis: WeekAnalysis; onView: (v: View) => void }) {
  return (
    <>
      <Block title="What each row reads">
        <p className="ly-callout">
          The title counts the days with a check. A row names the week’s insight when it lands that day,
          otherwise the day’s first critical check. Tap a clear day on the phone to see its checks.
        </p>
        <dl className="pg-facts">
          {weekDates(analysis).map(date => {
            const day = analysis.days.find(d => d.date === date)
            const n = day?.events.length ?? 0
            return (
              <Fact key={date} k={`${weekdayShort(date)} ${dayOfMonth(date)}`}>
                {!day || n === 0 ? (
                  <span className="ly-c3">Nothing booked</span>
                ) : day.flags.length === 0 ? (
                  `Clear · ${n} ${n === 1 ? 'event' : 'events'}`
                ) : (
                  <ul className="pg-flags">
                    {day.flags.map(f => (
                      <li key={f.ruleId} data-sev={f.severity}>
                        {ruleLabel(f.ruleId)} <span>{severityWord(f.severity).toLowerCase()}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Fact>
            )
          })}
          {analysis.flags.length > 0 && (
            <Fact k="Whole week">{analysis.flags.map(f => ruleLabel(f.ruleId)).join(', ')}</Fact>
          )}
        </dl>
      </Block>
      <Block title="Beyond this week">
        <p className="ly-callout">Two rows under the week lead out of it. Open them from here as well.</p>
        <div className="pg-row">
          <Button kind="secondary" size="s" onClick={() => onView({ tab: 'week', sub: { kind: 'history' } })}>
            Open Earlier weeks
          </Button>
          <Button kind="secondary" size="s" onClick={() => onView({ tab: 'week', sub: { kind: 'trust' } })}>
            Open Trust & autonomy
          </Button>
        </div>
      </Block>
    </>
  )
}

const hours = (m: number) => (m % 60 === 0 ? `${m / 60}h` : `${Math.floor(m / 60)}h ${m % 60}m`)

function RankingHood({ slots }: { slots?: SlotComparisonResult }) {
  const r = DEFAULT_WHAT_IF_RULES
  return (
    <Block title="How Lyra picked these times">
      <p className="ly-callout">
        The engine ranks every free half hour from Monday to Friday against the rules it holds your week to,
        then shows the three best times on different days. It suggests; nothing is booked.
      </p>
      <dl className="pg-facts">
        <Fact k="Picked">
          {slots ? slots.comparison.slots.map(s => s.slot).join(', ') : 'No time fits without a cost'}
        </Fact>
        <Fact k="Working day">
          {r.dayStart}–{r.dayEnd}
        </Fact>
        <Fact k="Free stretch">At least {hours(r.minFocusMin)} left in the day</Fact>
        <Fact k="No meetings">{r.noMeetingWindows.map(w => `${w.start}–${w.end}`).join(', ')}</Fact>
        <Fact k="Back to back">At most {hours(r.maxMeetingRunMin)}</Fact>
      </dl>
    </Block>
  )
}

function HistoryHood({ history }: { history: HistoryEntry[] }) {
  const count = (o: HistoryEntry['outcome']) => history.filter(h => h.outcome === o).length
  return (
    <Block title="Where these entries come from">
      <p className="ly-callout">
        A few sample weeks from May and June, plus what you do on this page. Confirming a fix on Today adds an
        Acted entry, undoing it marks it Dismissed, and Not useful adds a Wrong one. Wrong entries stay: they
        are what Lyra learns from.
      </p>
      <dl className="pg-facts">
        <Fact k="Entries">{history.length}</Fact>
        <Fact k="Acted">{count('acted')}</Fact>
        <Fact k="Dismissed">{count('dismissed')}</Fact>
        <Fact k="Wrong">{count('wrong')}</Fact>
      </dl>
    </Block>
  )
}

function TrustHood({ history, trust }: { history: HistoryEntry[]; trust: TrustLevel }) {
  const accepted = history.filter(h => h.outcome === 'acted').length
  return (
    <Block title="What unlocks the third level">
      <p className="ly-callout">
        Lyra moves things on its own only after {EARNED_AT} accepted moves. They are the Acted entries in
        History. Confirm a fix on Today to add one.
      </p>
      <dl className="pg-facts">
        <Fact k="Level">{TRUST_LABEL[trust]}</Fact>
        <Fact k="Accepted">
          {Math.min(accepted, EARNED_AT)} of {EARNED_AT}
          {accepted >= EARNED_AT ? ' · unlocked' : ''}
        </Fact>
      </dl>
    </Block>
  )
}

function ChecksHood({ date }: { date: string }) {
  return (
    <Block title={`The 11 checks for ${weekday(date)}`}>
      <p className="ly-callout">
        None of them fired on this day. They run in this order, and the first one that fires is the one you
        hear about. The phone shows the plain words; these are the engine’s names for them.
      </p>
      <ol className="pg-checks">
        {RULES.map(r => (
          <li key={r}>
            <span>{ruleLabel(r)}</span>
            <code>{r}</code>
          </li>
        ))}
      </ol>
    </Block>
  )
}
