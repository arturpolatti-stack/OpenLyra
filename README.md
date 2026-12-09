# Lyra engine

[![CI](https://github.com/arturpolatti-stack/OpenLyra/actions/workflows/ci.yml/badge.svg)](https://github.com/arturpolatti-stack/OpenLyra/actions/workflows/ci.yml)

The scheduling rules engine behind **Lyra**, an iPhone calendar product.
Lyra reads your week and says one true thing about it, or nothing at all.

This repository holds the engine and its tests, taken out of the app so the
logic can be read and run on its own, plus [`ui/`](ui), the insight
components rebuilt on top of it. The rest of the iPhone app (React,
TypeScript and Capacitor, with a Swift EventKit plugin) is not included.

```bash
npm install
npm test              # engine tests (unit, regression, classifier eval)
npm run typecheck
npm run lint
npm run check         # format, lint, typecheck, tests with coverage, build, smoke test, then the ui workspace (typecheck, tests, build)
npm run build         # dist/index.js (ESM) + dist/types
npm run dev           # UI playground, running the real engine in the browser
npm run test:ui       # UI component tests
```

Requires Node 20 or newer. The engine has one runtime dependency
(`tinyld`, for language detection) and runs in Node, browsers and WebViews.

## What it does

`analyzeWeek(events)` takes a week of calendar events and returns a
`WeekAnalysis`. It holds per-day flags, one primary `Insight` and, at most, one
secondary insight. An insight is a headline, the facts behind it and **one**
concrete fix.

```ts
import { analyzeWeek } from './src'

const { insight } = analyzeWeek(events)
// insight.headline → "Monday looks like it breaks."
// insight.evidence → the facts that justify it
// insight.fix      → a single action the person can take
```

## The pipeline

```mermaid
flowchart LR
  A[Calendar events] --> B[sanitizeEvents]
  B --> C[Pre-scan<br/>language + normalise]
  C --> D[Inference<br/>what is each event?]
  D --> E[10 day rules<br/>+ 1 week rule]
  E --> F[Triage<br/>rank + suppress]
  F --> G[Immovability check<br/>is the fix possible?]
  G --> H[Insight or silence]
```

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
| Public API | `index.ts`, the only module hosts should import |
| Entry points | `rulesEngine.ts` (`analyzeWeek`, `analyzeWeekAsync`) |
| Domain types | `types.ts` |
| Rules (one pure function each) | `rules/*.ts`, registered in `rules/index.ts` |
| Tunable numbers | `thresholds.ts` |
| Keyword and pattern lists | `keywords.ts` |
| Per-event nudges | `suggestions.ts` |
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
import { analyzeWeek, PT_BR_COPY } from './src'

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
- **Classifier evaluation** (`src/eval/`): 120 labelled titles in six
  languages with a precision/recall report and a list of known misses. The
  corpus is hand-written, so it is a regression guard, not a measure of
  accuracy on real calendars (see `src/eval/README.md`).

Learned state goes through the injectable store, so tests run in plain Node
with a fresh in-memory store per test (`src/test/setup.ts`). `npm run
test:coverage` enforces minimum coverage thresholds in CI, on Node 20 and 22.
The `ui` workspace has its own tests (`npm run test:ui`), run in CI on Node 22.

## Known limits

- Event ids should be unique per occurrence. Providers that reuse one id for
  every instance of a recurring event are handled: the engine renames the
  duplicates (`<id>@<date>T<start>`), so ids in the output can differ from
  the ones sent. Send unique ids if you need to map results back directly.
- Times are the person's local wall-clock values; the engine never converts
  time zones or reads the device clock. An event that crosses midnight is
  split at midnight: the start day keeps the part up to 24:00 and each later
  day gets a continuation (id `<id>+<n>d`). Set `endDate` for events that last
  more than one night; without it, an end time before the start time means the
  next day. Timed events are cut at 14 days, and all-day events are not split.
  A timed event that spans several days counts all of those hours as work on
  the middle days, so mark leave, trips and the like as all-day events.
- Keyword matching is a word-start heuristic, so a few false positives remain
  (`demo` also matches `Democracy`). It is deliberately simple and auditable.
- `syncImmovabilityToBackend` uploads title patterns and attendee counts to a
  backend you configure. It is off by default: nothing is sent until the host
  asks the person and stores their answer with `setConfig({ syncConsent: true })`.
  Consent is read on every call, so `setConfig({ syncConsent: false })` stops
  it at once. `pullImmovabilityFromBackend` reads the patterns back (same
  consent), and `deleteImmovabilityDataFromBackend` asks the server to erase
  everything it holds for the person (no consent needed, local records stay).
  The server side is not in this repository; see
  [docs/backend-contract.md](docs/backend-contract.md) for all three endpoints.
- `analyzeWeekAsync` sends event titles to the normalisation endpoint only after
  the person opts in: `setConfig({ useModelNormalization: true })` (default
  `false`). Without it, `analyzeWeekAsync` behaves like `analyzeWeek` and titles
  stay on the device.
- Nothing here is published to npm: `package.json` exposes `src/index.ts` for
  bundlers, and there is no build step.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## UI

[`ui/`](ui) holds Lyra's insight components, built to the v7 prototype: the
insight card, the day timeline, the receipt of facts, the apply, confirm and
undo flow, and the quiet week. Motion comes from one set of tokens, scales
with a single variable for slow motion and reduced motion, and focus follows
each step. A playground runs the engine on sample weeks so every state can be
seen with real output. See [ui/README.md](ui/README.md).

## How it was made

I designed and built Lyra myself, working with AI coding agents. The product
thesis, the rules and the decisions about what the engine may say, and when it
should stay quiet, are mine.

## License

[MIT](LICENSE) © 2026 Artur Polatti

— Artur Polatti · [polatti.me](https://polatti.me)
