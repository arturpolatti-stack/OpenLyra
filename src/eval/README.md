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
