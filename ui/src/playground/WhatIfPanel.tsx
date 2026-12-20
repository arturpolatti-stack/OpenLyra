import { useMemo, useState } from 'react'
import type { CalendarEvent } from '@engine/rulesEngine'
import { createMemoryStorage, type KeyValueStore } from '@engine/storage'
import {
  correctDecision,
  forgetDecision,
  getDecisions,
  recordDecision,
  resetDecisions,
  rulesToRevisit,
  type Decision,
  type DecisionChoice,
} from '@engine/decisions'
import { getPersonRuleOverrides, getRuleChanges, resetPersonRules, setPersonRules } from '@engine/personRules'
import { answerRevisit, proposeRelaxation, type RevisitAnswer } from '@engine/ruleRevisit'
import { DEFAULT_WHAT_IF_RULES, type Impact, type WhatIfRules } from '@engine/whatIf'
import { SlotComparison } from '../components'
import { Badge, Button } from '../primitives'
import { compareKeeping, withStore, type SlotInput } from './analyze'
import { describeRevisit } from './revisit'

const FOCUS_CHOICES = [60, 90, 120, 180]
const RUN_CHOICES = [120, 180, 240]
const LUNCH = { start: '12:00', end: '13:00' }

const minutes = (m: number) => {
  const h = Math.floor(m / 60)
  const r = m % 60
  return h === 0 ? `${r} min` : r === 0 ? `${h}h` : `${h}h ${r}m`
}
/** The usual choices plus whatever the person's rule is now (an answer can land between them). */
const withCurrent = (choices: number[], now: number) => [...new Set([...choices, now])].sort((a, b) => a - b)

const CHOICE_LABEL: Record<DecisionChoice, string> = {
  accepted: 'Accepted',
  declined: 'Declined',
  exception: 'Exception',
}
const FIELD_LABEL: Partial<Record<keyof WhatIfRules, string>> = {
  minFocusMin: 'Free stretch',
  maxMeetingRunMin: 'Back-to-back meetings',
  noMeetingWindows: 'No-meeting window',
}
const sameSlot = (a: Decision['slot'], b: SlotInput) =>
  a.date === b.date && a.startTime === b.startTime && a.endTime === b.endTime

function formatChange(field: keyof WhatIfRules, value: unknown): string {
  if (value === null || value === undefined) value = DEFAULT_WHAT_IF_RULES[field] // it was still the default
  if (typeof value === 'number') return minutes(value)
  if (Array.isArray(value))
    return value.length === 0 ? 'none' : value.map(w => `${w.start}–${w.end}`).join(', ')
  return `${field}: ${String(value)}`
}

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

/** Everything the panel shows from its store: the person's rules, decisions, rules to revisit and the log. */
function readStore(store: KeyValueStore) {
  return withStore(store, () => ({
    rules: { ...DEFAULT_WHAT_IF_RULES, ...getPersonRuleOverrides() } as WhatIfRules,
    decisions: getDecisions(),
    revisits: rulesToRevisit().map(r => ({ ...r, relaxation: proposeRelaxation(r.rule) })),
    changes: getRuleChanges(),
  }))
}

function startingSlots(dates: string[]): SlotInput[] {
  return [
    { date: dates[0], startTime: '11:00', endTime: '11:30' },
    { date: dates[2], startTime: '10:00', endTime: '10:30' },
    { date: dates[4], startTime: '16:30', endTime: '17:00' },
  ]
}

/**
 * "What happens to the day if the meeting goes here?" Three candidate times against the chosen week and
 * the person's three rules, and what they decide about each: accept, decline, or accept anyway (an
 * exception, for that time only). Decisions can be changed or forgotten; after three exceptions to the same
 * rule Lyra asks whether it still holds. All of it lives in this page (one in-memory store): nothing is
 * stored in the browser, sent or booked.
 */
