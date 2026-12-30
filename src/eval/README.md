# Classifier evaluation

`corpus.ts` holds labelled event titles; `evaluate.ts` runs them through the
same pre-scan and classifier the engine uses; `classifier.eval.test.ts`
guards the scores in CI.

```bash
EVAL_REPORT=1 npx vitest run src/eval --disable-console-intercept
```

prints accuracy, per-class precision/recall and every miss.

## What the numbers mean

The corpus is **hand-written by the maintainers, not taken from real
calendars**, in six languages. It is biased towards titles we could think
of, and some keywords were added after seeing it fail, so the score is a
regression guard and an optimistic ceiling, not an estimate of accuracy
for real users.

## Adding real data

Add rows in the same shape (`[title, attendees, 'HH:MM-HH:MM', expected]`).
Before contributing real titles:

- remove names, companies, projects, places and any identifier; keep the
  *kind* of event ("1:1 with Maria" is fine, "Maria Souza – salary review" is not);
- never commit a calendar export;
- label with the class a person would choose, and if two classes are equally
  defensible, leave the row out rather than guess.

A title the classifier gets wrong goes in `KNOWN_MISSES` with the reason,
so the failure stays visible.

## Per-language report

`EVAL_REPORT=1` also prints accuracy by the language the pre-scan detected for
each title. Read it as a rough guide: the detector looks for keyword signals
first, so many English titles (and short titles in any language) land in
`unknown`, and languages with fewer than 10 rows (`es`, `de`, `it`) are too
small to conclude anything from. A test fails if a language with at least 10
rows drops below 90%.

## Hold-out set

`holdout.ts` has 99 titles written after the keyword lists were fixed, without
reading them. The main corpus is the set the lists were tuned on, so it
flatters them; the hold-out shows how they do on titles nobody tuned for.

First run, before any fix: **53/99 (54%)**, 9 wrong with high confidence,
against 97% on the main corpus. Recall was weakest for administrative (18%),
personal (33%), recovery (30%) and social (42%): short or solo titles with no
keyword ("Physio", "Timesheets", "Nap", "Commute") fall through to a
structural guess, which usually says deep work.

Rules for keeping it honest:

- Never add a keyword because a hold-out row failed. Fix the gap in general
  (a word a real calendar would use), then **write a new batch** and record its
  first-run score. A set you tuned on is a regression test, not a hold-out.
- `classifier.eval.test.ts` pins the recorded numbers as a floor. Tighten
  them when the classifier improves; never loosen them to land a change.

Hold-out history (each line is one change, measured once):

| Change | Right | Wrong class | Unclassified |
| --- | --- | --- | --- |
| First run | 53 | 46 | 0 |
| No circumstance-only guesses, except long solo blocks and groups | 51 | 21 | 27 |

Reading the second row: the classifier now says nothing about 27 titles it used
to label (mostly wrongly), so it is right about 71% of the titles it answers
(51 of 72), up from 54%.

### Batches 2 and 3, and what the vocabulary experiment showed

Batch 2 (`holdout2.ts`, 83 titles) was written before a hand-written
vocabulary pass of about 200 keywords, which first scored it at 25/83 (30%).
After the pass it scored 73/83, but that number is **inflated**: the batch's own
titles were in view while the words were chosen ("keynote", "baby shower",
"ferry", "vet"). Batch 3 (`holdout3.ts`, 67 titles) was written afterwards, to
measure the pass on titles it had not targeted:

| Batch 3 | Right | Wrong class | Unclassified | Confident mistakes |
| --- | --- | --- | --- | --- |
| Without the vocabulary pass | 31 | 16 | 20 | 7 |
| With the vocabulary pass | 32 | 16 | 19 | 8 |

One more right title and one more confident mistake: hand-listing words did not
generalise. The pass is therefore **not** part of this change (see the draft
PR). The recorded baselines in `classifier.eval.test.ts` are the numbers
without it. Batches 1 and 2 are burned; batch 3 is burned for any future
vocabulary change that reads its misses.

Takeaway: with a keyword classifier, new vocabulary buys little on unseen
titles, and the remaining recall problem (administrative, social, recovery,
short solo titles) needs either real calendar data or a different approach,
not a longer list.

### Batch 4 and a rule that tied classes are not "high"

Batch 4 (`holdout4.ts`, 84 titles in six languages, written to look like real
calendars: shorthand, names, brands) was written before touching the classifier,
and scored once before any change:

