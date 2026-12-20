# Lyra UI

Lyra's components, rebuilt as a small, clean package and driven by the real
engine in `../src`. They follow the v9 design: two appearances (Paper and
Night), a serif for what Lyra says and a grotesk for everything else, and a
three-tab navigation (Today, Week, Availability) that makes a chat field
unnecessary. Pick a sample week in the playground; the engine runs in the
browser and the phone renders what it decided.

> **Status.** The components and the playground still wear the v7 look (dark, mono eyebrows).
> The Lyra app has since moved to v8/v9, a light "Paper" design with a Night mode, and the
> screens for protecting a focus window and reviewing a change are not in this package yet.
> The engine behind them is: see `focusWindow`, `suggestSlots` and `whatIf` in the root README.

```bash
# from the repository root
npm install
npm run dev        # playground at http://localhost:5173
npm run test:ui    # component tests
npm run e2e:ui     # screenshots and accessibility, in Chromium
```

Add `?mode=night` to the playground's address to open it in Night.

## Structure

```text
src/
  tokens/      colour, type and motion for Paper and Night, as CSS custom properties
  styles/      what every part shares: base, motion keyframes, type styles, layout
  primitives/  Button, Badge, Status, Segmented, ConfidenceMeter, DoneMark, glyphs
  components/  the product's parts, each built from primitives
  lib/         formatting, rule names, haptics, the entrance stagger
  playground/  the page that drives the components with the engine
  test/        component tests (Vitest and Testing Library)
e2e/           browser tests (Playwright and axe)
```

Each primitive and component imports its own stylesheet, next to it
(`Button.tsx` imports `Button.css`), so using a part brings its styles and
nothing else. What they share is imported once, in this order:

```ts
import './tokens/tokens.css' // the values
import './styles/index.css' // base, motion, type, layout
// then the components, which bring their own stylesheets
```

Components never define their own colours or durations: every value is a
token, so Paper, Night and slow motion reach all of them.

## Playground

One bench, in three columns, then the parts on their own:

- **Pick a week.** Ten sample weeks, each with what the engine finds in it
  ("No time to get there · Thu", "Nothing fires"). The lines are re-read when
  an answer quiets a check, so the list says so ("You quieted work spilling
  into the evening").
- **The phone.** The three tabs and the screens behind them, drawn from the
  engine's output. Picking another week keeps the tab, so two weeks can be
  compared on the same screen.
- **Under the hood.** Follows the phone. On Today: the check, severity,
  confidence, what else fired and what is next in line, what Lyra has learned
  from "Was this useful?", and the titles it is not sure about. On Week: what
  each row reads, day by day. On Availability: how the three times were picked,
  and "An assistant asks", where you play an assistant proposing times over
  MCP and decide on each. On Earlier weeks, Trust & autonomy and a day's
  checks: where the numbers come from.
- **Components and Tokens.** Each component in the states the phone passes
  through, then colour, type and motion. The bar at the top jumps between the
  sections and switches Paper and Night, and real time and slow motion.

## Components

| Component | What it does |
| --- | --- |
| `InsightCard` | One headline, the day drawn to scale, the facts behind it and one fix. Takes an engine `Insight` and, optionally, the affected `DayAnalysis`. Each part rises in after the one before it. |
| `DateLine` | "Thursday, 18 June · No time to get there": the date first, the check in plain words, and the severity for screen readers. |
| `DayTimeline` | The day to scale. Flagged events are marked with the short reason ("Too tight") and their times; a line and a note name a gap too short to travel. Pending invites show apart and do not count. |
| `WhyList` | "Why Lyra flagged it", with how sure Lyra is. Three facts show; the rest open with a grid-rows accordion. |
| `FixAction` | "Review change" opens a sheet that names the one change and what it touches. "Confirm change" makes it, reads it back ("Checked in Google Calendar") and offers Undo for six seconds. Undo puts the day back and says the risk is still there. |
| `FeedbackBar` | "Was this useful?" under the insight. Three "not useful" answers quiet that rule's warnings for the person (criticals never go quiet); the playground shows it live and has a "Forget these answers" button. |
| `ClassQuestionCard` | "What kind of event is “Zorbing”?" for a title Lyra cannot tell: one button per class and "None of these". Takes the engine's `describeClassQuestion` text and reports the answer; it keeps no state. |
| `SlotComparison` | The Availability tab: free slots ranked by what each would cost the week, clean, costly or blocked, with the reason. |
| `QuietState` | "Nothing needs you this week." The 11 checks tick in one by one, in plain words. |
| `WeekOverview` | The week on one axis: a strip per day with its events, the days that need you marked, and the check that fired named under the strip. Each day opens Today on that date. |
| `TrustLevels` | How much Lyra may do on its own: suggest only, move with one tap, or move on its own. The last is earned: it unlocks after 10 accepted moves, and the bar shows how far along the person is. |
| `InsightHistory` | Every insight since the first, grouped by month, filtered by what the person did with it (acted, dismissed, wrong). |
| `TabBar` | Today, Week and Availability, with their own glyphs. |
| `Button`, `Badge`, `Status`, `Segmented`, `ConfidenceMeter`, `DoneMark` | The primitives the rest are made of. |
| `Lock`, `Chevron`, `ChoiceMark` | Glyphs drawn for Lyra and shared by several components. |

## Tokens

`tokens/tokens.css` holds both appearances. Paper is the default and the
reference; Night sets the same names on `[data-mode='night']`, and
`data-mode='auto'` follows the system. Colour has one job each: `risk` for a
day that needs the person, `safe` for a change that went through, and nothing
else is coloured. Type is Newsreader for Lyra's voice (headlines, the quiet
state, the sheet) and Schibsted Grotesk for the interface.

