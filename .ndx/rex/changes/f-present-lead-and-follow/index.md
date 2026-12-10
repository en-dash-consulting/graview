---
id: "8b79fe6d-8491-4637-81ee-94fbd8b196b9"
type: "change"
title: "Present together: one person leads a deck, others follow its slide and build step live, the lead is handed over, and a presenter view in a second window stays in step"
slug: "f-present-lead-and-follow"
intent: "From HQ feature:f-present-lead-and-follow (Nick, after trying to build a client pitch as a view and giving up). Someone presenting can take the lead; others Follow and stay on the lead's slide and build step, live, and can stop following and come back. Anyone with edit access can take over the lead. A presenter view for a second window shows speaker notes, the next slide, a shared timer and pace against planned minutes. Built on feature:f-present-mode-view-control's DeckLink (PR #868)."
acceptanceCriteria:
  - "Where somebody stands in a deck rides their presence (Presence.deck), never the op log; the latest to take the lead leads (deckLead), and the same on every page (unit test)"
  - "A host keeps a client's deck only as one (deckOf), its claim to lead only from a seat with edit access (mayLeadDeck), and says a slide named for a record a seat may not see by no name (presenceSeenBy) (unit tests, over a socket too)"
  - "Two people present the same deck: the follower's slide and build step move with the lead's arrow keys (verify-present-together aFollowerStaysOnTheLeadsSlideAndBuildStep)"
  - "A follower whose role hides a slide holds where it is, is told so, and is never shown that slide (aFollowerWhoseRoleHidesASlideHoldsAndIsNeverShownIt)"
  - "A follower who steps stops following, and Follow brings them back to the lead's slide (aFollowerStopsFollowingAndComesBack)"
  - "Another editor takes the lead over, the old lead and the followers follow them, and a viewer is offered no lead (theLeadIsHandedOverToAnotherEditor)"
  - "A presenter view in a second window shows the notes, the next slide, a timer and the pace, and stays in step both ways (aPresenterViewInASecondWindowStaysInStep)"
  - "The graview-view-links skill names an example of a talk presented together (examples/a-talk.js)"
priority: "medium"
tags:
  - "guest"
  - "react"
  - "ship"
  - "core"
  - "skills"
  - "hq:feature:f-present-lead-and-follow"
source: "Graview HQ feature:f-present-lead-and-follow"
---

## What was decided

- **Where the lead stands lives in presence, not the graph.** `Presence`
  gains `deck: { view, slide, build, key?, leads?, moved?, started? }`. It
  moves with every key press and is never kept: no act, no undo, no line in
  history. The lead is whoever's `deck.leads` is latest for that view
  (`deckLead`), so taking it over needs nobody's leave and every page names
  the same lead from the same words. The lead is a tab, not a person.
- **Handing over is taking over.** Anybody with edit access (the store takes
  changes and the seat may take at least one act, `mayLeadDeck`) may press
  Take the lead; there is no separate "hand to" step. The one it was taken
  from follows the new lead, and followers follow whoever leads, not a person.
  Stop leading leaves the deck with no lead, and its followers stop following.
  "Edit access" is any one act the seat may take. A claim to lead is the
  page's clock, taken a millisecond after the lead it takes over where that
  clock is behind; a host drops one dated more than 30 s ahead of its own.
- **Following is chosen.** A deck where somebody leads says so and offers
  Follow. A follower's own step (a key, a button, a thumbnail) stops
  following, as leaving the deck does; Follow again jumps to the lead's slide.
- **Slides are found by name where roles differ.** A view names a slide with
  `data-slide="name"`; a follower's deck goes to its own slide of the lead's
  name, so differing counts do not matter. A follower whose deck has no
  slide of that name holds where it is and reads "Following Ada, on a slide
  not shown to you". Only where the lead stands is ever sent, never what a
  slide shows: each deck is drawn from what its own seat may see. A served
  store says a slide named for a record the seat may not see as `key: ""`,
  so its id does not reach that seat either. A view names a slide by a
  record's id exactly or by fixed words, never by a record's own words. A
  deck that names no slides is followed by slide number.
- **A view names its build steps, notes and planned minutes in markup.**
  `data-build` marks a build step (unseen, its room kept, until stepped to;
  going back shows the slide before whole), `data-notes` the speaker notes
  (never drawn in the view, though in every viewer's page), `data-minutes`
  a slide's planned minutes.
- **The presenter view is the same place in a second window,** opened from
  the deck's Presenter view button under a window name that names the deck
  and a pair. The pair speak over the browser's own `BroadcastChannel`, so a
  host carries nothing for it: the opener tells it where it stands, and a key
  pressed in it steps the opener's deck (and so the followers, where the
  opener leads). It shows the slide, the next slide drawn small and inert,
  the notes, a timer and the pace. The timer is shared: the lead's start
  time rides its presence, and every presenter view shows the lead's; the
  lead may restart it. The presenter view keeps a tab session of its own,
  so it is never its opener's figure, and says where its opener stands
  without its claim to lead.
- **Frame views** follow and lead by slide number; build steps, notes and the
  presenter view are for script views, whose slides the host can read.
- **What a host carries between people** (Graview Cloud's half): the
  presence word's `deck` field, as it carries `caret`. On every word a
  client says, run `deckOf(said, mayLeadDeck(store, seat), now)` (the served
  store's `presenceFrom` takes `mayLead` as its fifth argument), and pass
  `deck` through `presenceSeenBy`/`whoFor`, which blank a slide name that is
  a record the reader may not see. A change to `deck` is a change of
  presence and is told to the room at once (`samePresence` compares it).
  Nothing is stored.