| Batch 4 | Right | Wrong class | Unclassified | Confident mistakes |
| --- | --- | --- | --- | --- |
| First run | 43 (51%) | 21 | 20 | 7 |

Right on 67% of the titles it answers (43 of 64), in line with batch 1's 71%.

Two general changes were tried, chosen for what they are rather than for
batch 4's misses (none of which were read):

- **Accent folding** in the matcher ("reuniao" matches "reunião"). No change on
  any set; kept because people do type without accents.
- **A tie between two classes with title evidence is capped at medium**
  ("Family dinner": family is personal, dinner is social, same weight; the winner
  was only whichever class is listed first). Right answers: unchanged on every
  set. Confident mistakes: corpus 4→3, batch 1 9→7, batch 2 10→7, **batch 3 7→7,
  batch 4 7→7**. The sets that fell were the ones used to find the rule or burned
  by vocabulary work, so this does not show the rule helps on unseen titles;
  only that it cost nothing.

Neither moves recall. The takeaway above stands: the unclassified and
wrong-class titles on unseen calendars (short solo titles, brands, names) need
real data, a model, or the person's own corrections (`learnedWords.ts`), not
more rules. Batch 4 is now burned for any change that reads its misses.

### Batch 5: the first set the classifier was not tuned against and the author had not read

Batch 5 (`holdout5.ts`, 100 synthetic titles with no names, companies or places)
was supplied by the project owner with its labels. The classifier was run on the
titles alone and the predictions were saved **before** the labels were compared.
Nothing in the classifier changed afterwards.

Two caveats that matter for reading the numbers:

- **The labels are the owner's 10 classes, not the engine's 8.** Five have an
  engine class with the same meaning and are scored (travel, social, focus →
  deep-work, rest → recovery, personal). The other five (fitness, health, food,
  family, work) have none, so they are only reported as a distribution. The
  mapping was fixed before the engine ran.
- **The file has titles only.** Every title was run with 0 attendees at
  10:00-11:00, which can matter for titles like "Retro".
- Both files were opened in one step, so the labels were in view when the
  numbers were read; the predictions were produced from the titles alone.

First run, scored labels only (50 titles):

| Batch 5 | Right | Wrong class | Unclassified | Confident mistakes |
| --- | --- | --- | --- | --- |
| First run | 9 | 5 | 36 | 5 |

Right on 64% of the titles it answers (9 of 14), in line with batches 1 and 4
(71% and 67%), and right on 18% of all 50. By label: travel 2/10, social 4/10,
focus 3/10, rest 0/10, personal 0/10. All five mistakes were high confidence:
"boarding starts early" (travel → high-stakes), "heads down on the budget" (focus →
high-stakes), "Bring a board game" (social → high-stakes), "reset between calls"
(rest → collaborative), "Call about that duplicate charge" (personal →
collaborative).

Of all 100 titles the engine said nothing about 71. For the five unscored labels:
health 10/10 unclassified, fitness 8 unclassified and 2 personal, food 7
unclassified, family 6 unclassified, work 4 unclassified and 6 spread over
collaborative, high-stakes and recovery.

