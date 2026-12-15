---
name: factory-leases
description: Hold a lease before working on anything in this Software Factory app, so several workers (agents or people) never take the same feature, brief, request or phase — take, renew at each step, release when done.
---

# Leases: one worker per piece of work

This app has a `lease` kind: one record per resource, kept for good. A
resource is a record's id (`feature:<id>`, `brief:<id>`, `request:<id>`) or a
phase nobody may run twice at once (`phase:triage`, `phase:release`, a build
slot such as `slot:build-1`). Its lease is named after it, `lease:<resource>`
with `:` written `-` (`feature:f-export` → `lease:feature-f-export`); `add-lease` names it so.

The store applies acts one at a time, so `take-lease` is a compare-and-set:
it is refused while another worker's hold is live, and exactly one worker wins.

## Do this

1. **Pick a name for yourself** that no other worker uses (a session id, a
   machine and a number). Pass it as `by` on every lease act.
2. **Take.** `take-lease {by, until, why}` on the lease. `until` is a time in
   the future (check today's date first: an `until` in the past lapses the
   hold at once). If the resource has no lease yet, `add-lease {what:
   "<resource>"}` makes one, free, with the id named as above; then take it.
   Look for a lease by its resource before adding one; even if two are
   made, `take-lease` refuses while any lease for the same resource is
   live, so a resource is never held twice.
3. **Refused?** Somebody else holds it. Skip that work and take the next
   thing; never wait on a lease, and never break one that is live.
4. **Renew at every step boundary** (`renew-lease {by, until, doing}`),
   saying the step you are on. A hold that lapses mid-work lets another
   worker take the same thing, and the renew is the heartbeat: `heardAt`
   tells a watcher that you are still working. Pass `runsOn` and `doing` to
   `take-lease` too, so whoever watches knows where you run and what you do.
5. **Release** (`release-lease {by}`) the moment the work is done, so the next
   worker does not wait for the hold to lapse.

Owners and editors are trusted here: removing or archiving a lease, like
breaking any lock by hand, frees what it held. Never remove, archive or
merge a lease somebody holds; release your own, and let another's lapse.

## Check

- `graview check` passes after adding the add-on.
- Two workers taking one lease: the second is refused, and the lease says
  who holds it and until when. `graview apply --call take-lease --args '{...}' --preview`
  says which, and writes nothing.
- The leases list shows every resource, who held it last and until when; a
  lease whose `until` has passed is free.
