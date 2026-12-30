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
npm run e2e:ui        # UI screenshots and accessibility scan, in Chromium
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

## State of accuracy

Read this before you trust the engine's judgement. Every number below comes from
sets the maintainers wrote, not from real calendars, and the full method, the
misses and the caveats are in [`src/eval/README.md`](src/eval/README.md).

| What | Result | How to read it |
| --- | --- | --- |
| Week benchmark: speak or stay silent, and about the right thing | 34/36, 27/28 and 28/29 weeks (about 94 to 96% on the headline) | Labels were written before the engine ran, but by one author. A reviewer-labelled subset is the next step. |
| Classifier on the main corpus (120 titles, six languages) | 97% (116/120) | The keyword lists were tuned on it: a regression guard and an optimistic ceiling. |
| Classifier on hold-out batches 1 to 4 (333 titles) | Today's scores: 30% to 52% right (batch 1: 51/99, 2: 25/83, 3: 31/67, 4: 43/84) | These were unseen on their first run; after that they were read, so they are now regression sets. |
| Classifier on batch 5, the first set nobody had read (50 scored titles) | 9 right, 5 wrong, 36 left unclassified | Right on 64% of the titles it answers, and silent on most. |
| A model on the same 50 titles (`claude-sonnet-5-5`, one run) | 41 right, 9 wrong | The honest gap: on titles nobody tuned for, asking a model beats the keyword classifier by a wide margin. |

What that means in practice. The rules that need an event's class (for example
"high-stakes") only act on events the classifier recognises, and on unfamiliar
titles it mostly stays silent rather than guess. That is by design, and it is
the engine's main limit. Lyra asks the person about the titles it cannot tell
(`classQuestions`) and learns from the answers on the device; it has not yet been
measured on real users' calendars. Nothing here shows that the insights are
useful to people. That needs a pilot.

## Beyond the weekly insight

The same engine answers other questions, all read-only: nothing books, moves or
sends anything.

- `whatIf(week, slot)` and `compareSlots(week, slots)`: what a proposed meeting
  would do to the day, as facts. Three editable rules (a free stretch, no-meeting
  windows, a cap on back-to-back minutes), plus the alerts the slot creates or
  clears and the events it overlaps. A slot is `costly` outside working hours or on
  a day off, on top of an unanswered invite or inside a multi-day event, and
  `blocked` on an absence; a slot may run past midnight (`endDate`). Pending
  invites are not part of the week for the rules. The same event in two calendars
  counts once (send `uid` and `calendarId` when the host has them).
- `focusDays` (a what-if rule): the days the free-stretch rule applies to, e.g.
  two hours in a row on Tuesdays and Thursdays only (`setPersonRules({ focusDays:
  [2, 4] })`; an empty list goes back to every day). On other days the rule is
  never held against a time and no focus counts as lost.
- `suggestSlots(week, { dates, durationMin })`: the times on those days that fit
  the person's rules (`clean`), best first and not overlapping, at most three; an
  empty list is a valid answer. Pass the week merged from every calendar the
  person uses, so a commitment in another calendar is respected. It proposes; it
  never books.
- `suggestMoves(week, { notBefore })`: the one change that fixes the week's headline. Each
  move is tried and the whole week analysed again; only those that clear or soften the
  headline, raise nothing else and keep the person's rules come back. An empty list means
  no single move helps, and the host should say so. It never moves anything.
- `suggestPlan(week, { notBefore })`: the fewest changes that fix the headline. One move when one
  clears it; otherwise two that clear it together (`maxMoves: 3` allows a third); otherwise the
  one that helps. Every step is safe on its own, so stopping halfway leaves the week no worse.
- `decide(week, { notBefore })`: the full decision. Move, shorten, decline or ask for another time,
  whichever fixes the alert at the least cost to the person and to others, with alternatives, the
  number before and after ("9 h of meetings become 7 h") and, when nothing helps, why each event
  has to stay. `recordChangeAnswer` tells it what the person accepted, refused or undid, and later
  choices follow. It proposes; it never changes the calendar.
