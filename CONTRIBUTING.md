# Contributing

## Setup

```bash
npm ci
npm run check   # lint, typecheck, tests with coverage
```

## Principles

- **Rules are pure.** A rule takes events and returns a `Flag` or `null`. It
  holds no state and builds no sentences.
- **Words live in `src/copy/`.** Rules pass facts to the `Copy` catalog. A new
  message needs an entry in `types.ts`, `en.ts` and `pt-BR.ts`; TypeScript
  enforces this.
- **Numbers live in `src/thresholds.ts`, keywords in `src/keywords.ts`.**
  Tests derive their expectations from these, not from copies of the values.
- **Silence is a valid answer.** Do not lower a confidence bar to make the
  engine say more.
- **Storage is injected.** Use `getStorage()`, never `localStorage`.

## Adding a rule

1. Create `src/rules/<name>.ts`, exporting a function with the signature of
   the others, and register it in `src/rules/index.ts`.
2. Add its id to `RuleId` and its priority to `RULE_PRIORITY`.
3. Add its wording to every catalog (`flags.<rule>`, `headlines`, `fixes`).
4. Add a regression test and, if it changes the judgement of a recognisable
   week, a golden week in `engine.evaluation.test.ts`.

## Pull requests

CI runs lint, typecheck, tests and coverage on Node 20 and 22. A change that
alters engine output must say so in the description and explain why.
