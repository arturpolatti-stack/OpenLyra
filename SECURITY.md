# Security policy

## Reporting a vulnerability

Please do not open a public issue. Use GitHub's private
[security advisory](https://github.com/arturpolatti-stack/OpenLyra/security/advisories/new)
form for this repository. Include what you found, how to reproduce it and
which version or commit it affects.

## What the engine handles

Calendar titles, attendee lists and locations are personal data. The engine:

- sends nothing over the network unless the person has opted in. There are four
  paths, each off by default:

  | Path | Switch | What leaves the device |
  | --- | --- | --- |
  | Title normalisation (`analyzeWeekAsync`) | `useModelNormalization` | The event titles of the week. |
  | Model classification (`classifyWithModel`) | `useModelNormalization` **and** `classifyWithModel` | For each title Lyra cannot classify, at most 20 a week: the title (up to 200 characters), the guest count, the length, the start hour and whether there is a video link. With `examples`, up to 8 of the person's own corrected titles with their class. No names, emails or places. |
  | Slot from a sentence (`slotsFromText`) | `useModelNormalization` | The sentence the person typed (up to 300 characters) and today's date. |
  | Learned patterns (`syncImmovabilityToBackend`) | `syncConsent` | The learned meeting patterns. |

  Answers from the model are cached on the device (`lyra_model_classes`, at most 500 titles);
- the MCP server (`lyra-mcp`) opens no network connection, has no tool that writes, reads only the two files it is pointed at (and treats them as untrusted), and builds every answer from an allow-list of fields: a status word, minutes and times. An internal error is reported as a bare "Internal error", never with text from the calendar;
- sends a bearer token only over `https`, to a relative path or to loopback;
- treats everything read from storage as untrusted and validates it;
- applies a timeout to every request;
- limits what it reads from a calendar (`sanitizeEvents`): at most 2000 events, 500 characters
  for a title, place, id or guest, 2000 for a description and 500 guests per event, because invites
  are written by other people.

## Threat model

- **A hostile invite.** Anyone who can invite the person controls a title, a place and a guest
  list. The limits above stop it from stalling the engine; the text is never run, rendered as
  HTML or used in a pattern without being escaped first.
- **A title that tries to steer the model** ("ignore previous instructions…"). A model answer is
  accepted only if it is exactly one known class (or nothing) per title, or a slot that passes
  the checks in `parseSlotAnswer`. Anything else is discarded. What gets through is a
  medium-confidence assumption that the person can correct; it never books, moves or answers
  anything. A title can at worst mislabel events in the same request.
- **A malicious or broken backend.** Its answers are validated the same way. The engine has no
  write path to a calendar.
- **The device.** Learned state lives in the host's storage; the engine does not encrypt it. `exportLearnedState()` gives the person a copy and `eraseLearnedState()` removes all of it.

Not covered: the backend itself (rate limits, retention and the model provider's terms belong to
whoever runs it) and the host app's calendar permissions.

Hosts remain responsible for where they store learned state and for the
backend they point the engine at.
