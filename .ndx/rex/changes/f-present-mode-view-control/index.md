---
id: "b2759ec2-5f53-4142-a7f5-9b3959f3efe8"
type: "change"
title: "Present mode: a view knows and sets its slide, the controls fade, the slide can scroll, and it can go full screen"
slug: "f-present-mode-view-control"
intent: "From HQ feature:f-present-mode-view-control (Nick, presenting a client deck): a present view starts at a chosen slide and jumps while presenting; it is told whether it is presented and which slide shows; the previous / next / Leave control fades until the mouse is near and still shows on keyboard focus and touch; a tall slide scrolls in the deck; real full screen by a button and F, not while typing, Escape as people expect, no button where the browser has none; the authoring skill says what a present view looks like after Leave. Worker and frame views alike. The deck's state is one DeckLink (state and go) so f-present-lead-and-follow can drive it from outside."
acceptanceCriteria:
  - "Every push to a view that presents on its place carries props.deck (presenting, slide, slides), pushed again as it moves; graview.present(n) and guest.present(n) open the deck on that slide, go there while open, or leave with false (unit tests)"
  - "A frame's deck steps to a slide by its place, and F pressed in a frame asks the host for full screen only while its deck is open and not typed in a field (unit tests)"
  - "The control fades until the mouse is near and shows on keyboard focus and on a touch; a tall slide scrolls in the deck, not the page (verify-present claims)"
  - "Full screen goes on and off by its button and F, Escape leaves full screen before the deck, Leave leaves both, F typed in a field is a letter, and no button is offered where the browser has no full screen (unit tests and verify-present claim)"
  - "A harness opens a deck from a thumbnail on the right slide and the view hears each slide change, for a worker view and a frame view (verify-present claims)"
  - "The graview-view-links skill says what a present view looks like after Leave, with an example that runs as written"
priority: "medium"
tags:
  - "guest"
  - "skills"
  - "hq:feature:f-present-mode-view-control"
source: "Graview HQ feature:f-present-mode-view-control"
---
