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
