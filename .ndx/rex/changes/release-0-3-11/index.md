---
id: "f4d08312-ea70-4490-a336-b43cf6f02263"
type: "change"
title: "0.3.11: A public app can be found by search engines and AI assistants, and a large app's pages can open before every long text has arrived."
slug: "release-0-3-11"
intent: "What 0.3.11 shipped, recorded after the release from its entry in apps/site/releases.json: #1026, #1027 and #1028; batch #1029. Tracked on Graview HQ as feature:f-app-found-by-search-and-ai, feature:f-view-writes-follow-ups and part of feature:f-page-keeps-its-copy."
acceptanceCriteria:
  - "**A public app is found by search engines and AI assistants**: each page says what it is, a sitemap and robots rules list only what a signed-out visitor may open, and llms.txt lists the app's public places."
  - "**Each public page reads as plain HTML or as Markdown**, and nothing a visitor may not see, or an edit not yet published, is in any of it."
  - "**One key, `findable`, says how**, and `findable: false` turns it off."
  - "**Long text arrives after the first draw**, where a host turns it on: a page opens on the first words of each long text and fetches the rest once it has drawn."
  - "**Nothing acts on the first words as if they were the whole text**: an edit, a rule, a search or an export waits for the rest."
  - "**Security and reliability fixes** for custom pages."
shippedIn: "0.3.11"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.3.11"
---
