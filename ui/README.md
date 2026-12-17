# Lyra UI

Lyra's insight components, rebuilt as a small, clean package and driven by the
real engine in `../src`. They follow the v7 prototype
([polatti.me/prototipos/lyra](https://polatti.me/prototipos/lyra)): its
tokens, its curves and its micro-interactions. Pick a sample week in the
playground; the engine runs in the browser and the card renders what it
decided.

```bash
# from the repository root
npm install
npm run dev        # playground at http://localhost:5173
npm run test:ui    # component tests
```

## Components

| Component | What it does |
| --- | --- |
| `InsightCard` | One headline, the facts behind it, one fix. Takes an engine `Insight` and, optionally, the affected `DayAnalysis`. Each part rises in after the one before it. |
| `RuleEyebrow` | "THURSDAY · DECEPTIVE SAFETY", in warn for a critical day and icy for a warning. |
| `DayTimeline` | The day in mono times. Flagged events get a bar that grows in and a pulsing chip; a dashed bridge names a gap too short to travel. Pending invites show muted, without counting. |
| `WhyList` | The facts as a receipt. Three show; the rest open with a grid-rows accordion. |
| `FixAction` | Apply → confirm → done, with an undo toast that counts down. Undo reverts and offers the fix again. |
| `FeedbackBar` | "Was this useful?" under the insight. Three "not useful" answers quiet that rule's warnings for the person (criticals never go quiet); the playground shows it live and has a "Forget what it learned" button. |
| `ClassQuestionCard` | "What kind of event is “Zorbing”?" for a title Lyra cannot tell: one button per class and "None of these". Takes the engine's `describeClassQuestion` text and reports the answer; it keeps no state. |
| `QuietState` | "Nothing to fix. Go live it." The 11 checks tick in one by one. |
| `Button`, `Chip`, `ConfidenceMeter`, `DoneMark` | The primitives the rest are made of. |

## Motion

All of it comes from `tokens/tokens.css`:

- Four durations (`120 / 240 / 420 / 720ms`) and four curves: `e-out` for
  feedback, `e-emph` for things arriving, `e-inout` for things leaving and a
  real spring written with CSS `linear()` where the browser supports it.
- Every duration is multiplied by `--ms`. Setting it to `4` gives slow motion
  (there is a toggle in the playground); `prefers-reduced-motion` sets it to
  `.001`. Timers in JS read the same variable through `motionScale()`.
- Entrances are staggered: each `[data-s]` element rises 14px out of a 4px
  blur, 55ms after the one before it.
- Buttons press to `.972` on a fast ease-out and spring back. The primary
  sweeps a highlight across on hover and its arrow nudges right.
- Confirmation draws: the circle, then the check. The undo toast springs in
  and a bar counts down the six-second window.

## Decisions

**Tone says how bad it is, not what it is.** A critical day is warn, a
warning is icy, and err is kept for failures (a write that did not go
through), so red never means two things.

**The fix is a state machine.** `fixReducer` is a pure function with five
phases (`idle`, `confirming`, `applied`, `settled`, `reverted`), tested on its
own. Nothing changes on one tap.

**Focus follows the hand.** The next action mounts only after the previous one
has animated out, so it takes focus when it mounts, and only after the person
has acted. Each phase is announced through an `aria-live` region.

**Haptics are a bonus.** `lib/haptics.ts` uses `navigator.vibrate` where it
exists, and only after the person has interacted with the page. The iPhone app
maps the same intents to UIKit feedback generators.

**Calibration is per person and stays put.** The answers calibrate the rules for one
person: three more "not useful" than "useful" within 90 days quiet a rule's warnings, and a
critical is never quieted. In the app the answers stay on the device. In the playground they
live in the page's state and are replayed into a fresh in-memory store on every run, so
"Forget what it learned" really forgets and nothing is stored or sent.

## What is not here

The app's backend, calendar sync, authentication, payments and assistant
integrations stay private. The components make no network calls, and the answers to "was this useful?" are never stored or sent; the
playground's fonts (Space Grotesk, Inter, JetBrains Mono, Latin subset) ship with the
bundle, so opening it sends no request to Google Fonts or anywhere else.
