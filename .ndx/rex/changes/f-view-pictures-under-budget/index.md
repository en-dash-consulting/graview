---
id: "07cf5240-dba7-4293-bb16-167651364434"
type: "change"
title: "A view's pictures say when they pass the budget, load as they are needed, and the limit is written down"
slug: "f-view-pictures-under-budget"
intent: "From HQ feature:f-view-pictures-under-budget (request:picture-budget-per-view, Nick, 2026-12-05): a view handed many photos dropped some past the 12,000,000-byte per-view pictures budget (@graview/guest, host/pictures.ts) with only a render notice, and nothing an agent reads flagged it. Say it as one finding the describer and the audit return, naming the pictures left out; load a view's pictures lazily so the budget counts what is drawn; state the limit in the graview-view-drawing skill. Cloud's half (sized copies on upload) is a separate Cloud feature."
acceptanceCriteria:
  - "A headless run of a view handed more pictures than its budget says one problem at pictures with code pictures-over-budget, key pictures-over-budget:<view>, and pictures naming each one left out by record, field, name and bytes (unit test, 96 portraits against 12,000,000 bytes)"
  - "The run's audit carries the same finding as audit.pictures, and no accessibility rule is added for it (unit test)"
  - "On the page each picture past the budget is said with the code pictures-over-budget, pinned in VIEW_PROBLEM_CODES and documented in the guest README (unit test)"
  - "graview-view-drawing states the limit: 12,000,000 bytes, per view and per draw, what counts, and how to stay under it (width, thumb, kinds, records, most), with the numbers of its worked example held by a test"
  - "Lazy pictures (a view's pictures fetched as they come into sight, the budget counting what is drawn) has a design, written below; built in a change of its own"
priority: "medium"
tags:
  - "guest"
  - "core"
  - "skills"
  - "hq:feature:f-view-pictures-under-budget"
source: "Graview HQ feature:f-view-pictures-under-budget"
---

## Built here

- `standInPictures` (guest `host/pictures.ts`) returns `past` `{ budget,
  asked, handed, left[] }`, each `left` a `PictureLeftOut` `{ record, label?,
  field, name, bytes }`, and `besides`, what was left out for any other
  reason. `picturesOverBudget` (`host/pictures-over-budget.ts`, a module of
  its own so no page carries its words, since a page fetches `pictures.ts`
  whole as a chunk) makes it the finding `PicturesOverBudget` `{ code, view,
  budget, asked, handed, left[], says }`.
- `runWorkerViewHeadless` says the budget's pictures as one
  `DescribedProblem` `{ at: "pictures", code: "pictures-over-budget", key:
  "pictures-over-budget:<view name>", says, pictures }` in place of a sentence
  a picture, and hands the finding to `auditView` (`AuditViewOptions.pictures`
  → `ViewAudit.pictures`).
- `DescribedProblem.pictures` (core `document/described.ts`) is new and
  optional; `DescribedPictureLeft` is exported from `@graview/core/describe`.
- The page's per-picture notice past the budget is said with the new code
  `pictures-over-budget`.
- The skill: a bullet in `graview-view-drawing` (it was 3 characters under its
  cap; the code sample moved into `examples/pictures-budget.md`, which carries
  the reckoning and a worked table).

## Design for lazy pictures (not built here)

**What is wrong today.** `createGuestPictures.hand()` reckons every chosen
picture against the budget the moment the view is handed its records, and
fetches each that fits, whether or not the view draws it or a person ever
scrolls to it. The budget is therefore a cap on what a view *might* show.

**Where it can be lazy.** Only a worker view (`as: "blob"`): its drawing is
the host's own DOM (`createOpenDrawing` → `open-render.ts`), so the host
sees each `<img>` it draws and where it is. A frame (`as: "data"`) draws at
another origin and can only ask; it keeps today's eager hand, and its finding
stays exact.

**The shape.**

1. *A token, handed at once.* In lazy mode `hand()` reckons nothing up front.
   Each chosen picture that passes the fetch cap and `most` is handed a stable
   `src` token (`blob:<page origin>/graview-picture-<n>`-shaped, never
   loadable, never the host's path) plus its shape (`width`, `aspect`,
   `focus`), so a view lays its grid out before any byte arrives.
2. *Seen by the renderer.* `open-render`'s `setAttribute` gains a hook for an
   image attribute the host handed (`onPicture(element, token)`), called with
   the element; the judge draws a blank stand-in (`PICTURE_STAND_IN`) for a
   token not yet fetched, sized by the view's own CSS.
3. *Fetched as it comes into sight.* The view host observes those elements
   with one `IntersectionObserver` (root: the page's scroller, a margin of
   about one screen) and asks `pictures.want(token)` as each nears sight. A
   page with no observer wants each as drawn.
4. *The budget counts what is in sight.* Each wanted picture is reckoned as
   today (record bytes at `width` × DPR, `thumb` beside) in the order wanted;
   past the budget it waits. A picture that leaves sight by more than the
   margin is let go (its address revoked, its bytes off the count) and is
   wanted again on return, so a roster of any length is held to what one
   screen draws. A single screen over the budget still leaves pictures out,
   which is the finding.
5. *Back to the view.* A fetched picture swaps its stand-in on the element
   the host owns, with no push and no redraw; `left` reaches the view by a
   push, as now. `drawn()` resolves a token or the address it became.
6. *Drawn means first sight.* `data-worker-view-drawn` waits only for the
   pictures wanted in the first screen, so harnesses and `onDrawn` still mean
   "what a person sees is there".
7. *Headless parity.* A headless run has no scroll; it reckons the pictures
   the view drew in the first screen's worth of its tree (by order, at its
   width), so `pictures-over-budget` fires when one screen is over, not when
   the list is long. The finding's shape does not change.
8. *Proof.* A harness opens a roster of 96 large portraits, reads that only
   the first screen's were fetched, scrolls, and reads the next screen's
   arrive with no `pictures-over-budget` said; the same roster with a single
   screen over the budget says it.

**Why its own change.** It touches the renderer, the view host's drawn mark,
the headless reckoning and the guest's sandbox contract (a `src` that is a
token until it is drawn), and needs a browser harness for scrolling; each is
a reviewable change, and the finding built here is what it reports through.
