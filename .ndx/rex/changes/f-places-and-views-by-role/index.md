---
id: "3064a67b-b6a5-4fe1-a0c9-7c7da057c319"
type: "change"
title: "An app says which places and views each role sees; a policy change says which views it breaks; a view can present full screen"
slug: "f-places-and-views-by-role"
intent: "From HQ feature:f-places-and-views-by-role (Cloud brief b-cloud-2026-12-05-visitor-confidence; Nick's request of 2026-12-02 for a client-facing, password-protected public app). (1) A view attached to a kind a seat can see is drawn for that seat, including views written for the internal team; asked: a declaration-level way to say which roles (and visitors) see a place and a view, honored on the page, the static renderer and the agent's describe_place, so an app need not blank a view from inside its own code. (2) Adding the first sight made views that call an act from code refuse, and the change's preview and get_problems said nothing until the view was re-saved; asked: a policy or sight change says which views (by name) lose an act or a read, and the problems report names a view whose calls the current policy refuses. (3) Present mode: a deck drawn as a view goes full screen without the bar and place chrome, arrow keys and Page Up/Down for next and previous, Escape out (leaving off the add form shipped in 0.2.29 as create: false). (4) Optional: the checker flags a summarizing figure that does not link to the records it counts."
acceptanceCriteria:
  - "A place and a view take a roles list (visitor included); a seat outside it is not drawn the place or view, not offered it in navigation, and is told nothing of it, on the pages face, the static renderer and describe_place (unit tests places-and-views-said-by-role, pages unit test a-seat-is-drawn-only-the-places-and-views-its-role-sees)"
  - "graview check refuses a roles list naming a role the app does not declare (unit test places-and-views-said-by-role)"
  - "A change to permissions or sight says, in its preview and its problems, each view by name that loses an act it calls or a kind it reads, and the app's problems name a view whose calls the current policy refuses (unit test a-policy-change-names-the-views-it-breaks)"
  - "A view declared present: true opens full screen with no bar or place chrome; ArrowRight, ArrowDown and PageDown go to the next slide, ArrowLeft, ArrowUp and PageUp to the previous, Escape leaves, and focus is never left on body (harness claim aViewPresentsFullScreenAndStepsWithTheKeys)"
priority: "high"
tags:
  - "pages"
  - "permissions"
  - "sight"
  - "views"
  - "cloud"
  - "hq:feature:f-places-and-views-by-role"
source: "Graview HQ feature:f-places-and-views-by-role"
---