- `planWeek(week, { notBefore })`: all of the week's alerts together, in the few changes that are worth
  making and the order to make them. What would cost people more than it is worth is left, and said.
- `decideInvite(week, eventId, { notBefore })`: what to answer to an open invite: accept, make room for it
  (and with which change), propose another time (and which), decline, or "your call" with the price.
- `recurringProblems(events)`: give it five or six weeks and it says what keeps going wrong: the alert that comes
  back every Tuesday, the repeating event behind it, and the one change to the series that would have ended it,
  replayed on each of those weeks ("settled in 5 of 6, did not fit in 1").
- `toShareable(compareSlots(...))`: the version that is safe to tell an outside
  assistant (`free`, `costs` or `blocked` and the minutes of focus lost; no titles).
- `classQuestions` and `classQuestionsAsync`: "What kind of event is this?" for
  titles Lyra cannot classify. Only the person answers; the answer is stored on
  the device.
- `exportLearnedState()` and `eraseLearnedState()`: everything the engine keeps on the device,
  as the person's own copy, and one call that removes all of it (the separate `reset…` functions
  each clear one part). `migrateStorage()` stamps the stored data with a version so a later shape
  change can upgrade old data. A test fails if the engine starts writing a key that is not listed
  in `LEARNED_KEYS`.
