# Lyra UI

The insight components from Lyra, rebuilt as a small, clean package and driven
by the real engine in `../src`. Pick a sample week in the playground; the
engine runs in the browser and the card renders what it decided.

```bash
# from the repository root
npm install
npm run dev        # playground at http://localhost:5173
npm run test:ui    # component tests
```

## Components

| Component | What it does |
| --- | --- |
| `InsightCard` | The core surface: one headline, the facts behind it, one fix. Takes an engine `Insight` and, optionally, the affected `DayAnalysis`. |
| `SeverityTag` | Mono tag that names the day and the risk. A filled dot is critical, a ring is a warning. |
| `ConfidenceMeter` | Three bars for the engine's confidence, without a number that implies false precision. |
| `DayStrip` | The day as a strip: where it is packed, where the gaps are, which blocks the insight is about. Pending invites are hatched. |
| `EvidenceList` | The facts. Three show; the rest fold away. |
| `FixAction` | Review → confirm → undo. Nothing changes on one tap, and an applied fix stays undoable for six seconds. |
| `QuietState` | What Lyra shows when nothing survives triage. Saying nothing is a feature. |

## Decisions

**Colour says what kind of risk it is.** Every rule maps to one of three accent
families (`lib/accent.ts`): *structure* (the day looks fine but will not hold),
*load* (too much asked of one day) and *drift* (work that leaks or fragments).
Components set `data-family`; the colour follows from CSS variables.

**Tokens first.** `tokens/tokens.css` holds the app's ink scale, signals,
accents, radii, spacing and motion. Components read only those variables, so a
theme is one `:root` override. `tokens/tokens.ts` mirrors the motion values
for framer-motion.

**The fix is a state machine.** `fixReducer` is a pure function with four
phases (`idle`, `confirming`, `applied`, `settled`), tested on its own.
Focus moves to the next action once it has animated in, and each phase is
announced through an `aria-live` region.

**Motion and haptics respect the person.** `MotionConfig reducedMotion="user"`
and the CSS tokens both drop motion under `prefers-reduced-motion`. Haptics
(`lib/haptics.ts`) use `navigator.vibrate` where it exists; the iPhone app
maps the same three intents (select, confirm, undo) to UIKit feedback
generators.

**Accessible by default.** 44pt targets, visible focus rings, a skip link,
real headings and lists, and a text description of every block on the day
strip for screen readers.

## What is not here

The app's backend, calendar sync, authentication, payments and assistant
integrations stay private. This package is the presentation layer only, and
it makes no network calls.
