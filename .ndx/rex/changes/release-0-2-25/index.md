---
id: "63b1f3ea-add9-4bea-9094-3d3037b207e4"
type: "change"
title: "0.2.25: A worker view too large to draw in full keeps the page and may draw 25,000 nodes, a request to the owners says where it stands, a person on a shared link is a visitor to Talk, and the universe's facts stop on time."
slug: "release-0-2-25"
intent: "What 0.2.25 shipped, recorded after the release from its entry in apps/site/releases.json. The work was tracked on Graview HQ as feature:f-worker-view-draws-25000-nodes, feature:f-universe-facts-bounded-and-slim, feature:f-talk-request-status-and-moderation, feature:f-talk-link-visitor-principal, feature:f-message-acts-judged-by-the-act, feature:f-discography-albums-dark-contrast: #778, #781, #782, #783, #784, #785; batch #786."
acceptanceCriteria:
  - "**Large worker views**: a worker view may draw 25,000 nodes at once, up from 5,000. One that draws more is no longer stopped: what fits stays drawn, the rest is left out, and a notice above it says the view is too large to show in full."
  - "**Requests that say where they stand**: the host marks a request to the owners open, planned or done, and Talk shows it to whoever asked and to the owners; the host can also hide a message in the owners' room from everyone."
  - "**Visitors on a link**: a host can say that a person signed in on a shared link is not a member, and Talk holds them to its visitor limits."
  - "**The universe's facts on time**: the facts describe_universe asks each app for stop within their budget inside a kind as well as between kinds, say what they left out, and come in a slim entry of their own."
  - "**Message acts judged by the act**: an app's own message kind's posts, edits and removals appear in Activity and are offered back, while talk in the framework's rooms keeps its treatment."
shippedIn: "0.2.25"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.2.25"
---
