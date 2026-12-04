---
id: "1ab11a1c-6dda-49b2-90aa-55d5d8e6517c"
type: "change"
title: "0.2.28: An app shipped as one HTML file can keep its page in the fragment, be read-only, and leave the compiler and the AI out; plus security and reliability fixes."
slug: "release-0-2-28"
intent: "What 0.2.28 shipped, recorded after the release from its entry in apps/site/releases.json. The work was tracked on Graview HQ as feature:f-ai-conversation-shared-with-editors-is-members-only, feature:f-embed-hash-routing, feature:f-embed-read-only-mount, feature:f-embed-smaller-offline-entry: #794, #795, #796, #797; batch #798."
acceptanceCriteria:
  - "**Security and reliability fixes**: an AI conversation shared with the app's editors is read by the app's members who hold an editor role and by whoever asked it, never by a person on a link who is not a member."
  - "**Hash routing**: `routing: \"hash\"` stands the app against the window like address routing, with the page in the fragment, so a one-file page or a `file:` page keeps its place through Back, Forward and reload."
  - "**A read-only mount**: `readOnly: true` draws no act, add form or edit field and says nothing in their place; worker views are told the viewer may take no act, and the store refuses every one."
  - "**A smaller offline embed**: `@graview/embed/offline` mounts a compiled app with no model and, built as one file, carries no compiler, checker, AI desk, seat, inline AI or agent tools: 2.25 MB minified against 3.6 MB before React."
  - "**Steadier checks**: the roadmap's phone interactive bound is set from 36 runs on GitHub's runner, and a guest test waits for what it checks."
shippedIn: "0.2.28"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.2.28"
---
