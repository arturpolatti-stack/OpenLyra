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

## Releasing

Releases are cut by the maintainer; the package is `private` until that is
decided on purpose.

1. Move the `[Unreleased]` entries of `CHANGELOG.md` under a new version.
2. `npm version <major|minor|patch>` (bumps `package.json`, tags the commit).
3. `npm run check` (lint, typecheck, tests with coverage, build, smoke test).
4. Remove `"private": true`, then `npm publish --provenance --access public`.
5. Push the tag.

## Protecting `main`

Settings → Rules → Rulesets → new branch ruleset for `main`:
require a pull request, require the `check (20)` and `check (22)` status
checks to pass, block force pushes and deletion. Enable *Automatically
delete head branches* under Settings → General.
