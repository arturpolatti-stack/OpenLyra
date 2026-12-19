# Backend contract

The engine works fully offline. It talks to a backend in two optional places.
This page is the contract a backend must meet. The engine's client side of
every call below is implemented and tested. The backend is not part of this
repository; the product's own backend implements this contract (including the
read and delete endpoints), and its behaviour is noted below where it goes
beyond what the client requires.

Both calls are made by `src/network.ts` helpers, so they share these rules:

- **Opt-in.** Nothing is sent unless the person agreed (see [Consent](#consent)).
- **Auth.** If the host passes `authToken`, the request carries
  `Authorization: Bearer <token>`. The token is attached only over `https`, to
  a same-origin relative path (`/...`), or to loopback (`localhost`,
  `127.0.0.1`, `[::1]`) over `http`. For any other URL the request is sent
  **without** the header.
- **Timeout.** 5 seconds (`AbortController`). A slow backend never blocks the engine.
- **Content type.** `application/json` in both directions.
- **Failure is silent.** Network errors, timeouts, non-2xx responses and malformed
  bodies never throw to the host. The engine falls back to local behaviour.

`backendUrl` is an origin or a path. The engine strips trailing slashes and
appends the endpoint path unless the URL already ends with it.

## Consent

| Setting | Default | Gates |
| --- | --- | --- |
| `useModelNormalization` | `false` | `POST /api/normalize` (only from `analyzeWeekAsync`) |
| `useModelNormalization` | `false` | also `POST /api/parse-slot` (from `slotsFromText`, when the person submits a sentence) |
| `classifyWithModel` | `false` | `POST /api/classify` (needs `useModelNormalization` too; from `analyzeWeekAsync` and `classQuestionsAsync`) |
| `syncConsent` | `false` | `POST /api/immovable-patterns` |

Both are set with `setConfig`. Normalisation consent can also be overridden per
call (`analyzeWeekAsync(..., { useModelNormalization: true })`). Sync consent is
read on every call, and only the literal `true` counts.

## `POST /api/normalize`

Translates and cleans event titles so the keyword classifier can read titles in
any language. Sent by `analyzeWeekAsync` when normalisation is on.

**Request**

```json
{ "titles": ["Reunião de planejamento", "Almoço com o time"] }
```

`titles` holds the raw titles of the week, in event order. They are personal
data: the backend must not log or retain them beyond serving the request.

**Response** `200`

```json
{ "normalized": ["planning meeting", "team lunch"] }
```

The engine accepts the body only if **all** hold; otherwise it discards the
response and uses the local regex normaliser:

- `normalized` is an array with exactly as many entries as `titles`, same order;
- every entry is a string of at most 500 characters.

Any other status code, or a response that fails these checks, counts as
unavailable. No error body is read.

## `POST /api/parse-slot`

Turns a sentence the person typed into candidate times. Sent only by `slotsFromText`,
when the person submits a sentence and `useModelNormalization` is on.

**Request**

```json
{ "text": "what if Thursday afternoon, 2 to 3?", "today": "2026-06-01" }
```

`text` is at most 300 characters; `today` is the person's local date. Nothing else is sent:
no calendar, no titles from the calendar. The sentence is personal data: do not log or retain it.

**Response** `200`

```json
{ "slots": [{ "date": "2026-06-04", "startTime": "14:00", "endTime": "15:00" }] }
```

Up to five slots; `endDate` (the next day) only for a slot past midnight. The client keeps a
slot only if its date is real and between today and 90 days ahead, times are `HH:MM`, the end is
after the start (at most 12 hours), and drops every other field. An empty list means "not understood".

## `POST /api/classify`

Says what kind of event a title is, for titles the engine's own classifier leaves
blank. Sent only when `useModelNormalization` **and** `classifyWithModel` are on.

**Request**

```json
{
  "items": [
    { "title": "Zorbing ideas", "attendeeCount": 1, "durationMin": 60, "hour": 10, "hasLink": false }
  ]
}
```

At most 20 items, one per distinct title. The request may also carry `"examples": [{ "title": "padel with ana", "class": "social" }]`:
up to 8 of the person's own corrected titles (lower-cased) with the class they gave, so the model can learn their
vocabulary. The backend uses them as hints in its prompt and caps them at 10. A host can switch them off with
`askModelClasses(events, { examples: false })`; they are the only titles that are not from the week being read. `attendeeCount` is how many people are
invited, `hour` the start hour (0-23), `hasLink` only whether a video-call link is
present. Emails, location, description and the link itself are never sent. The
title is personal data: the backend must not log or retain it beyond serving the
request, and should ask its model provider for zero retention.

**Response** `200`

```json
{ "classes": ["social"] }
```

`classes` has exactly one entry per item, in order: one of `high-stakes`,
`deep-work`, `collaborative`, `administrative`, `social`, `personal`, `travel`,
`recovery`, or `null` when the model is not sure. Anything else, or a different
length, discards the whole response. The answer is cached on the device, used
only to fill a blank, and treated as an assumption (see the README).

## `POST /api/immovable-patterns`

Lets learned "this recurring meeting is immovable" patterns persist across
devices. Fire-and-forget: sent by `syncImmovabilityToBackend`, which returns
whether a request was started. The response is **never read**.

**Request**

```json
{
  "sightings": [
    { "titlePattern": "weekly sync", "attendeeCount": 6, "today": "2026-12-07" }
  ]
}
```

- `titlePattern`: the title lower-cased, with punctuation removed and spaces
  collapsed (`patternKey`). Never the raw title.
- `attendeeCount`: number of attendees on that event.
- `today`: the host's local date, `YYYY-MM-DD`.
- All-day events and events without a title are skipped. If nothing is left,
  no request is made.

**Response**: any `2xx`. The body is ignored.

Uploading never changes local records. To bring other devices' patterns back, the
host calls `pullImmovabilityFromBackend` (next section).

## `GET /api/immovable-patterns`

Client: `pullImmovabilityFromBackend(backendUrl?, authToken?)`, which resolves to
the number of records merged. It needs the same `syncConsent` as the upload and
returns `0` without making a request when consent is off.

The backend returns the person's records:

```json
{
  "records": [
    {
      "titlePattern": "weekly sync",
      "firstSeen": "2026-09-01",
      "lastSeen": "2026-12-07",
      "seenCount": 14,
      "attendeeHighWaterMark": 6,
      "confirmedByUser": false,
      "score": 0.82
    }
  ]
}
```

The shape mirrors `ImmovabilityRecord`. The client treats the response as
untrusted:

- at most 200 records are read; entries of the wrong shape, with a date that is
  not `YYYY-MM-DD`, or with an empty or over-long pattern are skipped;
- `titlePattern` is normalised again locally;
- the remote `score` is ignored and recomputed from the counts;
- the merge keeps the earlier `firstSeen`, the later `lastSeen`, the larger
  counts, and `confirmedByUser` if **either** side has it (a confirmation made on
  any device sticks);
- counts are clamped to 100,000;
- a failed, non-2xx or malformed response changes nothing and resolves to `0`.

## `DELETE /api/immovable-patterns`

Client: `deleteImmovabilityDataFromBackend(backendUrl?, authToken?)`, which
resolves to `true` only if the backend answered `2xx`. It is **not** behind
`syncConsent`, so withdrawing consent never blocks deletion, and it leaves local
records untouched.

Because title patterns leave the device, a backend that stores them must let the
person erase them. `DELETE /api/immovable-patterns` removes every stored record
for the authenticated person and returns `204`. It should be idempotent.

Rules a backend should follow:

- Withdrawing consent (`setConfig({ syncConsent: false })`) stops new uploads
  immediately but does **not** delete anything already stored, so the host should
  offer deletion next to the consent switch and call this endpoint.
- Deletion removes the data from backups on a documented schedule.
- `/api/normalize` should store nothing, so there is nothing to delete there.

## Identity and limits

The engine sends no user id. A backend must derive the person from the bearer
token, and must **refuse requests that carry none** (`401`): mapping them to a
shared anonymous identity would let strangers read each other's patterns. Suggested limits, not enforced by the client: at most 1,000 titles per
`/api/normalize` request and 1,000 sightings per `/api/immovable-patterns`
request; reject larger bodies with `413`.

### What the reference backend also does

Not required of other backends, but worth copying:

- `GET` answers `{ "records": [...] }`; it repeats the array as `patterns` for older app builds.
- Sightings are validated before use: `today` must be a real date within two days
  of the server's date, patterns are re-normalised and limited to 200 characters,
  counts are clamped, and a bad entry is skipped without discarding the rest of the request.
- The score is always computed by the server from the counts.
- Records expire one year after the last write.
