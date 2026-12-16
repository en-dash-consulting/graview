---
id: "206f51ae-809f-449d-b344-184ff1196b3d"
type: "change"
title: "0.3.0: One list of views, one menu, and a nav each app chooses."
slug: "release-0-3-0"
intent: "What 0.3.0 shipped, recorded after the release from its entry in apps/site/releases.json. The work was tracked on Graview HQ as feature:f-format-2-views-items, feature:f-one-menu-top-right, feature:f-nav-styles-declared, feature:f-graview-migrate, feature:f-mention-any-marked-kind-and-act-as, feature:f-person-tends-their-agents-threads, feature:f-room-reads-follow-other-pages, feature:f-graverse-page-hosted-options, feature:f-universe-host-per-writer-links, feature:f-far-act-made-once-everywhere, feature:f-graverse-plans-safe-on-hosts: #930, #931, #939, #950, #952, #953, #954, #955, #956, #957, #958, #959, #960; batch #961."
acceptanceCriteria:
  - "**One list of views (format 2)**: a kind's lists and the lenses are one ordered list, `views.items`; an app written in format 1 still opens and is upgraded as it is read, keeping every titled place and its address, and `graview migrate` rewrites a project's own declaration."
  - "**One menu at the top right**: the app menu and the person's menu are one, search first, then This app, This workspace and Global; Display holds the scheme, and Edit this app opens the declaration on the one face."
  - "**An app says how its nav is drawn**: a full bar, a pill or a side nav, and what it leaves out, checked by `graview check`; on a phone every bar is the pill."
  - "**Chat names more than people**: a mention can name any kind marked mentionable, an agent can act as a persona, and a person can resolve, archive and remove the threads their own agent posted."
  - "**What you have read follows you**: a room read on one page or device shows read on the others already open."
  - "**The Graverse page fits a hosted account**: its local parts can be left out, and it takes a host's folders, words and controls."
  - "**Every demo app draws the one face**, and the desk mounts each one's."
  - "An app its host has not moved to format 2 is built from the app its server compiled, without the compiler."
  - "Security and reliability fixes."
shippedIn: "0.3.0"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.3.0"
---
