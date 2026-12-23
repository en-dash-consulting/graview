---
id: "ee310b84-8bda-495d-ab6c-0cc2e5d612aa"
type: "change"
title: "Four harness waits hold on a loaded runner"
slug: "f-three-more-harness-waits"
intent: "Four harness claims failed on loaded CI runners across unrelated branches, reading before the page had finished: guest's globe frame in WebKit (its drawn mark and its still), quiet's skill row in Firefox on a cold first load, the menu opened from the mark, pressed a second time while a slow first press was still opening it, and rooms pressing a message menu's rows before the menu had the keyboard, so Enter replied instead of copying. Each waits, bounded, for what it reads, and a wait that runs out is named as such."
acceptanceCriteria:
  - "guest waits, bounded, for the globe frame's data-guest-view-drawn and its still to load, and a drawn mark that never comes fails a claim of its own"
  - "quiet's skill row and the Skills and levels screen wait, bounded, for a skill card's Lv badge before measuring"
  - "Opening the one menu from the mark never presses it again once the mark says it is opening"
  - "rooms waits, bounded, for the keyboard in a message's menu, presses Enter only on Copy text, and waits for the keyboard back on its \"⋯\""
  - "Each claim still fails when the thing it guards is broken"
priority: "medium"
tags:
  - "graview"
  - "harness"
source: "Nightly runs 51212281973, 51214249617 and 51274651846; verify runs 51207269892 and 51251548294"
---
