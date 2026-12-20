import { useId, type CSSProperties } from 'react'
import type { CalendarEvent, DayAnalysis, WeekAnalysis } from '@engine/rulesEngine'
import { addDays, countWord, dayOfMonth, mondayOf, toMinutes, weekdayShort } from '../lib/format'
import { ruleLabel } from '../lib/rules'
import { stagger } from '../lib/stagger'

export interface WeekOverviewProps {
  analysis: WeekAnalysis
  /** YYYY-MM-DD. That day's reason line starts with "Today". */
  today?: string
  /** A line above the title, e.g. "Read today at 07:30". */
  readAt?: string
  /** When given, each day opens. Days without events stay plain rows. */
  onOpenDay?: (date: string) => void
}

interface Row {
  date: string
  day?: DayAnalysis
  tone?: 'risk' | 'safe'
  why: string
  dim: boolean
}

const H = (t: string) => toMinutes(t) / 60

/** Mondays to Fridays, plus a weekend day only when something is booked on it. */
function weekDates(analysis: WeekAnalysis): string[] {
  const first = analysis.days[0]?.date ?? analysis.insight.affectedDate
  const monday = mondayOf(first)
  const dates = Array.from({ length: 7 }, (_, i) => addDays(monday, i))
  return dates.filter((d, i) => i < 5 || analysis.days.some(x => x.date === d && x.events.length > 0))
}

/** The events behind the check the row names, and whether that check is critical. */
function leadOf(day: DayAnalysis, analysis: WeekAnalysis): { ids: Set<string>; critical: boolean } {
  const { insight } = analysis
  if (insight.affectedDate === day.date && insight.affectedEventIds.length > 0) {
    return { ids: new Set(insight.affectedEventIds), critical: insight.severity === 'critical' }
  }
  const top = day.flags.find(f => f.severity === 'critical') ?? day.flags[0]
  return { ids: new Set(top?.eventIds ?? []), critical: top?.severity === 'critical' }
}

function rowFor(date: string, analysis: WeekAnalysis, today?: string): Row {
  const day = analysis.days.find(d => d.date === date)
  const prefix = date === today ? 'Today · ' : ''
  if (!day || day.events.length === 0) return { date, day, why: `${prefix}Nothing booked`, dim: true }
  const top =
    analysis.insight.affectedDate === date && analysis.insight.affectedEventIds.length > 0
      ? analysis.insight.ruleId
      : (day.flags.find(f => f.severity === 'critical') ?? day.flags[0])?.ruleId
  if (top) return { date, day, tone: 'risk', why: `${prefix}${ruleLabel(top)}`, dim: false }
  const n = day.events.length
  return {
    date,
    day,
    tone: undefined,
    why: `${prefix}Clear · ${n} ${n === 1 ? 'event' : 'events'}`,
    dim: false,
  }
}

/**
 * The week as one strip per day, so the days that need you stand out before
 * you read a word. The title counts them; each reason names the check that
 * fired, in plain words.
 */
export function WeekOverview({ analysis, today, readAt, onOpenDay }: WeekOverviewProps) {
  const titleId = useId()
  const dates = weekDates(analysis)
  const rows = dates.map(d => rowFor(d, analysis, today))
  const need = rows.filter(r => r.tone === 'risk').length
  const timed = analysis.days.flatMap(d => d.events).filter(e => !e.isAllDay)
  const from = Math.min(8, ...timed.map(e => Math.floor(H(e.startTime))))
  const to = Math.max(18, ...timed.map(e => Math.ceil(H(e.endTime))))
  const pct = (h: number) => ((h - from) / (to - from)) * 100
  const ticks = Array.from({ length: Math.floor((to - from) / 4) + 1 }, (_, i) => from + i * 4).filter(
    h => h < to,
  )

  const strip = (row: Row, i: number) => {
    const lead = row.day ? leadOf(row.day, analysis) : { ids: new Set<string>(), critical: false }
    const kind = (e: CalendarEvent) =>
      e.isPending ? 'pending' : lead.ids.has(e.id) ? (lead.critical ? 'risk' : 'risk-o') : undefined
    return (
      <span className="ly-strip" aria-hidden="true" style={{ '--dd': `${380 + i * 60}ms` } as CSSProperties}>
        {(row.day?.events ?? [])
          .filter(e => !e.isAllDay)
          .map((e, k) => (
            <i
              key={e.id}
              data-kind={kind(e)}
              style={
                {
                  left: `${pct(H(e.startTime))}%`,
                  width: `calc(${pct(H(e.endTime)) - pct(H(e.startTime))}% - 2px)`,
                  '--k': k,
                } as CSSProperties
              }
            />
          ))}
      </span>
    )
  }

  return (
    <section className="ly-week" aria-labelledby={titleId}>
      {readAt && (
        <p className="ly-dateline" {...stagger(0)}>
          {readAt}
        </p>
      )}
      <h2 className="ly-title" id={titleId} {...stagger(1)}>
        {need === 0
          ? 'Nothing needs you this week.'
          : `${countWord(need)} ${need === 1 ? 'day needs' : 'days need'} you this week.`}
      </h2>
      <div className="ly-week__axis" aria-hidden="true" {...stagger(2)}>
        {ticks.map((h, i) => (
          <span key={h} data-edge={i === 0 ? 'l' : undefined} style={{ left: `${pct(h)}%` }}>
            {String(h).padStart(2, '0')}:00
          </span>
        ))}
      </div>
      <ul className="ly-days">
        {rows.map((r, i) => {
          const body = (
            <>
              <span className="ly-day__l">
                <b>{weekdayShort(r.date)}</b>
                <span>{dayOfMonth(r.date)}</span>
              </span>
              <span className="ly-day__m">
                {strip(r, i)}
                <span className="ly-day__why" data-tone={r.tone}>
                  {r.tone && <i aria-hidden="true" />}
                  {r.why}
                </span>
              </span>
            </>
          )
          const open = onOpenDay && r.day && r.day.events.length > 0
          return (
            <li
              key={r.date}
              className="ly-day"
              data-hot={r.tone === 'risk' || undefined}
              data-dim={r.dim || undefined}
              {...stagger(3 + i)}
            >
              {open ? (
                <button
                  type="button"
                  onClick={() => onOpenDay(r.date)}
                  aria-label={`${weekdayShort(r.date)} ${dayOfMonth(r.date)}: ${r.why}`}
                >
                  {body}
                  <Chevron />
                </button>
              ) : (
                <div>{body}</div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

export function Chevron() {
  return (
    <svg className="ly-chev" viewBox="0 0 7 13" aria-hidden="true">
      <path d="M1 1l5 5.5L1 12" />
    </svg>
  )
}
