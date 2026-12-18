# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). Versions follow
[Semantic Versioning](https://semver.org/); the public API is whatever
`src/index.ts` exports.

## [Unreleased]

### Changed
- A high-stakes title word no longer counts on its own for an event with nobody else that starts outside 9:00-17:59, in the classifier and in the rules' own check (`isStakesEvent`). `"Bring a board game"` at 19:00 used to be listed as a third high-stakes event in a stacked-stakes alert. Corrections and learned words are untouched. No change on the corpus, hold-out batches 1-4 or the week benchmark; batch 5 has no times, so it cannot show it.
- ui: the playground's fonts are bundled (`@fontsource`, Latin subset) instead of loaded from Google Fonts: no third-party request when it opens.

### Added
- `classQuestions` asks the question that settles the most. The order is now by reach: the title's own events, plus those of the other titles of the week Lyra cannot tell that share a word with it (answers on two titles with a word teach the word to every later one), plus a bonus for a title that shares a word with one already answered (one more answer makes the word count). Then the old order: repeats, longest, earliest. Each `ClassQuestion` carries `related` (up to three such titles) and `describeClassQuestion` a `hint` ("Also helps with “Zorbing notes”.", `ClassQuestionsCopy.related`, optional, English fallback), which the playground card shows. Both new fields are optional, so a question stored by an older host still reads. New `loadSingleSupportWords` in `learnedWords.ts`.
- Classifier: what the event says besides its title. When the title tells nothing, the calendar and the surroundings can decide, all optional and all read from fields the host may already send: `eventType: 'focusTime'` is deep work with high confidence (the calendar itself says so); a pair of people with a video-call link (Zoom, Meet, Teams, Webex… in `location` or `description`) or a guest from outside (`attendeeDetails[].isExternal`) is a meeting; a `location` that names an airport or station is travel, a gym recovery, a clinic personal; a timed `outOfOffice` event is personal. These are assumptions (medium confidence, `signals` start with `context:`), never beat a title or a correction by the person, and leave an ordinary address or a bare link with nobody else unclassified. The signal that decided now comes first in `signals`. Fewer `classQuestions` as a result. The scored corpus and hold-out batches carry no location, description or event type, so their numbers do not change; the effect on real calendars is not measured yet.
- README: a "State of accuracy" section with the numbers from `src/eval/README.md` (week benchmark, classifier on the corpus and on every hold-out batch, batch 5 against a model) and what they mean; a "Beyond the weekly insight" section for the what-if layer, the assistant view and the class questions; the code layout lists those files. Corrected the Known limits that had gone stale (multi-day events, the build and the private package, the work-week defaults, the server that is not in this repository).
- `classQuestionsAsync(week, { backendUrl, authToken, useModelNormalization, max })`: the same questions for a host that reads titles through the backend's model translation. A title the model translates into something Lyra can classify is not asked about. Without the opt-in (off by default) it is exactly `classQuestions` and nothing leaves the device; with it the titles go to the same `/api/normalize` endpoint as `analyzeWeekAsync`, and a failed call falls back to the local reading.
- Playground: a "What kind of event is this?" section and a `ClassQuestionCard` component. For titles Lyra cannot classify it asks (at most three), stores the answer as a correction and stops asking; "None of these" is remembered; "Forget what it learned" starts over. The answers also feed the week's insight on the page (a fresh in-memory store each run, nothing is stored in the browser), and the section says whether they changed it. Everything stays in the tab.
- `whatIf` / `compareSlots`: a day marked away is blocked. An all-day event that says the person is away (the calendar's own `eventType: 'outOfOffice'`, or a title such as "Out of office", "OOO", "Vacation", "Holiday", "Offline", "Férias", "Feriado", "Folga") makes every time that day `blocked`, whatever the hour, and says so (`Overlap.allDay`, wording `awayDay` in en and pt-BR; a catalog without it gets English). A several-day absence covers each day up to `endDate`, inclusive (for all-day events `endDate` is the last day; a host reading Google Calendar sends the day before its exclusive end). Other all-day events (a birthday, a sprint, a deadline) change nothing, as before, and a declined absence is no absence. New optional `CalendarEvent.eventType`. An outside assistant still only sees `blocked`, never why.
- Lyra asks what an event is when it cannot tell. `classQuestions(week)` lists the events the classifier stays silent about (what it does on most titles it was not tuned for), at most 3 by default, one question per title however often it repeats, the repeating and longest first; never all-day, declined, free/busy or untitled events. `answerClassQuestion(question, class)` stores the person's answer as a correction, so the title is classified from then on and words shared by two or more corrected titles carry to others; `skipClassQuestion` stops asking about a title (`resetSkippedClassQuestions` undoes it). `describeClassQuestion(question, copy?)` gives the wording (optional `Copy.classQuestions`, English and pt-BR; the class labels are `Copy.eventClassLabels`). Lyra only asks; nothing is classified, booked or moved without the person's answer, and the questions hold titles, so they are for the person's device and never part of `toShareable`. Uses the local pre-scan only: the async, backend-translated path is not asked about yet.
- `src/eval/assistantTest.ts`: the Lyra-against-an-assistant test. Three contenders get the same calendar, rules and candidate times: Lyra (full), Lyra (shared rules: the three rules and no overlap, nothing else) and the assistant. One criterion for all, stated in the prompt: a rule counts against a time only if the new meeting causes the problem or makes one that already exists worse. The report counts rule violations, corrections against the person's own answer (a time, any of several, or none) and how often "suggest nothing" was right. `assistantIO.ts` writes a prompts file (no right answer in it) for an assistant you cannot call by API and scores a pasted answers file, flagging duplicate, missing and unknown ids; an unreadable answer is never "none". The lot is the owner's to write (`assistantLot.ts`, empty); seven smoke cases only exercise the harness. Test code only: no change to the engine or the public API.
- ui: the what-if panel now records what the person decides. Under each time: Accept, Decline, and Accept anyway (an exception, for that time only; not offered for a time that fits). A "Your decisions" list lets them change or forget any decision, a "Does this rule still hold?" card appears after three exceptions to a rule with Keep it / Relax it / Turn it off, and the three rules are the stored ones, so an answer moves them (with a short log of what changed). `SlotComparison` takes an optional `renderActions`. All of it lives in one in-memory store in the page: nothing is stored in the browser, sent or booked.
- Lyra learns that a rule stopped holding, with the person's say-so. The what-if rules are now stored per person (`getPersonRuleOverrides`, `setPersonRules`, `resetPersonRules`; `whatIf` uses them unless a call passes its own `rules`), and every change is logged with what it replaced (`getRuleChanges`). `proposeRelaxation(rule)` turns three or more exceptions into a proposal from the person's own numbers (least free time accepted, longest meeting run accepted, the lunch window they put meetings in); `answerRevisit(rule, 'keep' | 'relax' | 'off')` is the person's answer. Lyra never changes a rule by itself. Decisions now also remember the numbers behind a broken rule (`measured`, `windows`); older entries without them simply give no proposal.
- A log of the person's decisions about proposed times, on the device: `recordDecision(impact, 'accepted' | 'declined' | 'exception')`, `getDecisions`, `correctDecision` (keeps what it was changed from), `forgetDecision`, `resetDecisions`. An exception is for that slot only (`exceptionFor`, which ends with its day when the host passes `today`) and never authorises booking or moving anything. Entries hold the slot, what Lyra said, the rules it would have broken and the choice: no titles or attendees. `rulesToRevisit` names a rule after three exceptions to it in 90 days so the host can ask whether it still holds; `dismissRevisit` records the answer. Lyra never relaxes a rule by itself.
- ui: a sample week, "One good block", for the what-if panel: Wednesday has one two-hour free stretch; the panel starts with a time that splits it, a Friday time that fits, and one in the lunch window. A sample week can now set the times the panel starts with.
- `describeImpact` / `describeComparison`: the what-if result in words ("Wednesday 11:00–11:30 works, at a price. Leaves no free stretch of 2h or more in the day."), in English and Portuguese. The wording is an optional `Copy.whatIf`; a catalog without it gets English. `RuleResult` now carries the `limit` it was measured against. This text names the person's events: it is for them, not for an outside assistant (use `toShareable`).
- ui: `SlotComparison` and a "What if the meeting goes here?" panel in the playground: three candidate times against the chosen week and three editable rules, best first. Nothing is stored, sent or booked.
- `toShareable(compareSlots(...))`: what an outside assistant may be told about candidate slots. Each slot gets `free`, `costs` or `blocked` and the minutes of focus it would cost; no titles, ids, alert text or rule names. Built from an allow-list, so a field added to the full result stays private until added on purpose. `mayBook` is always `false`: seeing the result is never permission to book or move anything.
- `whatIf(week, slot, options?)` and `compareSlots(week, slots, options?)`: what a proposed meeting does to the day, as facts. Three editable rules (keep one free stretch of N minutes, no meetings in given windows, a cap on back-to-back meeting minutes; `DEFAULT_WHAT_IF_RULES`), the alerts the slot would create or clear, the events it overlaps and whether they can move, and a ranking where `best` is `null` when no slot is clean. Read-only: it writes nothing to the learning store and never books or moves anything. Not yet: exceptions that expire, wording, and a version of the result that is safe to send to an outside assistant (it carries titles of other events).
- Playground: `FeedbackBar` ("Was this useful?"), an `InsightCard` `onFeedback` prop and a "What Lyra has learned" panel that shows the calibration quieting a warning, with a reset. Answers live in page state only.
- Classifier hold-out batch 4 (`src/eval/holdout4.ts`, 84 titles), first run 43/84 (51%), 7 confident mistakes.
- Per-person calibration, stored locally and never uploaded. Corrections now generalise through words:
  a word that two or more corrected titles agree on (80%) classifies new titles with that word
  (signal `user:learned:<word>`); it overrules built-in title evidence only with three or more titles.
  `recordInsightFeedback(ruleId, 'useful' | 'not_useful')` quiets a rule's warnings once "not useful"
  leads by 3 within 90 days; criticals are never quieted. `getQuietedRules` and `resetCalibration` complete the API. `resetCorrections` forgets every
  correction and the words learned from them (`resetCalibration` only forgets insight feedback).
- Bundle budget for the ui (`npm run size:ui`, 420 kB gzip of JavaScript; currently 380 kB), enforced in CI. About a third of the bundle is the `tinyld` language model.
- `pullImmovabilityFromBackend` (read learned patterns back, behind `syncConsent`) and
  `deleteImmovabilityDataFromBackend` (ask the backend to erase the person's data, no consent needed).
  The server side is specified in `docs/backend-contract.md`; it is not implemented here.
- Classifier hold-out batches 2 and 3 (`src/eval/holdout2.ts`, `holdout3.ts`) with recorded baselines; the README explains which batches are burned and why a 200-word vocabulary pass was not merged.
- Classifier hold-out set (`src/eval/holdout.ts`, 99 titles written without consulting the keyword lists): first run 53/99 (54%), against 97% on the tuned corpus.
- Classifier eval report now includes accuracy per detected title language.
- `CalendarEvent.endDate` (optional): events that end on a later day are split into one piece per day
  (ids `<id>+<n>d`, at most 14 days). `24:00` is accepted as an end time.
- `docs/backend-contract.md`: request/response, auth, timeouts and consent for `/api/normalize` and `/api/immovable-patterns`; proposals for reading and deleting data.
- Public API in `src/index.ts`, ESM build with type declarations (`npm run build`).
- `LyraConfig.syncConsent`: backend sync of learned patterns is opt-in.
- Classifier evaluation corpus and report (`src/eval/`).
- Brazilian Portuguese wording for every flag; `Copy` catalog contract.
- Injectable storage (`setStorage`), input sanitisation, network timeouts.
- Week benchmark (`src/eval/weeks.ts`, `weeks2.ts`): 64 hand-written weeks scored on speak-or-silent and on the
  headline rule. First run 30/36 on batch 1 and 20/28 on the unseen batch 2; the misses (lunch counted as load,
  overlap read as a zero gap, a prep block counted as a high-stakes event, no rule for weekend work) are
  listed and left for a separate change.

### Fixed
- `whatIf`/`compareSlots`: an all-day event over two days or more that is not an absence (a conference, a trip: new `isLongAllDay`) no longer lets every slot through as `clean`. A slot on any day it covers is `costly`, never `blocked`, with a movable conflict marked `multiDay` and its own wording (`reasons.multiDay`, optional, English fallback). An absence still blocks; a one-day all-day event, a birthday and other typed events are unchanged.
- `whatIf`/`compareSlots`: a slot outside the person's working time no longer comes out `clean`. Outside `dayStart`–`dayEnd` (09:00–18:00 by default) or on a day that is not in the new `WhatIfRules.workDays` (Monday to Friday by default; stored by `setPersonRules`) it is `costly`, never `blocked`, with its own wording (`reasons.outsideHours`, `reasons.nonWorkDay`, optional, English fallback). `Impact.offHours` says which and `cost.offHours` counts it; `compareSlots` ranks the in-hours slot first. Before, 06:30 or a Saturday noon was `clean` and only the engine's late-day alert (after 20:30) caught anything.
- Events of a day or more (a conference, an offsite): `sanitizeEvents` no longer turns the days in between into one 24-hour block. The middle days count the working day (09:00–18:00), the first day runs from the start to 18:00 (to midnight when it starts after 18:00) and the last from 09:00 (from midnight when it ends before 09:00). Before, a three-day offsite put 1440 minutes of load on the middle day, made the week read as overloaded and left no evening free in `whatIf`. Overnight events shorter than a day (22:00→01:00) are split at midnight as before. All-day multi-day events are untouched.
- `whatIf`/`compareSlots`: a slot that runs past midnight no longer throws. New optional `Slot.endDate` (must be the day right after `date`; `endTime` is on that day): the slot is judged as two same-day pieces, so overlaps and away days on either side count, a rule is caused if either day caused it, and the focus loss adds up. Ending exactly at `00:00` of the next day is a same-day slot. Without `endDate`, a backwards range (`23:00`→`01:00`) still throws, now as a deliberate guard against a typo. The text says "Tue 23:00–Wed 01:00" and the assistant view carries `endDate`.
- Pending invites: an invite is pending when `isPending` is true **or** `selfResponseStatus` is `needsAction` (new `isPendingInvite`), so hosts that send only the response status are handled by the week analysis too. `whatIf` now treats a pending invite as not yet real: it takes no part in the free-stretch, window and run rules or in the alert baseline, as in the week analysis. Putting a slot on top of one is a soft cost: the slot comes out `costly` (never `blocked`), with a movable conflict marked `pending` and its own wording (`WhatIfCopy.reasons.pendingOverlap`, optional, English fallback). A tentative invite stays real.
- An event the person declined (`selfResponseStatus: 'declined'`) is no longer on their calendar for the engine: `sanitizeEvents` drops it, so it takes no free time, makes no overlap in `whatIf` and adds no load to the week analysis. Before, a declined all-day meeting made every proposed time look costly and a week of declined meetings looked overloaded. Tentative, pending and unanswered events are unchanged.
- `whatIf`: overlapping a free block ("Free", "Bloqueio") is no longer reported as a conflict. The block already took no free time in the rules; now it is consistent.
- Assistant test (test code only): each event in the assistant's prompt now carries the engine's own label (`[meeting, busy]`, `[not a meeting, free]`, ...), computed with the predicates the rules use, so a solo "Weekly call" counts as a meeting and a free block takes no free time for the assistant as it does for Lyra. The prompt explains the labels.
- Assistant test (test code only): an answer is read only if it is one JSON object whose `choice` is a whole number in the list or `null`; `{"choice":1.5}` used to be read as 1 and `{"choice":nullish}` as none, and prose around the JSON, `none` and `choice: none` are now unreadable too. The run rule in the assistant's prompt now says what the engine measures (the day's longest run over the limit and longer than it was), so lengthening a run that is not the longest no longer counts on one side only.
- A day with double booking was counted as a heavy day, so three double-booked days made the week
  look collapsed (`bad_week_shape` critical). Heavy now means a lot of work.
- Recovery: a lunch, workout or free block is rest, not load (it no longer ends the workday for the
  rule or needs a gap around it), and overlapping events count as one stretch of work.
- Overcommitment now reports double booking (15 minutes or more of work booked on top of other work;
  critical from 30), with English and Portuguese wording. Overlap used to surface as "no room to breathe".
- Stacked stakes: a preparation block ("Board prep", "Demo rehearsal") no longer counts as a second
  high-stakes event. On the week benchmark: batch 1 30/36 to 32/36, unseen batch 2 20/28 to 24/28.
- `formatDuration` printed under an hour as `0h30m`; it now prints `30m`.
- `analyzeWeek` no longer throws when an event has an `attendeeDetails` that is not a list, or is all-day with missing or malformed times. Both were found by the new randomised test (`src/sanitizeEvents.fuzz.test.ts`, 400 seeds in CI; 6,000 passed once locally).

### Changed
- A tie between two classes that both have title evidence is now an assumption (medium), not high confidence. Right answers unchanged on every set; confident mistakes fall on the corpus and batches 1 and 2, not on batches 3 and 4.
- Keyword matching ignores accents ("reuniao" matches "reunião").
- Recovery only flags a stretch of work with no real pause when it is long (three hours, or four events in
  a row). Two meetings back to back on a light day are no longer "no room to breathe".
- `bad_week_shape` also warns about weekend work (more than two hours of work with evidence of being work)
  and about work ending after 19:30 on three or more days, in English and Portuguese.
- A critical double booking is ranked above the week-shape warning. `Flag.kind` (`'double_booking'`) is new
  and optional. Week benchmark: batch 1 32/36 to 34/36, batch 2 24/28 to 27/28, batch 3 21/29 to 28/29.
- Backend contract: now says a backend must refuse token-less requests, and describes what the reference
  backend implements (the product backend now serves the read and delete endpoints).
- Events with no keyword in the title are no longer guessed from circumstance alone, except a solo block
  of 90 minutes or more (deep work) and a group of three or more (meeting). Short solo events such as a
  physio visit or a nap now stay unclassified instead of being called deep work. On the hold-out set,
  wrong-class answers fell from 46 to 21 (27 are now left unclassified); the tuned corpus is unchanged.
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