## Motion

All of it comes from `tokens/tokens.css`:

- Four durations (`120 / 240 / 420 / 720ms`) and four curves: `e-out` for
  feedback, `e-emph` for things arriving, `e-inout` for things leaving and a
  real spring written with CSS `linear()` where the browser supports it.
- Every duration is multiplied by `--ms`. Setting it to `4` gives slow motion
  (there is a toggle in the playground); `prefers-reduced-motion` sets it to
  `.001`. Timers in JS read the same variable through `motionScale()`.
- Entrances are staggered: each `[data-s]` element rises 14px out of a 4px
  blur, 55ms after the one before it. A tab that was already seen does not
  play its entrance again.
- Buttons press to `.972` on a fast ease-out and spring back. Nothing sweeps
  across them: the press is the feedback.
- Confirmation draws its tick, the sheet slides up, and the undo toast springs
  in with a bar that counts down the window.

## Tests

- **Components.** Vitest and Testing Library in `src/test`: the fix state
  machine and its review, confirm and undo flow (focus included), the tabs,
  the week overview, trust levels, the history, calibration, the What-if panel
  and the playground wired to the engine.
- **Lint.** ESLint with `react-hooks` (including the React Compiler's checks)
  and `jsx-a11y` in strict mode, on every file in `src`.
- **Screenshots.** Playwright compares the bench on each tab, in Paper and
  Night, at 1440 and 390 px, and the screens beyond the week, the components
  and the tokens at 1440, with the images in `e2e/`. They are made on Linux,
  as CI runs, and text is rasterised with `e2e/fonts.conf` rather than the
  machine's own font setup, so two Linux machines render it alike. To update
  them after a deliberate change, run `npm run e2e:update --workspace ui` in
  a Linux container, or take them from the failed CI run's report.
- **Accessibility.** axe scans every tab and screen against WCAG 2.2 A and AA,
  in both appearances. One known issue is let through on purpose: the
  tertiary text colour, `--tx3`, is under AA for small text (2.9:1 on Paper,
  3.7:1 on Night). Any other failure fails the build.
- **Size.** The playground's bundle has a budget (`scripts/check-bundle-size.mjs`).

## Decisions

**Navigation instead of a chat field.** Today answers "what needs me", Week
answers "where is it", Availability answers "when can I". With those three
always one tap away, there is nothing left for a text box to do.

**Risk is the only alarm.** A day that needs the person is `risk`; a change
that went through is `safe`; everything else is ink. Red never means two
things, and severity is written, not only coloured.

**The fix is a state machine.** `fixReducer` is a pure function with five
phases (`idle`, `confirming`, `applied`, `settled`, `reverted`), tested on its
own. Nothing changes on one tap, and every change is read back from the
calendar it was made in.

**Autonomy is earned.** `TrustLevels` keeps "move on its own" locked until the
person has accepted enough moves. The playground counts the moves accepted in
the history, so applying a fix moves the bar.

**Focus follows the hand.** The next action mounts only after the previous one
has animated out, so it takes focus when it mounts, and only after the person
has acted. Each phase is announced through an `aria-live` region.

**Haptics are a bonus.** `lib/haptics.ts` uses `navigator.vibrate` where it
exists, and only after the person has interacted with the page. The iPhone app
maps the same intents to UIKit feedback generators.

**Calibration is per person and stays put.** The answers calibrate the rules
for one person: three more "not useful" than "useful" within 90 days quiet a
rule's warnings, and a critical is never quieted. In the app the answers stay
on the device. In the playground they live in the page's state and are
replayed into a fresh in-memory store on every run, so "Forget these
answers" really forgets and nothing is stored or sent.

## What is not here

The app's backend, calendar sync, authentication, payments and assistant
integrations stay private. The components make no network calls, and the
answers to "was this useful?" are never stored or sent. The playground's fonts
(Newsreader and Schibsted Grotesk, Latin subset) ship with the bundle, so
opening it sends no request to Google Fonts or anywhere else.
