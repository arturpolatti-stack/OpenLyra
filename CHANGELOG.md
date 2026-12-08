# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow
[Semantic Versioning](https://semver.org/); the public API is whatever
`src/index.ts` exports.

## [Unreleased]

### Added
- `pullImmovabilityFromBackend` (read learned patterns back, behind `syncConsent`) and
  `deleteImmovabilityDataFromBackend` (ask the backend to erase the person's data, no consent needed).
  The server side is specified in `docs/backend-contract.md`; it is not implemented here.
- Classifier eval report now includes accuracy per detected title language.
- `CalendarEvent.endDate` (optional): events that end on a later day are split into one piece per day
  (ids `<id>+<n>d`, at most 14 days). `24:00` is accepted as an end time.
- `docs/backend-contract.md`: request/response, auth, timeouts and consent for `/api/normalize` and `/api/immovable-patterns`; proposals for reading and deleting data.
- Public API in `src/index.ts`, ESM build with type declarations (`npm run build`).
- `LyraConfig.syncConsent`: backend sync of learned patterns is opt-in.
- Classifier evaluation corpus and report (`src/eval/`).
- Brazilian Portuguese wording for every flag; `Copy` catalog contract.
- Injectable storage (`setStorage`), input sanitisation, network timeouts.

### Changed
- `comida` (Spanish and Portuguese for a shared meal) normalises to `lunch`, so "Comida de empresa" is classified as social.
- Events that cross midnight are split at 24:00: the next day now carries its share of the
  load (continuation id `<id>+1d`) instead of the overflow being dropped.
- **Breaking default:** `useModelNormalization` is now `false`. Event titles reach the
  normalisation endpoint only after the host asks the person and calls
  `setConfig({ useModelNormalization: true })`. Hosts that relied on the old default must opt in.
- `deceptive_safety` is critical (medium confidence) only when inference confirms the
  squeezed block is protected work; otherwise it is a low-confidence warning, which
  triage drops. It no longer surfaces as critical at low confidence.
- Event titles decide the class before duration, hour or attendees; `high`
  confidence requires title evidence.
- Keywords of three letters or fewer match whole words only.
- Duplicate event ids are renamed per occurrence.

### Fixed
- Accented title patterns, unbounded corrections store, crashes on missing
  `attendees`, order-dependent sighting date, weekday names shifting with the
  device time zone.
