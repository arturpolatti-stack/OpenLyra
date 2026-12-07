# Security policy

## Reporting a vulnerability

Please do not open a public issue. Use GitHub's private
[security advisory](https://github.com/arturpolatti-stack/OpenLyra/security/advisories/new)
form for this repository. Include what you found, how to reproduce it and
which version or commit it affects.

## What the engine handles

Calendar titles, attendee lists and locations are personal data. The engine:

- sends nothing over the network unless the person has opted in: titles go to
  the normalisation endpoint only from `analyzeWeekAsync` with
  `useModelNormalization` on (default off), and learned patterns only from
  `syncImmovabilityToBackend` with `syncConsent` on (default off);
- sends a bearer token only over `https`, to a relative path or to loopback;
- treats everything read from storage as untrusted and validates it;
- applies a timeout to every request.

Hosts remain responsible for where they store learned state and for the
backend they point the engine at.