The takeaway is the one from batches 3 and 4: on unseen titles the classifier
mostly stays silent, and when it speaks without a keyword it can be confidently
wrong. Whether the product wants the owner's 10 classes is an open decision;
five of them cannot be predicted by any change to the keyword lists.
`

# Week benchmark

The classifier corpus checks one title at a time. `weeks.ts` checks what the
product actually does: for a whole week, **speak or stay silent, and if it
speaks, is the headline about something a sensible reviewer would flag?**

```bash
EVAL_REPORT=1 npx vitest run src/eval/weeks --disable-console-intercept
```

Each case is a situation ("six meetings in a row, no break"), the week's events,
and the expectation: silence, or the set of rule families a reviewer could defend
as the headline (and the day, when one day is clearly the culprit). Several rules
can be defensible for the same week, so a case lists them all.

Verdicts: `correct`, `false_alarm` (spoke when silence was right), `missed` (silent
when it should speak), `wrong_rule`, `wrong_day`. The report also scores the
speak/silent decision alone against a simple load rule (more than 6 hours booked,
more than 5 events, or an overlap in a day).

## Does the suggested move fix the problem? (`moves.eval.test.ts`)

For the 57 weeks where the engine speaks, every move from `suggestMoves` is made and the
week analysed again. None may create an alert.

| Allowed moves | Clears the headline | Softens it | No single move helps |
| --- | --- | --- | --- |
| Same day | 28 | 1 | 28 |
| Any working day of the week | 32 | 9 | 16 |
| Up to two moves (`suggestPlan`) | 40 | 4 | 13 |
| Up to three moves | 44 | 1 | 12 |

"Clears" means by the engine's own rules. It does not show that a person would agree to the
move, and these are the same hand-written weeks the rules were tuned on. Weeks where nothing
helps are mostly days of fixed meetings, evenings and weekends that repeat, and weeks that are full
throughout. Moving things does not solve those. For a plan, the week is also analysed after each
step: none may create an alert, so a person can stop halfway.

## Does it choose what a person would? (`decisions4.ts`, `decisions5.ts`)

The tables above ask whether a change works. These two sets ask whether it is the *right* change:
50 weeks, each with the changes a sensible person would accept (move, shorten, decline or ask) and
the events that must be left alone. 14 of the weeks deserve silence. Labels were written before the
engine ran on them and have not been changed since.

| | Speaks or stays silent correctly, for the right reason | First choice acceptable | `suggestPlan`'s first choice |
| --- | --- | --- | --- |
| First set, first run | 18/26 | 14/20 | 10/20 |
| First set, now | 25/26 | 19/20 | 12/20 |
| Second set, first run | 21/24 | 15/16 | 12/16 |
| Second set, now | 23/24 | 16/16 | 12/16 |

The engine was corrected on the first set, and the second was written after that. **The second
set's first run is the number to quote.** It is still an optimistic one: the same author wrote the
weeks, the labels and the rules. `suggestPlan` can only move events, so it cannot be right on weeks
where the answer is to decline or ask.

The two misses left are listed in `decisions.eval.test.ts`. One is on purpose: a three-hour solo
block on a Saturday with no work word in its title stays unmentioned, because it may be a match or
a book.

The same test makes every option on all 143 benchmark weeks and reads the alerts again: none
creates one, and each does what it says. Of the 92 weeks with something to say, `decide` clears 69,
softens 9, lowers the number behind the alert in 5, and says that nothing in reach helps in 9.

## Does it put the whole week right? (`plans.ts`)

`decide` answers one alert. `planWeek` looks at all of them and says which few changes are worth making.
18 weeks with more than one thing wrong, labelled before `planWeek` ran on them with what must be true at
the end: which days end without an alert, how many changes are too many, what must not be touched.

| | Right |
| --- | --- |
| First run | 16/18 |
| Now | 16/18 |

The two misses are the labels' fault and are left as they were written: both ask for a day to end clear when
its last alert is about meetings that others run. The first run also showed plans the labels did not catch: one took
credit for a pause that only appeared because it had put one more meeting on the day. That was fixed, and
an alert now only counts as settled when a change took something off it.

On the 143 weeks of the other sets, 43 have more than one alert. Making only the first choice of `decide`
leaves 9 of them with no alert, and 77 of the 179 alerts of all weeks. The plan leaves 20 of them with none, and 56
alerts. What is left is mostly meetings that others run (`held`) and changes that would ask more of people
than the alert is worth (`costly`). What an alert is worth (`WORTH`) is a judgement, not something measured.

## What should the person answer? (`invites.ts`)

16 weeks with one open invite, labelled with the answers a sensible assistant could defend: accept, make
room, propose another time, decline, or leave it to the person. First run: **16/16**. Read that with care:
the labels, the weeks and the order of the answers come from the same author on the same day, so it shows that
`decideInvite` does what was meant, not that people would agree.

## What keeps going wrong? (`recurring.ts`)

14 calendars of six weeks, labelled with what somebody who had lived them would say: the weekday, a good first
answer, and what must not be touched. Four of them must stay silent (a problem that happened once, one that is
over, an ordinary month, two personal things at once).

| | Right |
| --- | --- |
| First run | 8/14 |
| Now | 14/14 |

The first run is the number to quote. Its six misses had three causes, all fixed: other people were asked for
what the person could do alone, a daily meeting that clashed on three days gave three answers instead of one, and
a physiotherapy appointment was read as work that can be moved. That last one was a gap in the vocabulary, not
in this question: 'Dermatologist', 'Orthodontist' and others had it too. The words added are health professions
and tests; `physio` was left out because batch 5 contains it.

Repeating every fix on past weeks says what would have happened with the same events. It does not say that
people would have kept to the new time.

## Is the stated confidence honest? (`confidence.ts`)

When the classifier answers it also says how sure it is (`high`, or `medium`, which marks an
assumption to show the person). This measures how often each kind of answer was right
(`EVAL_REPORT=1 npx vitest run src/eval/confidence.eval.test.ts --reporter=verbose`). It changes
nothing in the classifier.

| Set | Based on | Said | Answered | Right |
| --- | --- | --- | --- | --- |
| Corpus (tuned on: optimistic) | title | high | 112 | 109 (97%) |
| Corpus | guest count | medium | 5 | 5 |
| Hold-outs 1 to 4 (333 titles, 101 left unclassified) | title | high | 125 | 97 (78%) |
| Hold-outs 1 to 4 | guest count | medium | 96 | 50 (52%) |
| Hold-outs 1 to 4 | title | medium | 10 | 3 |

How to read it:

- The order is right: "high" beats "medium" on both sets, and silence is never wrong.
- "High" is not a 97% promise. On titles nobody tuned for it is right about three times in four.
  The wrong ones are mostly two pairs: high-stakes read as collaborative (7) and recovery read as
  social (7).
- A guess from the guest count (`medium`) is close to a coin flip. It is the biggest group of
  answers on unfamiliar titles, and it is labelled as an assumption for that reason.
- The hold-outs have been read, so these are regression numbers. The tests hold floors a little
  under what was measured (high on title 70%, guest count 45%).

What this does not justify: re-labelling confidences to match these rates. Doing that on sets that
have been read would be tuning on them. The honest next step is the same as for the model: a batch
nobody has read (batch 6) decides it.

## Model classification: the bar (set before it is measured)

`classifyWithModel` (a model names the class of a title the classifier leaves blank) stays
**off** unless it clears this bar on **batch 6**, a set written by the owner with metadata
(location, attendees, link) after this section was merged, scored once:

1. Of the titles the model answers (not `null`), the share that matches the owner's label is
   at least the built-in classifier's on the titles it answers in the same set.
2. Confident mistakes (a wrong answer on a title the engine would otherwise have left blank)
   are not more than the built-in classifier's confident mistakes per answered title.
3. It is measured with the model the backend will actually use, and a smaller, cheaper model is
   measured too before one is fixed (the 41/50 on batch 5 is one run of one model).

How to run it (`src/eval/modelBar.ts`): the lot is a JSON array of `{ "title", "label" }` rows, `label` one of the eight engine
classes, with optional `attendees`, `durationMin`, `hour`, `hasLink` (the same five fields the backend sends).

```bash
# Claude, for the number that counts toward the bar:
BAR_BACKEND=anthropic BAR_MODEL=<model id> ANTHROPIC_API_KEY=... BAR_LOT=lot6.json npm run eval:model
# A model on your own machine (Ollama shown), safe for real calendars; informational only:
BAR_BACKEND=openai BAR_MODEL=llama3.1:8b BAR_LOT=lot6.json npm run eval:model
```

It uses the backend's own system prompt (same text; compare the printed prompt fingerprint if either changes) and prints both
bars. Without `BAR_LOT` it runs the 50 mapped titles of batch 5, which is spent: a smoke test, not a result. A local model's
numbers never decide the bar.

If any of the three fails, the feature stays off and this section says so. The bar is not
changed after the numbers are seen; a changed bar needs a new batch.

## How honest this is

- 36 weeks written by the maintainers, **not from real calendars**: 13 where
  silence is right, 23 where it should speak. Same caveat as the classifier corpus.
- Labels were written from the situation, **before** running the engine, and are
  not edited after seeing a result. A label that looks wrong goes in
  `KNOWN_MISSES` with that said, next to the engine failures.
- The one author is also the model that wrote the rules' wording, so shared
  blind spots are likely. The most useful next step is someone else labelling a
  subset of these without seeing the engine's answers.

## First run (before any engine change)

**30/36 correct (83%).** Speak/silent decision 34/36 (94%), against 64% for the
simple load rule and 36% for always staying silent. No week where it should have
spoken was missed. Headline right on 19 of 23 weeks that should speak (83%).

| Week | Verdict | What happened |
| --- | --- | --- |
| `quiet-lunches` | engine, false alarm | A lunch is counted as load needing a gap, so a healthy day is told it has "no room to breathe". |
| `focus-overrun` | engine, wrong rule | A meeting on top of a focus block is read as a 0-minute gap, not as the block being overrun. |
| `focus-eroded` | engine, wrong rule | Same reading, three days in a row. |
| `quiet-travel-with-time` | label contestable | "Client review" + "Partner review" is two stakeholder meetings; stacked_stakes is defensible. |
| `late-friday` | label contestable | Two back-to-back calls at 9pm: "no gap" is true, and late_day_spill is flagged, just not the headline. |
| `late-all-week` | label contestable | Meetings end at 19:30, under the engine's late threshold. |

Fixing the three engine items is a separate change, and its result should be
checked on a **new batch** of weeks, not on these (they are now a regression set).

## Batch 2 (`weeks2.ts`): the honest number

Batch 1 was read, and its misses fixed or explained, by the same person who then
wrote more weeks, so it is a regression set. Batch 2 was written afterwards, with
new situations, titles and shapes and without running the engine on any of it. It
also includes new variations on the themes where batch 1 failed (lunch next to
meetings, events overlapping a focus block), so a fix can be measured here.

First run: **20/28 correct (71%)**, against 83% on batch 1. Speak/silent decision
23/28 (82%), against 75% for the simple load rule and 43% for always silent. Headline
right on 11 of 16 weeks that should speak (69%).

The edge over the load rule is thin, and three of the five wrong decisions are
**false alarms on weeks where silence was right**. For a product that sells
restraint, that is the number to watch.

| Week | Kind | What happened |
| --- | --- | --- |
| `b-quiet-demo-prep` | engine, false alarm | A prep block is counted as a second high-stakes event next to the demo. |
| `b-quiet-one-board` | engine, false alarm | Same: "Board prep" + "Board meeting". |
| `b-quiet-two-then-free` | engine, false alarm | A lunch ends the workday for the recovery rule, so the free afternoon is ignored. |
| `b-retro-on-focus` | engine, wrong rule | Overlap with a focus block read as a 0-minute gap (as in batch 1). |
| `b-focus-overlap-start` | engine, wrong rule | Same. |
| `b-triple-booked` | engine, wrong rule | Overlapping meetings reported as missing recovery, not as double booking. |
| `b-night-calls` | engine/label, missed | Three 8pm calls are under the late threshold and no week-level rule sees the pattern. |
| `b-weekend-work` | gap, missed | No rule looks at weekend work. |

Not fixed here. Each engine fix should be shown to help on one batch without
hurting the other, and the next change to the engine should be judged on a
batch 3 that nobody has looked at.

## After the first engine fixes

Three bugs the benchmark found were fixed in one change:

- **Rest is not load.** A lunch, a workout or a free block no longer needs a gap
  around it or ends the workday for the recovery rule; the time it takes counts as
  gap between the work on either side.
- **Double booking is not missing recovery.** Events that overlap are one stretch of
  work, and 15 minutes or more of work booked on top of other work is now reported
  as overcommitment (critical from 30 minutes).
- **Preparing is not the event.** "Board prep", "Demo rehearsal" and similar no longer
  count as a second high-stakes event next to the thing they prepare for.

| Batch | Before | After |
| --- | --- | --- |
| 1 (the weeks the bugs were found on) | 30/36 (83%) | 32/36 (89%) |
| 2 (unseen when the bugs were fixed) | 20/28 (71%) | 24/28 (86%) |

On batch 2 the speak/silent decision went from 82% to 89% (load rule: 75%) and false
alarms from 3 to 1. No week that was right before became wrong. Batch 2 is the number
to believe, because none of it was used to find the bugs; but it is now also a set
the fixes were checked on, so the next change should be judged on a batch 3.

What is still wrong, and why (the lists in the tests say the same):

- `b-quiet-two-then-free`: two meetings back to back are a zero gap by design, whatever
  else the day holds. Whether that should change is a product question.
- `focus-eroded`, `b-focus-overlap-start`: the double booking is found, but the
  week-level shape outranks it as the headline.
- `b-night-calls`, `b-weekend-work`: a late-evening pattern under the late threshold,
  and weekend work, are things no rule looks at.
- Three batch-1 labels remain contestable (see the table above).

## Four product decisions, and batch 3

Four decisions were taken about what Lyra should say (the open items above):

1. **Back to back only counts when the stretch is long**: three hours of work without a real
   pause, or four events in a row. Two meetings in a row on a light day are silence.
2. **Weekend work**: more than two hours of work marked on a Saturday and Sunday is a
   week-shape warning (never critical, no new rule). Only work with evidence counts: a
   long solo block the classifier merely guessed is deep work (`assumption`) is not a reason to
   say someone works on a Saturday.
3. **Working evenings**: work ending after 19:30 on three or more days is a week-shape warning.
   One or two evenings are not.
4. **A critical double booking is the headline** over the generic week-shape warning.

`weeks3.ts` was written from those decisions before any of them was implemented, and the
engine was run on it once, before the change, to record the starting point. It is an
**acceptance test for the decisions, not an estimate of generalisation**: its labels are the spec.

| Batch | Before the decisions | After |
| --- | --- | --- |
| 1 | 32/36 | 34/36 |
| 2 | 24/28 | 27/28 |
| 3 | 21/29 (72%) | 28/29 (97%) |

Two things worth knowing:

- Part of the earlier "overlap" problem was a side effect of the previous fix: double booking
  raised an overcommitment flag, and a day with that flag was counted as heavy, so three
  double-booked days made `bad_week_shape` critical. A heavy day now means a lot of work,
  not a conflict.
- The weekend rule first raised a false alarm on a four-hour "Football match", read as deep
  work from its length alone. Ignoring guesses made from circumstance removed it, and cost
  `b-weekend-work` ("Release working session" is not recognised as work), which is back to
  missed. Staying silent is the safe side of that trade. (It is found since: a group of three or
  more people is evidence of work even when the title is not.)

Batches 1 and 2 have now been used to find and shape these changes, and batch 3 is the spec,
so **none of the three is an unseen set any more**. The next honest number needs a batch 4
written by someone else, or at least by the same person without the engine in front of them.


## The model head-to-head

`llmCompare.ts` answers the question the keyword work cannot: on titles nobody tuned for, how much
does the engine give up against asking a model? It sends the same rows (title, attendees, time)
and scores both on the same labels, including which rows only one of them got right. The pieces
are tested with a fake model; the live runs are opt-in, need a key and a model id, and the key
stays on the machine that runs them:

```bash
ANTHROPIC_API_KEY=... LLM_MODEL=<model id> npx vitest run src/eval/llm.eval.test.ts
```

That one runs on batch 4, which is spent (its misses were read to decide the tie rule).

### Batch 5, two comparisons

Batch 5 (`holdout5.ts`) is labelled with the owner's 10 classes, not the engine's 8, so
`llmBatch5.ts` runs it two ways:

1. **Roles.** The model picks from the engine's 8 classes and is scored next to the classifier on
   the 5 labels that have an engine class of the same meaning (50 titles, neutral slot: 0
   attendees, 10:00-11:00). Same rows, same labels. Read the confident-mistake rate of each, not
   accuracy alone.
2. **Domains.** The model picks from the owner's 10 labels. The engine cannot answer these, so this
   only shows what a model would do with that taxonomy, label by label.

```bash
ANTHROPIC_API_KEY=... LLM_MODEL=<model id> npx vitest run src/eval/llmBatch5.eval.test.ts
```

It sends the 100 synthetic batch 5 titles (no names, companies or places) to the model. This is an
eval run by whoever holds the key; it is not the product, and the product's consent switches do not
apply to it. A model will usually win on recall, and the engine on being local, free, instant and
silent when unsure. Batch 5 is already spent for any vocabulary change, because its titles and
labels have been read; the next honest number needs a batch 6.

### Batch 5 against a model: result (run on 16 Dec 2026, `claude-sonnet-5-5`)

**Provenance.** The numbers below come from the project owner's own run
(`ANTHROPIC_API_KEY=... LLM_MODEL=claude-sonnet-5-5 npx vitest run src/eval/llmBatch5.eval.test.ts`,
six tests passed in 6.5 s). The owner showed the complete Vitest output in the conversation and the
figures here were checked against it. The output itself is not stored in the repository (it shows a
local path), so the run cannot be reproduced from it; a model's answers can also differ from one run to the next. The harness is
the one in `main` (`llmBatch5.ts`, `llmCompare.ts`, `llmAsk.ts`), unchanged since #65 (`90545b2`);
the run's commit was not recorded. The Lyra column equals the first run recorded above (9 / 5 / 36),
as it should: the classifier was not changed for batch 5.

**Roles** (the model picks from the engine's 8 classes; scored on the 50 titles with an engine class
of the same meaning; metric: the class is right, per title; neutral slot, 0 attendees, 10:00-11:00):

| Batch 5, roles | Right | Wrong class | Unclassified / no answer |
| --- | --- | --- | --- |
| Lyra (classifier) | 9 | 5 | 36 |
| `claude-sonnet-5-5` | 41 | 9 | 0 |

Overlap: both right 9, only the model right 32, only the classifier right 0, neither right 9.

**Domains** (the model picks from the owner's 10 labels; all 100 titles; the classifier cannot answer
these, so only the model is scored): 89 right, 9 wrong, 2 without an answer. Per label, 10 titles each:

| Label | Right | Wrong | No answer |
| --- | --- | --- | --- |
| travel | 10 | 0 | 0 |
| fitness | 10 | 0 | 0 |
| health | 10 | 0 | 0 |
| work | 10 | 0 | 0 |
| family | 9 | 1 | 0 |
| personal | 9 | 0 | 1 |
| food | 9 | 0 | 1 |
| rest | 8 | 2 | 0 |
| social | 8 | 2 | 0 |
| focus | 6 | 4 | 0 |

This table describes the model on this taxonomy. It is not a reason to change the classifier, and
no individual miss was read to adjust anything.

**How to read it.**

- The classifier abstained on 36 of 50 titles. The model answered all 50, got more right and also made
  more mistakes in absolute numbers (9 against 5). On the titles it did answer, the classifier was
  right on 9 of 14 (64%) and the model on 41 of 50 (82%).
- This is a measure of **classifying a title**, with the engine's 8-class taxonomy and no context beyond
  the title. It does not say which of them makes better scheduling decisions: that is the
  assistant test below, whose prompt carries the engine's own labels and is independent of the
  classifier.
- **Batch 5 is used.** Nothing about the classifier was changed because of this result, and its
  individual misses were not read to adjust anything. The next honest number needs a batch 6
  written by the owner.

**The prompts** (from the code that was run, not from the output). Roles, `buildPrompt` in
`llmCompare.ts`, rows in batches of 40: "Classify each calendar event into exactly one class, as a
person would label it for scheduling." plus the 8 class names, "If you cannot tell from the title,
attendees and time, answer "unknown"." and "Answer with one line per event, in order, as
`<number>: <class>`. Nothing else.", then one line per event `<n>. "<title>" | 0 attendees |
10:00-11:00`. Domains, `buildDomainPrompt` in `llmBatch5.ts`, titles in batches of 50: "Classify each
calendar event title into exactly one label, as the person who owns the calendar would." plus the 10
labels, the same "unknown" rule and answer format, then one line per title. The API call
(`llmAsk.ts`) uses `max_tokens: 1500` and no temperature setting; the model id came from `LLM_MODEL`.

# Calibration simulation

`calibrationSim.ts` measures what `QUIET_AFTER = 3` and the 90-day window do to
*invented* people. It is an estimate about the rule, not evidence about real
users: nobody has checked its assumptions against real behaviour.

```bash
EVAL_REPORT=1 npx vitest run src/eval/calibrationSim --disable-console-intercept
```

Assumptions: the person sees one insight of one kind each week for 52 weeks;
each time they answer with probability `answerRate`; an answer is "not useful"
with probability `notUsefulRate`; once the insight is quiet no more answers
come. 4,000 seeded people per cell. A test checks that the simulated rule gives
the same verdict as the real `getQuietedRules` on random histories.

With the engine's rule (3 more "not useful" than "useful" in 90 days), share of
people quieted within a year:

| says "not useful" | answers every week | answers every other week |
| --- | --- | --- |
| 90% of the time | 100% (3 weeks) | 100% (7 weeks) |
| 70% | 100% (5 weeks) | 99% (11 weeks) |
| 50% | 94% (15 weeks) | 78% (20 weeks) |
| 30% | 24% | 23% |
| 10% | 0.2% | 0.4% |

What it shows:

- **It does what it is for.** Someone who mostly says "not useful" gets the
  warning silenced in about 3 to 11 weeks. Someone who nearly always says
  "useful" almost never loses it.
- **It is a balance, not a ratio.** A person who answers "useful" and "not
  useful" equally is quieted within a year about 9 times in 10 (94%), and one
  who says "not useful" only 30% of the time is quieted about 1 time in 4. A
  random walk with no pull reaches +3 sooner or later, and the 90-day window
  resets it so it keeps getting new tries.
- **Requiring "not useful" to be at least 75% of the answers** cuts the 30% case
  from 24% to 6%, but the 50/50 person is still quieted 54% of the time. It is
  not a clean fix, so the engine is **unchanged**. The variant exists only in
  the simulation (`Policy.minShare`).
- Raising `QUIET_AFTER` trades the same thing the other way: 5 quiets the 30%
  case only 7% of the time, but the 70% person takes 9 weeks instead of 5 and
  the 50% person is still quieted 72% of the time.

What it cannot tell you: how real people answer, whether they answer at all
(the UI has not shipped to anyone), and whether "quiet" is what they want when
they are split. The number to collect first is how often real people answer and
how they split. Until then the thresholds stay as they are, with this table as
the cost of that choice.

## Lyra against an assistant (`assistantTest.ts`, `assistantIO.ts`)

Same calendar, same three rules (plus "no overlap; fixed events cannot move"), same candidate times, three contenders:

- **Lyra (full)**: `compareSlots(...).best`, or none. It also vetoes a time for alerts beyond the three rules (a day that becomes all meetings).
- **Lyra (shared rules)**: only what the assistant is told. Of the times that break none of the rules and overlap nothing, the one that takes the least from the longest free stretch, then the first listed; none if there is no such time. The gap between this column and the full one is what the extra alerts change.
- **The assistant**: a model, or a chat assistant, asked for one line of JSON, `{"choice": <number or null>}`.

**One criterion on both sides, and the prompt words each rule the way the engine measures it** (`caused`): the longest free stretch of the day falls below the limit and below what it was; a no-meeting window that had no meeting now has one; the day's longest run of meetings is over the limit and longer than it was (lengthening a run that is not the day's longest does not count). A problem already in the calendar without the new meeting is not held against any time. An overlap always counts. The tie-break is also in the prompt.

**What counts as a meeting, and as free time, is not left to a title.** Every event in the prompt carries the engine's own label, `[meeting, busy]`, `[not a meeting, busy]`, `[not a meeting, free]` or `[meeting, free]`, computed with the same two predicates the rules use (`isMeeting` for the no-meeting window and the runs, `isFreeBlock` for the free stretch). The prompt says what each part means, and that the new meeting is a meeting and busy. So a solo "Weekly call" is a meeting for both contenders and a "Free block" takes no free time for either: the test measures who picks the better time, not who guesses the classification.

The person's own answer is the ground truth: a time, **any of several** (`expected: [1, 3]`), or none (`expected: null`). Per contender the report counts rule violations in the chosen time, corrections (an answer that is not one the person accepts), and how often "none" was said when none was right. Extra alerts are shown apart and are not violations.

Files: `assistantTest.ts` (harness), `assistantIO.ts` (prompts file and answers file), `assistantSmoke.ts` (seven cases by Claude that only exercise the plumbing: not a score), `assistantLot.ts` (the lot; empty until the owner writes it, format in its header), `assistantTest.eval.test.ts` (offline tests with fake assistants, plus the opt-in runs).

### An assistant you cannot call by API (a custom GPT)

```
ASSISTANT_PROMPTS_OUT=prompts.json npx vitest run src/eval/assistantTest.eval.test.ts
```

writes one prompt per case: `{id, prompt}` and nothing else, with no right answer and no `why`. Case ids must be neutral (`L01`); the export refuses ids that read like words. Run each prompt in a **new conversation**, and paste the reply as it is into the answers file. A reply is read only if it is one JSON object (a code fence around it is fine) whose `choice` is a whole number in the list or `null`; prose around it, `1.5`, `"1"`, `nullish` or `none` are unreadable answers:

```json
{"answers": [{"id": "L01", "answer": "{\"choice\": 2}"}, {"id": "L02", "choice": null}]}
```

(`answer` is the reply as pasted; `choice` is for one you read yourself, a whole number or `null`.) Then:

```
ASSISTANT_ANSWERS=answers.json ASSISTANT_NAME=ChatGPT npx vitest run src/eval/assistantTest.eval.test.ts
```

The importer stops, and scores nothing, on a file that is not JSON or not this shape, an entry without an id or with both or neither of `answer` and `choice`, a **duplicate id** (it does not pick one), an **unknown id**, or a case with **no answer**. An answer that cannot be read (no choice in it, a number outside the list, a `choice` that is not a whole number or `null`) is listed and scored as an unreadable answer, a correction. It is never turned into "none".

### A model with an API key

```
ANTHROPIC_API_KEY=... LLM_MODEL=<id> npx vitest run src/eval/assistantTest.eval.test.ts
```

The key stays on the owner's machine; the model and the prompt are the owner's choice.

Same discipline as the hold-out batches: the lot is written by the person, including cases where the right answer is none; once a result is read, do not change the rules, the prompt or Lyra to fix a case, add new cases instead. While `assistantLot.ts` is empty the runs use the smoke cases and say so: that is not evidence for any contender.
