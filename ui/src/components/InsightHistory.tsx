import { useState, type CSSProperties } from 'react'
import { Badge, Segmented } from '../primitives'
import { dayOfMonth, monthName, weekdayShort } from '../lib/format'
import type { Tone } from '../lib/rules'
import './InsightHistory.css'

export type Outcome = 'acted' | 'dismissed' | 'wrong'

export interface HistoryEntry {
  id: string
  /** YYYY-MM-DD of the day the insight was about. */
  date: string
  /** What Lyra raised, in its own words. */
  headline: string
  /** What happened next, in the person's terms: "Moved the review to 09:45". */
  action: string
  outcome: Outcome
}

export interface InsightHistoryProps {
  entries: HistoryEntry[]
}

type Filter = 'all' | Outcome

const BADGE: Record<Outcome, [string, Tone]> = {
  acted: ['Acted', 'safe'],
  dismissed: ['Dismissed', 'neutral'],
  wrong: ['Wrong', 'risk'],
}

/** "23 insights since June. You acted on 17." */
export function historyTitle(entries: HistoryEntry[]): string {
  if (entries.length === 0) return 'No insights yet.'
  const first = [...entries].sort((a, b) => a.date.localeCompare(b.date))[0]
  const acted = entries.filter(e => e.outcome === 'acted').length
  const n = entries.length
  return `${n} ${n === 1 ? 'insight' : 'insights'} since ${monthName(first.date)}. You acted on ${acted}.`
}

/**
 * What Lyra raised and what you did about it, newest first, grouped by month.
 * Wrong answers stay in the list: they are what Lyra learns from.
 */
export function InsightHistory({ entries }: InsightHistoryProps) {
  const [filter, setFilter] = useState<Filter>('all')
  const count = (f: Filter) => (f === 'all' ? entries.length : entries.filter(e => e.outcome === f).length)
  const shown = [...entries]
    .filter(e => filter === 'all' || e.outcome === filter)
    .sort((a, b) => b.date.localeCompare(a.date))
  const months: Array<[string, HistoryEntry[]]> = []
  for (const e of shown) {
    const key = monthName(e.date)
    const last = months[months.length - 1]
    if (last && last[0] === key) last[1].push(e)
    else months.push([key, [e]])
  }

  return (
    <div className="ly-history">
      <Segmented
        label="Show"
        value={filter}
        onChange={setFilter}
        options={(['all', 'acted', 'dismissed', 'wrong'] as const).map(f => ({
          value: f,
          label: f === 'all' ? 'All' : BADGE[f][0],
          count: count(f),
        }))}
      />
      {months.length === 0 ? (
        <p className="ly-fn ly-c3" role="status">
          Nothing here yet.
        </p>
      ) : (
        months.map(([month, list]) => (
          <section key={month} className="ly-history__month" aria-label={month}>
            <h3 className="ly-fn ly-c2">{month}</h3>
            <ul className="ly-card ly-hist">
              {list.map((e, k) => (
                <li key={e.id} style={{ '--k': k } as CSSProperties}>
                  <span className="ly-hist__d">
                    <span>{weekdayShort(e.date)}</span>
                    <b>{dayOfMonth(e.date)}</b>
                  </span>
                  <span className="ly-hist__w">
                    <b>{e.headline}</b>
                    <span>{e.action}</span>
                  </span>
                  <Badge tone={BADGE[e.outcome][1]}>{BADGE[e.outcome][0]}</Badge>
                </li>
              ))}
            </ul>
          </section>
        ))
      )}
    </div>
  )
}
