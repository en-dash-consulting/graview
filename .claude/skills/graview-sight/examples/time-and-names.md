# A sight until a time, named

A grant to open the hall is shown to staff until it runs out or somebody
revokes it. Said in a document:

```json
{
  "name": "live-grants",
  "description": "Staff see a grant until it runs out or is revoked.",
  "notes": "Ask the security lead before widening this.",
  "roles": ["staff"],
  "kinds": ["grant"],
  "where": [
    { "field": "revokedAt", "empty": true },
    { "field": "expiresAt", "after": "now", "ifEmpty": true }
  ]
}
```

- **A list.** `where` shows a record that meets EVERY test; `unless` keeps
  back one that meets ANY. One test alone is a list of one.
- **The tests.** `{ field, is: [values] }`; `{ field, empty: true | false }`
  (absent, null and "" are empty); `{ field, after | before: … }` with
  `"now"`, `"now+2h"`, `"now-30d"`, `"now+15m"` against a date and time
  field, or `"today"`, `"today+7d"` against a date (or the day a date and
  time falls on, in the app's zone). An empty time holds as `ifEmpty`
  says: false unless it says true.
- **Fail closed.** A test that cannot be judged — a time that is no time,
  an offset no sight reads, a store with no clock — shows nothing, in
  `where` and in `unless` alike. `graview check` refuses a time test of a
  field that holds no time (`sight-time-on-a-non-time-field`) and an
  offset it cannot read; it warns of `empty` on a required field.
- **The clock.** A store judges at its sight clock and moves it before it
  answers once `store.nextSightFlip()` has passed, so a read never serves
  a grant that ran out. `openStore`, the served handler and `openRemote`
  set a timer to the next flip; a host that sleeps through timers sets its
  alarm to `nextSightFlip()` and calls `store.tickSight()`, then publishes
  to its sockets as after a commit. The check's `sights-read-the-clock`
  note says so.
- **Names.** `name` is the sight's handle (`remove-sight` takes it alone,
  `set-notes` takes `sight: <name>`); `description` is said with the sight
  wherever it is said in words. `notes` — on a sight, a kind, a field, a
  relation or a rule — are for the people who keep the app: kept in the
  declaration, never in what a running app holds, told or draws.

Prove it: open a store with `sightClock: () => wall`, read the grant as
staff, move `wall` past `expiresAt`, and read again — the seat's graph, its
log (`logSeenBy`) and `store.sees` say it is gone, with nothing written
(`packages/core/tests/unit/a-sight-shows-a-grant-only-until-it-ends.test.ts`).
