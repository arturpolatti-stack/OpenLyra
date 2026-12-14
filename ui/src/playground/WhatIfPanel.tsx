import { useMemo, useState } from 'react'
import type { CalendarEvent } from '@engine/rulesEngine'
import { SlotComparison } from '../components'
import { compareFresh, type SlotInput } from './analyze'

const FOCUS_CHOICES = [60, 90, 120, 180]
const RUN_CHOICES = [120, 180, 240]

const label = (date: string) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' })

/** Monday to Friday of the week the first event is in, so a time can go on a day with nothing in it. */
function workWeek(events: CalendarEvent[]): string[] {
  const first = events.map(e => e.date).sort()[0] ?? new Date().toISOString().slice(0, 10)
  const day = new Date(`${first}T12:00:00Z`)
  const monday = new Date(day.getTime() - ((day.getUTCDay() + 6) % 7) * 86_400_000)
  return Array.from({ length: 5 }, (_, i) =>
    new Date(monday.getTime() + i * 86_400_000).toISOString().slice(0, 10),
  )
}

function startingSlots(dates: string[]): SlotInput[] {
  return [
    { date: dates[0], startTime: '11:00', endTime: '11:30' },
    { date: dates[2], startTime: '10:00', endTime: '10:30' },
    { date: dates[4], startTime: '16:30', endTime: '17:00' },
  ]
}

/**
 * "What happens to the day if the meeting goes here?" Three candidate times
 * against the chosen week and the person's three rules. Everything runs in the
 * page; nothing is stored, sent or booked.
 */
export function WhatIfPanel({ events, slots: initial }: { events: CalendarEvent[]; slots?: SlotInput[] }) {
  const dates = useMemo(() => workWeek(events), [events])
  const [slots, setSlots] = useState<SlotInput[]>(() => initial ?? startingSlots(dates))
  const [minFocusMin, setMinFocus] = useState(120)
  const [maxMeetingRunMin, setMaxRun] = useState(180)
  const [keepLunch, setKeepLunch] = useState(true)

  const result = useMemo(
    () =>
      compareFresh(events, slots, {
        minFocusMin,
        maxMeetingRunMin,
        noMeetingWindows: keepLunch ? [{ start: '12:00', end: '13:00' }] : [],
      }),
    [events, slots, minFocusMin, maxMeetingRunMin, keepLunch],
  )

  const set = (i: number, patch: Partial<SlotInput>) =>
    setSlots(all => all.map((s, k) => (k === i ? { ...s, ...patch } : s)))

  return (
    <section aria-labelledby="whatif-title" className="pg-whatif">
      <h2 id="whatif-title" className="ly-eyebrow" data-tone="muted">
        What if the meeting goes here?
      </h2>
      <p className="ly-lead pg-lede">
        Three times an assistant might propose, held against your three rules. Lyra says what each one does to
        the day. It never books or moves anything.
      </p>

      <fieldset className="pg-rules">
        <legend className="ly-eyebrow" data-tone="muted">
          Your rules
        </legend>
        <label>
          Keep a free stretch of at least{' '}
          <select value={minFocusMin} onChange={e => setMinFocus(Number(e.target.value))}>
            {FOCUS_CHOICES.map(m => (
              <option key={m} value={m}>
                {m} min
              </option>
            ))}
          </select>
        </label>
        <label>
          <input type="checkbox" checked={keepLunch} onChange={e => setKeepLunch(e.target.checked)} /> No
          meetings 12:00–13:00
        </label>
        <label>
          At most{' '}
          <select value={maxMeetingRunMin} onChange={e => setMaxRun(Number(e.target.value))}>
            {RUN_CHOICES.map(m => (
              <option key={m} value={m}>
                {m} min
              </option>
            ))}
          </select>{' '}
          of back-to-back meetings
        </label>
      </fieldset>

      <div className="pg-slotrows">
        {slots.map((s, i) => (
          <div key={i} className="pg-slotrow">
            <select
              aria-label={`Day for time ${i + 1}`}
              value={s.date}
              onChange={e => set(i, { date: e.target.value })}
            >
              {dates.map(d => (
                <option key={d} value={d}>
                  {label(d)}
                </option>
              ))}
            </select>
            <input
              type="time"
              aria-label={`Start of time ${i + 1}`}
              value={s.startTime}
              onChange={e => set(i, { startTime: e.target.value })}
            />
            <input
              type="time"
              aria-label={`End of time ${i + 1}`}
              value={s.endTime}
              onChange={e => set(i, { endTime: e.target.value })}
            />
          </div>
        ))}
      </div>

      {result.skipped > 0 && (
        <p className="ly-logic" role="alert">
          {result.skipped === 1 ? 'One time is' : `${result.skipped} times are`} left out: the end has to be
          after the start.
        </p>
      )}
      <SlotComparison comparison={result.comparison} />
    </section>
  )
}