- `lyra-mcp`: a read-only [MCP](https://modelcontextprotocol.io) server over stdio, so any assistant
  that speaks MCP can ask whether a time costs the person something (`check_slots`,
  `suggest_slots`, `focus_window`) and gets only `free`/`costs`/`blocked` and minutes, never a
  title or a name. It has no write tool and every answer says `mayBook: false`. It reads the week
  from a JSON file you point it at and opens no network connection. See [MCP server](#mcp-server).
- A log of the person's decisions, rules they can change, and a prompt to revisit
  a rule that stopped holding (`decisions.ts`, `personRules.ts`, `ruleRevisit.ts`).

## Rules file

The person's rules as one portable JSON file, read the same way by the engine, a host app and the MCP
server:

```json
{
  "format": "lyra-rules",
  "version": 1,
  "rules": {
    "dayStart": "09:00",
    "dayEnd": "18:00",
    "minFocusMin": 90,
    "focusDays": [2, 4],
    "noMeetingWindows": [{ "start": "12:00", "end": "13:00" }],
    "maxMeetingRunMin": 180,
    "runGapMin": 10,
    "workDays": [1, 2, 3, 4, 5]
  }
}
```

- `exportRulesFile()` states every rule, defaults included, so the file keeps its meaning if the
  defaults change. Days count from 0 = Sunday; an empty `focusDays` means every day.
- `importRulesFile(text)` makes a file's rules the person's own; `parseRulesFile(text)` only reads it.
  Rules a file does not state stay as they are. One unusable value refuses the whole file and names
  the field; rules this version does not know are skipped and listed; a file from a newer version is
  refused. Changes land in `getRuleChanges()` with `via: 'import'`.
- `RULES_FILE_SCHEMA` is a JSON Schema for editors and other tools.
- The file holds rules only: no titles, people, decisions or learned state.

## MCP server

```bash
npm run build
LYRA_WEEK_FILE=week.json LYRA_RULES_FILE=rules.json npx lyra-mcp
```

`week.json` is an array of calendar events (the same shape `analyzeWeek` takes); `rules.json`
is optional and is a [rules file](#rules-file). Both are read again on every call. If the rules file
cannot be used, the server refuses to answer and names the rule at fault: falling back to the defaults
could call a time free that the person protects. A client config looks
like this:

```json
{ "mcpServers": { "lyra": { "command": "npx", "args": ["lyra-mcp"], "env": { "LYRA_WEEK_FILE": "/path/week.json" } } } }
```

| Tool | Asks | Answer |
| --- | --- | --- |
| `check_slots` | Does each proposed time (up to 5) cost anything? | Ranked slots, each `free`, `costs` (and `focusLostMin`) or `blocked`; the first free one as `best`. |
| `suggest_slots` | Which times on these days fit? | Up to three clean, non-overlapping times; an empty list is a valid answer. |
| `focus_window` | Is the focus window intact on this day? | Longest free stretch, wanted length, whether the rule applies, whether it is kept. |

What it does not do: book, move, accept, decline or write anything; reveal a title, guest, place,
id or the reason a time is blocked (answers are built from an allow-list, and a test searches every
answer for the calendar's text); or look at anything beyond the files you give it. A host that
already has a person's calendar in memory can use `handleLine` from `src/mcp/server.ts` directly
instead of files.

Not verified: that a given assistant uses the answers well. The server was exercised over stdio by
`scripts/smoke-mcp.mjs` and by 26 unit tests, not with a live MCP client.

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
   confidence. When the title says nothing it also reads what the calendar and the
   surroundings say (a focus-time type, a call link, a guest from outside, a place
   such as an airport or a gym), as a medium-confidence assumption.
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
| What-if and questions | `whatIf.ts`, `whatIfText.ts`, `whatIfShare.ts`, `classQuestions.ts`, `decisions.ts`, `personRules.ts`, `ruleRevisit.ts` |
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
The `ui` workspace has its own tests (`npm run test:ui`), run in CI on Node 22,
and browser tests (`npm run e2e:ui`: screenshots and an axe scan), run in CI
in their own job.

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
  A timed event of a day or more (a conference, an offsite) counts only the
  working day, 09:00 to 18:00, on the days in between, not the night. That
  window is fixed, not the person's own. Mark leave and trips as all-day
  events: an all-day absence ("Out of office", "Vacation", `eventType:
  'outOfOffice'`) blocks every slot that day in `whatIf`, and an all-day event
  of two days or more costs.
- The what-if rules assume a Monday to Friday work week and 09:00 to 18:00 by
  default (`workDays`, `dayStart`, `dayEnd`); the person can change them.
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
  stay on the device. A second switch, `setConfig({ classifyWithModel: true })`
  (default `false`, and it needs the first), lets a model also say what kind of
  event a title is when the built-in classifier cannot (`POST /api/classify`).
  Per distinct title it sends the title, the number of people invited, the length
  in minutes, the start hour and a yes/no for a video link, plus up to eight of
  the person's own corrected titles with their class so the model learns their
  vocabulary (`examples: false` sends none): no emails, location, description
  or link. Answers are cached on the device, only fill a blank, count
  as assumptions, never beat a title or a correction, and are never saved as one;
  `resetModelClasses()` forgets them. Whether it stays on is decided by a bar set
  before it is measured (`src/eval/README.md`, "Model classification: the bar").
- Nothing here is published to npm: the package is `private` (named
  `lyra-engine`) until the maintainer cuts a release. `npm run build` produces
  `dist/index.js` and the type declarations, and CI checks that `npm pack`
  works.
- The server behind sync and model normalisation is not in this repository, so
  only its contract (`docs/backend-contract.md`) can be reviewed here.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## UI

[`ui/`](ui) holds Lyra's components, built to the v9 design: the insight
card, the day drawn to scale, the review, confirm and undo flow, the quiet
week, the week overview, trust levels and the insight history, with the three
tabs that replace a chat field. Paper and Night share one set of tokens.
Motion scales with a single variable for slow motion and reduced motion, and
focus follows each step. A playground runs the engine on sample weeks so every
state can be seen with real output, with a panel beside the phone that shows
the engine output behind each screen. See [ui/README.md](ui/README.md).

## How it was made

I designed and built Lyra myself, working with AI coding agents. The product
thesis, the rules and the decisions about what the engine may say, and when it
should stay quiet, are mine.

## License

[MIT](LICENSE) © 2026 Artur Polatti

— Artur Polatti · [polatti.me](https://polatti.me)
