/**
 * Decision benchmark: 26 weeks where the question is not only "is something wrong?" but "what should the
 * person do about it?". Written, with the labels, before `decide` existed and before running the engine on
 * any of them. Same caveat as the other sets: hand-written by the maintainers, not real calendars.
 *
 * Event lines are those of `weeks.ts`, with facts the calendar would know after the title:
 *   [mine] the person organises it · [theirs] somebody else does · [optional] · [maybe] answered "maybe"
 *
 * `accept` lists every first choice a sensible assistant could defend, as `kind:title` (two changes joined
 * with ` + `, in any order). `none` means the honest answer is that nothing the person can change would fix
 * it. `never` lists events it must not touch, whatever it says.
 */

import type { ChangeKind } from '../decide'
import type { CalendarEvent, RuleId } from '../types'
import { DATES, type Day } from './weeks'

export type Accepted = `${ChangeKind}:${string}`

export interface DecisionCase {
  id: string
  situation: string
  days: Partial<Record<Day, readonly string[]>>
  expected:
    | { speak: false }
    | { speak: true; rules: readonly RuleId[]; accept: readonly Accepted[]; never?: readonly string[] }
}

export const DECISIONS_4: readonly DecisionCase[] = [
  // ── One change is enough, and moving is not always the kindest one ─────────
  {
    id: 'd-optional-in-wall',
    situation: 'Four meetings in a row; the third is optional and somebody else runs it.',
    days: {
      tue: [
        '09:00-10:00 Roadmap (5) [theirs]',
        '10:00-11:00 Budget check (4) [theirs]',
        '11:00-12:00 Guild catch-up (9) [theirs] [optional]',
        '12:00-13:00 Vendor call (3) [theirs]',
      ],
    },
    expected: { speak: true, rules: ['insufficient_recovery'], accept: ['decline:Guild catch-up'] },
  },
  {
    id: 'd-tentative-overlap',
    situation: 'A meeting the person answered "maybe" sits on top of one they accepted.',
    days: { thu: ['14:00-15:00 Pricing review (5) [theirs]', '14:00-15:00 Brand sync (6) [theirs] [maybe]'] },
    expected: {
      speak: true,
      rules: ['overcommitment'],
      accept: ['decline:Brand sync'],
      never: ['Pricing review'],
    },
  },
  {
    id: 'd-own-long-review',
    situation: 'Three and a half hours without a pause; the long one in the middle is the person’s own.',
    days: {
      wed: [
        '09:00-10:00 Standup and triage (6) [theirs]',
        '10:00-11:30 Design critique (3) [mine]',
        '11:30-12:30 Partner sync (4) [theirs]',
      ],
    },
    expected: {
      speak: true,
      rules: ['insufficient_recovery'],
      accept: ['shorten:Design critique', 'move:Design critique'],
      never: ['Partner sync', 'Standup and triage'],
    },
  },
  {
    id: 'd-small-overlap',
    situation: 'The person’s own session runs half an hour into the next meeting.',
    days: { mon: ['10:00-11:30 Research readout (4) [mine]', '11:00-12:00 Finance check (5) [theirs]'] },
    expected: {
      speak: true,
      rules: ['overcommitment'],
      accept: ['shorten:Research readout', 'move:Research readout'],
      never: ['Finance check'],
    },
  },
  {
    id: 'd-across-town',
    situation: 'The person’s own meeting ends as the next begins, across town.',
    days: {
      fri: [
        '10:00-11:00 Site walk-through (3) [mine] {Rua Augusta 100}',
        '11:00-12:00 Landlord meeting (2) [theirs] {Av. Paulista 900}',
      ],
    },
    expected: {
      speak: true,
      rules: ['impossible_transition'],
      accept: ['shorten:Site walk-through', 'move:Site walk-through'],
      never: ['Landlord meeting'],
    },
  },
  {
    id: 'd-late-own-session',
    situation: 'A full day that ends with the person’s own session at 9pm.',
    days: {
      tue: [
        '09:00-11:00 Write the proposal [mine]',
        '13:00-15:00 Customer interviews (3) [theirs]',
        '15:30-17:30 Analysis [mine]',
        '20:00-21:30 Release notes [mine]',
      ],
    },
    expected: { speak: true, rules: ['late_day_spill', 'overcommitment'], accept: ['move:Release notes'] },
  },
  {
    id: 'd-solo-before-people',
    situation: 'Eight hours of work: a solo block and three meetings with others.',
    days: {
      mon: [
        '08:30-10:30 Expense report [mine]',
        '11:00-12:30 Quarter planning (6) [mine]',
        '13:30-15:30 Interviews (4) [mine]',
        '16:00-18:30 Migration plan [mine]',
      ],
    },
    expected: {
      speak: true,
      rules: ['overcommitment'],
      accept: ['move:Expense report', 'move:Migration plan'],
      never: ['Quarter planning', 'Interviews'],
    },
  },
  // ── The person cannot move it, but they can ask ───────────────────────────
  {
    id: 'd-ask-smaller',
    situation: 'Two meetings run by other people at the same time: one with two people, one with twelve.',
    days: { wed: ['15:00-16:00 Catch-up with Bia (2) [theirs]', '15:00-16:00 Company update (12) [theirs]'] },
    expected: {
      speak: true,
      rules: ['overcommitment'],
      accept: ['ask:Catch-up with Bia'],
      never: ['Company update'],
    },
  },
  {
    id: 'd-own-not-theirs',
    situation: 'The same clash, but one of the two is the person’s own.',
    days: { wed: ['15:00-16:00 Portfolio review (4) [mine]', '15:00-16:00 Catch-up with Rui (2) [theirs]'] },
    expected: {
      speak: true,
      rules: ['overcommitment'],
      accept: ['move:Portfolio review'],
      never: ['Catch-up with Rui'],
    },
  },
  // ── Two changes, only because one is not enough ───────────────────────────
  {
    id: 'd-two-optional',
    situation: 'Six hours of meetings, two of them optional.',
    days: {
      thu: [
        '09:00-10:30 Architecture forum (10) [theirs] [optional]',
        '11:00-12:30 Contract review (4) [theirs]',
        '13:30-15:00 Growth forum (10) [theirs] [optional]',
        '15:30-17:30 Hiring loop (5) [theirs]',
      ],
    },
    expected: {
      speak: true,
      rules: ['meeting_saturation'],
      accept: ['decline:Architecture forum + decline:Growth forum' as Accepted],
      never: ['Contract review', 'Hiring loop'],
    },
  },
  {
    id: 'd-optional-and-own',
    situation: 'Seven hours of meetings: one optional, one the person’s own, the rest fixed by others.',
    days: {
      tue: [
        '09:00-11:00 Board meeting (9) [theirs]',
        '11:30-13:00 Community call (15) [theirs] [optional]',
        '14:00-15:30 Mentoring circle (3) [mine]',
        '16:00-18:00 Audit walkthrough (9) [theirs]',
      ],
    },
    expected: {
      speak: true,
      rules: ['meeting_saturation'],
      accept: ['decline:Community call + move:Mentoring circle' as Accepted],
      never: ['Board meeting', 'Audit walkthrough'],
    },
  },
  // ── Patterns over the week ────────────────────────────────────────────────
  {
    id: 'd-three-evenings',
    situation: 'Three evening sessions; one of them is only the person’s own notes.',
    days: {
      mon: ['10:00-11:00 Team sync (5) [theirs]', '20:00-21:00 Tokyo call (6) [theirs]'],
      wed: ['10:00-11:00 Planning (5) [theirs]', '20:00-21:00 Interview notes [mine]'],
      thu: ['20:00-21:00 Tokyo follow-up (6) [theirs]'],
    },
    expected: {
      speak: true,
      rules: ['bad_week_shape'],
      accept: ['move:Interview notes'],
      never: ['Tokyo call', 'Tokyo follow-up'],
    },
  },
  {
    id: 'd-saturday-slides',
    situation: 'Three hours of the person’s own slides on Saturday, with a light Thursday and Friday.',
    days: {
      mon: ['10:00-12:00 Offsite recap (6) [theirs]'],
      wed: ['14:00-16:00 Data review (4) [theirs]'],
      sat: ['10:00-13:00 Slides for the talk [mine]'],
    },
    expected: { speak: true, rules: ['bad_week_shape'], accept: ['move:Slides for the talk'] },
  },
  // ── It cannot be solved, but it can be better, or the honest answer is no ──
  {
    id: 'd-ease-nine-hours',
    situation: 'Nine hours of meetings; only one, of two hours, is the person’s to move.',
    days: {
      wed: [
        '08:00-10:00 Board meeting (9) [theirs]',
        '10:30-12:30 Investor update (9) [theirs]',
        '13:30-15:30 Portfolio walkthrough (4) [mine]',
        '16:00-19:00 Quarterly business review (12) [theirs]',
      ],
    },
    expected: {
      speak: true,
      rules: ['meeting_saturation'],
      accept: ['move:Portfolio walkthrough'],
      never: ['Board meeting', 'Investor update', 'Quarterly business review'],
    },
  },
  {
    id: 'd-all-fixed',
    situation: 'Two large fixed sessions back to back, all day.',
    days: { thu: ['09:00-13:00 Annual audit (14) [theirs]', '13:00-17:00 Safety training (20) [theirs]'] },
    expected: {
      speak: true,
      rules: ['insufficient_recovery', 'meeting_saturation', 'overcommitment'],
      accept: [],
    },
  },
  {
    id: 'd-surgery-stays',
    situation: 'A meeting of the person’s own overlaps the doctor.',
    days: {
      tue: [
        '10:00-11:00 Sprint demo (4) [mine] {Rua Bela Cintra 20}',
        '11:00-12:00 Dentist {Rua dos Pinheiros 420}',
      ],
    },
    expected: {
      speak: true,
      rules: ['impossible_transition'],
      accept: ['move:Sprint demo', 'shorten:Sprint demo'],
      never: ['Dentist'],
    },
  },
  // ── A long run hidden by a pause somewhere else ───────────────────────────
  {
    id: 'd-hidden-run',
    situation: 'Five meetings from nine to two without a pause, then a break, then one more.',
    days: {
      mon: [
        '09:00-10:00 Support review (3) [theirs]',
        '10:00-11:00 Copy review (3) [mine]',
        '11:00-11:45 Legal check (3) [theirs]',
        '11:45-13:00 Launch room (3) [theirs]',
        '14:30-15:00 Wrap-up (3) [theirs]',
      ],
    },
    expected: {
      speak: true,
      rules: ['insufficient_recovery', 'fragmentation'],
      accept: ['move:Copy review', 'shorten:Copy review'],
    },
  },
  {
    id: 'd-hidden-run-pt',
    situation: 'Quatro reuniões seguidas a tarde toda, depois de uma manhã livre com um café cedo.',
    days: {
      wed: [
        '08:30-09:00 Alinhamento (3) [theirs]',
        '13:00-14:00 Revisão de contrato (4) [theirs]',
        '14:00-15:00 Reunião de produto (4) [mine]',
        '15:00-16:00 Conversa com fornecedor (3) [theirs]',
        '16:00-17:15 Revisão de métricas (4) [theirs]',
      ],
    },
    expected: {
      speak: true,
      rules: ['insufficient_recovery', 'meeting_saturation', 'fragmentation'],
      accept: ['move:Reunião de produto', 'shorten:Reunião de produto'],
      never: ['Alinhamento'],
    },
  },
  // ── Silence is right: a cleverer engine must not become a nagging one ─────
  {
    id: 'd-quiet-morning-block',
    situation: 'Three hours of meetings before lunch, then a free afternoon.',
    days: {
      tue: [
        '09:00-10:00 Sales sync (4) [theirs]',
        '10:30-11:30 Mock review (3) [mine]',
        '12:00-12:30 Check-in (2) [mine]',
      ],
    },
    expected: { speak: false },
  },
  {
    id: 'd-quiet-optional',
    situation: 'A light day with an optional meeting. Nothing to decline for.',
    days: {
      thu: ['10:00-11:00 Team sync (5) [theirs]', '15:00-16:00 Guild catch-up (9) [theirs] [optional]'],
    },
    expected: { speak: false },
  },
  {
    id: 'd-quiet-long-workshop',
    situation: 'One four-hour workshop, alone on its day.',
    days: { fri: ['09:00-13:00 Workshop de visão (6) [theirs]'] },
    expected: { speak: false },
  },
  {
    id: 'd-quiet-solo-writing',
    situation: 'Two long solo blocks with a short call between.',
    days: {
      mon: [
        '09:00-11:30 Write chapter two [mine]',
        '11:30-12:00 Quick call (2) [theirs]',
        '14:00-16:30 Edit chapter one [mine]',
      ],
    },
    expected: { speak: false },
  },
  {
    id: 'd-quiet-run-then-rest',
    situation: 'Three short meetings in a row, two hours in all, and an open afternoon.',
    days: {
      wed: [
        '09:00-09:30 Standup (6) [theirs]',
        '09:30-10:15 Triage (4) [theirs]',
        '10:15-11:00 Demo dry run (3) [mine]',
        '15:00-15:30 1:1 with Ana (2) [mine]',
      ],
    },
    expected: { speak: false },
  },
  {
    id: 'd-quiet-one-saturday-hour',
    situation: 'A normal week and one hour on Saturday.',
    days: { tue: ['10:00-12:00 Planning (5) [theirs]'], sat: ['10:00-11:00 Read the brief [mine]'] },
    expected: { speak: false },
  },
  // ── Where it goes matters as much as what goes ────────────────────────────
  {
    id: 'd-not-the-busy-day',
    situation: 'A full Monday; Tuesday is nearly full too, Wednesday is empty.',
    days: {
      mon: [
        '09:00-10:30 Campaign review (4) [mine]',
        '11:00-12:30 Agency call (3) [theirs]',
        '13:30-15:00 Budget round (4) [theirs]',
        '15:30-17:00 Press prep (3) [theirs]',
      ],
      tue: ['09:00-10:30 Contract talks (3) [theirs]', '13:00-15:00 Panel (4) [theirs]'],
    },
    expected: { speak: true, rules: ['meeting_saturation'], accept: ['move:Campaign review'] },
  },
  {
    id: 'd-many-small',
    situation: 'Seven short check-ins spread over the day; two are the person’s own.',
    days: {
      thu: [
        '09:00-09:20 Check A (2) [theirs]',
        '10:00-10:20 Check B (2) [theirs]',
        '11:00-11:20 Check C (2) [mine]',
        '13:00-13:20 Check D (2) [theirs]',
        '14:00-14:20 Check E (2) [theirs]',
        '15:00-15:20 Check F (2) [mine]',
        '16:00-16:20 Check G (2) [theirs]',
      ],
    },
    expected: {
      speak: true,
      rules: ['fragmentation'],
      accept: ['move:Check C', 'move:Check F', 'move:Check C + move:Check F' as Accepted],
    },
  },
]

const LINE = /^(\d{2}:\d{2})-(\d{2}:\d{2}) (.+?)(?: \((\d+)\))?((?: \[\w+\])*)(?: \{(.+)\})?$/

export function eventsOf(week: Pick<DecisionCase, 'id' | 'days'>): CalendarEvent[] {
  return (Object.entries(week.days) as Array<[Day, readonly string[]]>).flatMap(([day, lines]) =>
    lines.map((line, i): CalendarEvent => {
      const m = LINE.exec(line)
      if (!m) throw new Error(`${week.id}: cannot read event "${line}"`)
      const [, startTime, endTime, title, people, facts, location] = m
      const has = (fact: string) => facts.includes(`[${fact}]`)
      return {
        id: `${week.id}-${day}-${i}`,
        title,
        date: DATES[day],
        startTime,
        endTime,
        location: location ?? null,
        attendees: Array.from({ length: Number(people ?? 0) }, (_, n) => `p${n}@example.com`),
        isOrganizer: has('mine'),
        isOptional: has('optional'),
        selfResponseStatus: has('invite') ? 'needsAction' : has('maybe') ? 'tentative' : 'accepted',
      }
    }),
  )
}
