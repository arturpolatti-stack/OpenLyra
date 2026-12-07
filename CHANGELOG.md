# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow
[Semantic Versioning](https://semver.org/); the public API is whatever
`src/index.ts` exports.

## [Unreleased]

### Added
- Public API in `src/index.ts`, ESM build with type declarations (`npm run build`).
- `LyraConfig.syncConsent`: backend sync of learned patterns is opt-in.
- Classifier evaluation corpus and report (`src/eval/`).
- Brazilian Portuguese wording for every flag; `Copy` catalog contract.
- Injectable storage (`setStorage`), input sanitisation, network timeouts.

### Changed
- Events that cross midnight are split at 24:00: the next day now carries its share of the
  load (continuation id `<id>+1d`) instead of the overflow being dropped.
- Event titles decide the class before duration, hour or attendees; `high`
  confidence requires title evidence.
- Keywords of three letters or fewer match whole words only.
- Duplicate event ids are renamed per occurrence.

### Fixed
- Accented title patterns, unbounded corrections store, crashes on missing
  `attendees`, order-dependent sighting date, weekday names shifting with the
  device time zone.
