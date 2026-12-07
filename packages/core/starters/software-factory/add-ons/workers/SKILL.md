---
name: factory-leases
description: Hold a lease before working on anything in this Software Factory app, so several workers (agents or people) never take the same feature, brief, request or phase — take, renew at each step, release when done.
---

# Leases: one worker per piece of work

This app has a `lease` kind: one record per resource, kept for good. A
resource is a record's id (`feature:<id>`, `brief:<id>`, `request:<id>`) or a
phase nobody may run twice at once (`phase:triage`, `phase:release`, a build
slot such as `slot:build-1`). Name the lease record after it: `lease:<resource>`
with `:` written `-` (`feature:f-export` → `lease:feature-f-export`).

The store applies acts one at a time, so `take-lease` is a compare-and-set:
it is refused while another worker's hold is live, and exactly one worker wins.

## Do this

1. **Pick a name for yourself** that no other worker uses (a session id, a
   machine and a number). Pass it as `by` on every lease act.
2. **Take.** `take-lease {by, until, why}` on the lease. `until` is a time in
   the future (check today's date first: an `until` in the past lapses the
   hold at once). If the lease does not exist yet, `add-lease {resource,
   expiresAt: "1970-01-01T00:00:00Z"}` with id `lease:<resource>`, then take it.
3. **Refused?** Somebody else holds it. Skip that work and take the next
   thing; never wait on a lease, and never break one that is live.
4. **Renew at every step boundary** (`renew-lease {by, until}`). A hold that
   lapses mid-work lets another worker take the same thing.
5. **Release** (`release-lease {by}`) the moment the work is done, so the next
   worker does not wait for the hold to lapse.

## Check

- `graview check` passes after adding the add-on.
- Two workers taking one lease: the second is refused with the holder's name
  and until when. `graview apply --call take-lease --args '{...}' --preview`
  says which, and writes nothing.
- The leases list shows every resource, who held it last and until when; a
  lease whose `until` has passed is free.