export function WhatIfPanel({ events, slots: initial }: { events: CalendarEvent[]; slots?: SlotInput[] }) {
  const dates = useMemo(() => workWeek(events), [events])
  const [slots, setSlots] = useState<SlotInput[]>(() => initial ?? startingSlots(dates))
  // The panel's own store, made once. What it holds is read after each change, so render reads plain values.
  const [store] = useState(createMemoryStorage)
  const [saved, setSaved] = useState(() => readStore(store))
  const { rules, decisions, revisits, changes } = saved
  /** Runs a change against the panel's store, then reads the store again. */
  const change = (fn: () => void) => {
    withStore(store, fn)
    setSaved(readStore(store))
  }
  // The comparison reads only the rules, so it takes them as they are now.
  const result = useMemo(
    () => withStore(store, () => compareKeeping(events, slots, rules)),
    [store, events, slots, rules],
  )

  const set = (i: number, patch: Partial<SlotInput>) =>
    setSlots(all => all.map((s, k) => (k === i ? { ...s, ...patch } : s)))
  const setRule = (patch: Partial<WhatIfRules>) => change(() => setPersonRules(patch, 'person'))
  const decide = (impact: Impact, choice: DecisionChoice) =>
    change(() => {
      const existing = getDecisions().find(d => sameSlot(d.slot, impact.slot))
      if (existing) correctDecision(existing.id, choice)
      else recordDecision(impact, choice)
    })
  const answer = (rule: Parameters<typeof answerRevisit>[0], a: RevisitAnswer) =>
    change(() => answerRevisit(rule, a))
  const forget = (id: string) => change(() => forgetDecision(id))
  const resetAll = () =>
    change(() => {
      resetDecisions()
      resetPersonRules()
    })

  const decisionFor = (slot: SlotInput) => decisions.find(d => sameSlot(d.slot, slot))
  const keepLunch = rules.noMeetingWindows.length > 0

  return (
    <section aria-labelledby="whatif-title" className="pg-block pg-whatif">
      <h4 id="whatif-title" className="pg-h4">
        An assistant asks
      </h4>
      <p className="ly-quote">“What if the meeting goes here?”</p>
      <p className="ly-callout">
        Lyra has no chat box. An assistant you already use asks it over MCP, and Lyra answers with the same
        checks it runs on your week. Here you play the assistant: move the three times or change your rules,
        then decide. Lyra never books or moves anything.
      </p>

      <fieldset className="pg-rules">
        <legend className="ly-fn-s ly-c2">Your rules</legend>
        <label>
          Keep a free stretch of at least{' '}
          <select value={rules.minFocusMin} onChange={e => setRule({ minFocusMin: Number(e.target.value) })}>
            {withCurrent(FOCUS_CHOICES, rules.minFocusMin).map(m => (
              <option key={m} value={m}>
                {m} min
              </option>
            ))}
          </select>
        </label>
        <label>
          <input
            type="checkbox"
            checked={keepLunch}
            onChange={e => setRule({ noMeetingWindows: e.target.checked ? [LUNCH] : [] })}
          />{' '}
          No meetings 12:00–13:00
        </label>
        <label>
          At most{' '}
          <select
            value={rules.maxMeetingRunMin}
            onChange={e => setRule({ maxMeetingRunMin: Number(e.target.value) })}
          >
            {withCurrent(RUN_CHOICES, rules.maxMeetingRunMin).map(m => (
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
        <p className="ly-fn ly-c2" role="alert">
          {result.skipped === 1 ? 'One time is' : `${result.skipped} times are`} left out: the end has to be
          after the start.
        </p>
      )}

      {revisits.map(r => {
        const text = describeRevisit(r.rule, r.count, rules, r.relaxation)
        return (
          <div
            key={r.rule}
            className="ly-card pg-revisit"
            role="group"
            aria-label="Does this rule still hold?"
          >
            <p className="ly-fn-s ly-c2">Does this rule still hold?</p>
            <p className="ly-sub">{text.question}</p>
            {text.suggestion && <p className="ly-fn ly-c2">{text.suggestion}</p>}
            <div className="pg-actions">
              <Button kind="secondary" size="s" onClick={() => answer(r.rule, 'keep')}>
                Keep it
              </Button>
              <Button
                kind="secondary"
                size="s"
                disabled={!r.relaxation}
                onClick={() => answer(r.rule, 'relax')}
              >
                Relax it
              </Button>
              <Button kind="secondary" size="s" onClick={() => answer(r.rule, 'off')}>
                Turn it off
              </Button>
            </div>
          </div>
        )
      })}

      <SlotComparison
        comparison={result.comparison}
        renderActions={i => {
          const impact = result.impacts[i]
          if (!impact) return null
          const chosen = decisionFor(impact.slot)?.choice
          const choices: DecisionChoice[] =
            impact.verdict === 'clean' ? ['accepted', 'declined'] : ['accepted', 'declined', 'exception']
          return (
            <div
              className="pg-actions"
              role="group"
              aria-label={`Your decision for ${result.comparison.slots[i].slot}`}
            >
              {choices.map(c => (
                <Button
                  key={c}
                  kind="secondary"
                  size="s"
                  aria-pressed={chosen === c}
                  onClick={() => decide(impact, c)}
                >
                  {c === 'accepted' ? 'Accept' : c === 'declined' ? 'Decline' : 'Accept anyway'}
                </Button>
              ))}
            </div>
          )
        }}
      />

      <div className="pg-decisions">
        <p className="ly-fn-s ly-c2">Your decisions</p>
        {decisions.length === 0 ? (
          <p className="ly-fn ly-c2">None yet. Pick Accept, Decline or Accept anyway under a time.</p>
        ) : (
          <ul>
            {decisions.map(d => (
              <li key={d.id}>
                <span>
                  {label(d.slot.date)} {d.slot.startTime}–{d.slot.endTime}
                </span>{' '}
                <Badge
                  tone={d.choice === 'exception' ? 'risk' : d.choice === 'accepted' ? 'safe' : 'neutral'}
                >
                  {CHOICE_LABEL[d.choice]}
                </Badge>
                {d.corrections.length > 0 && (
                  <span className="ly-fn ly-c2">
                    {' '}
                    changed from {CHOICE_LABEL[d.corrections[0].from].toLowerCase()}
                  </span>
                )}{' '}
                {(['accepted', 'declined', 'exception'] as const)
                  .filter(c => c !== d.choice && (c !== 'exception' || d.said !== 'clean'))
                  .map(c => (
                    <Button
                      key={c}
                      kind="link"
                      size="s"
                      aria-label={`Change to ${c} for ${label(d.slot.date)} ${d.slot.startTime}`}
                      onClick={() => {
                        change(() => correctDecision(d.id, c))
                      }}
                    >
                      {c}
                    </Button>
                  ))}
                <Button
                  kind="link"
                  size="s"
                  aria-label={`Forget ${label(d.slot.date)} ${d.slot.startTime}`}
                  onClick={() => forget(d.id)}
                >
                  forget
                </Button>
              </li>
            ))}
          </ul>
        )}
        {changes.length > 0 && (
          <ul className="ly-fn ly-c2" aria-label="Rules changed">
            {changes.slice(0, 3).map((c, i) => (
              <li key={i}>
                {FIELD_LABEL[c.field] ?? c.field}: {formatChange(c.field, c.from)} →{' '}
                {formatChange(c.field, c.to)}
                {c.via === 'revisit' ? ' (your answer)' : ''}
              </li>
            ))}
          </ul>
        )}
        <p className="ly-fn ly-c2">
          Stays on this page; nothing is uploaded.{' '}
          {(decisions.length > 0 || changes.length > 0) && (
            <Button kind="link" size="s" onClick={resetAll}>
              Forget decisions and rule changes
            </Button>
          )}
        </p>
      </div>
    </section>
  )
}
