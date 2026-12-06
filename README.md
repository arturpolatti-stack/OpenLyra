# Lyra engine

The scheduling rules engine behind **Lyra**, an iPhone calendar product.
Lyra reads your week and says one true thing about it, or nothing at all.

This repository holds the engine and its tests, taken out of the app so the
logic can be read and run on its own. The iPhone app (React, TypeScript and
Capacitor, with a Swift EventKit plugin) is not included.

```bash
npm install
npm test          # 11 test files, 156 tests
npm run typecheck
npm run lint
```

## What it does

`analyzeWeek(events)` takes a week of calendar events and returns a
`WeekAnalysis`. It holds per-day flags, one primary `Insight` and, at most, one
secondary insight. An insight is a headline, the facts behind it and **one**
concrete fix.

```ts
import { analyzeWeek } from './src/rulesEngine'

const { insight } = analyzeWeek(events)
// insight.headline → "Monday looks like it breaks."
// insight.evidence → the facts that justify it
// insight.fix      → a single action the person can take
```

## The pipeline

Every week passes through the same steps:

1. **Pre-scan** (`calendarPreScan.ts`). Detects the language of each event
   title (EN, PT, ES, FR, DE, IT) and normalises it for the rules. It also
   counts shared attendees. Normalisation is local and regex-based.
   `analyzeWeekAsync` can call a model endpoint for better translation and
   falls back to the local version when that endpoint is unavailable.
2. **Inference** (`eventInference.ts`). Classifies each event, for example as
   deep work, collaborative, high-stakes, admin, travel or recovery, with its own
   confidence.
3. **Rules** (`rulesEngine.ts`). Ten day-level rules and one week-level rule
   each raise a `Flag` with a severity, a confidence and machine-readable
   evidence.
4. **Triage and validation**. Low-confidence warnings are suppressed, the
   remaining flags are ranked, and the chosen fix is checked against what can
   actually move before it reaches the person.

## The 11 rules

| Rule | Confidence |
| --- | --- |
| `overcommitment` | high |
| `insufficient_recovery` | high |
| `impossible_transition` | high |
| `meeting_saturation` | high |
| `late_day_spill` | high |
| `fragmentation` | medium |
| `stacked_stakes` | medium |
| `false_slack` | medium |
| `bad_week_shape` (week-level) | medium |
| `protected_work_collapse` | low |
| `deceptive_safety` | low |

## Code layout

| Area | Files |
| --- | --- |
| Entry points | `rulesEngine.ts` (`analyzeWeek`, `analyzeWeekAsync`) |
| Domain types | `types.ts` |
| Rules (one pure function each) | `rules/*.ts`, registered in `rules/index.ts` |
| Tunable numbers | `thresholds.ts` |
| Keyword and pattern lists | `keywords.ts` |
| Triage and insight building | `triage.ts`, `insights.ts`, `pending.ts`, `analysis.ts` |
| User-facing wording | `copy/` (`en.ts`, `pt-BR.ts`; the `Copy` contract is in `copy/types.ts`) |
| Learned state | `storage.ts` (injectable store), `lyraConfig.ts`, `meetingImmovability.ts` |
| Network and input safety | `network.ts`, `sanitizeEvents.ts` |

The engine never touches `localStorage` directly. Call `setStorage(store)` to
inject your own store (for example Capacitor Preferences); without one it uses
`localStorage` when present and an in-memory store otherwise.

## Internationalisation

Every sentence the engine produces, from a flag's `title`, `detail` and
`evidence` to the insight's `headline` and `fix`, comes from a `Copy`
catalog. Rules pass facts (numbers, titles, durations) and never build
sentences. English and Brazilian Portuguese ship in the box:

```ts
import { analyzeWeek, PT_BR_COPY } from './src/rulesEngine'

analyzeWeek(events, { copy: PT_BR_COPY }).insight.headline
// → "Segunda-feira parece que vai quebrar."
```

To add a language, implement the `Copy` interface in `src/copy/`. TypeScript
refuses a catalog that misses a message, and the i18n tests run every rule
through each catalog.

## Design decisions

**Confidence is part of the output, not an afterthought.** Each rule declares
how sure it can be. A critical flag always surfaces. A warning from a
low-confidence rule is suppressed (`suppressReason`), because a wrong nudge
costs more trust than a missed one. When nothing survives, the engine says
the week looks manageable instead of inventing a problem.

**Ranking favours what is hard to see.** Critical beats warning. Within a
severity, `deceptive_safety` and `impossible_transition` rank first, because
a person can already see a packed calendar, but rarely sees a calm-looking
day that has no margin.

**A fix has to be possible.** `meetingImmovability.ts` learns which meetings
don't move. It uses recurrence, attendee count, external guests and whether
the person organised the meeting. If every event behind an insight is
immovable, the fix is rewritten around the constraint, for example:
`"Board Review" can't move, but you're optional — decline or skip it.`

**Not accepted yet means not real yet.** Pending invites don't count towards
the baseline. The engine adds them one at a time, in order, and names the
first one that would break a day: "Thursday breaks if you accept …". If none
does, it stays quiet.

## Tests

- **Golden evaluation weeks** (`engine.evaluation.test.ts`). Six recognisable
  weeks, such as a founder's meeting wall, a fragmented IC and a deceptively
  calm maker day, each expect a specific rule and severity. A second set
  covers pending invites. These protect the product's judgement, not just the
  code paths.
- **Regression tests** (`rulesEngine.regression.test.ts`) for every rule's
  edge cases.
- **Unit tests** for the pre-scan and the immovability model.

Immovability is learnt across weeks and stored in `localStorage`, so the
tests run in jsdom.

## How it was made

I designed and built Lyra myself, working with AI coding agents. The product
thesis, the rules and the decisions about what the engine may say, and when it
should stay quiet, are mine.

## License

[MIT](LICENSE) © 2026 Artur Polatti

— Artur Polatti · [polatti.me](https://polatti.me)

## License

[MIT](LICENSE) © 2026 Artur Polatti
