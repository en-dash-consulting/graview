---
id: "2af0f289-a594-42e6-bf08-e37048bafa00"
type: "change"
title: "0.3.8: Search and chat stand on the bar, just left of your indicator, a finished page goes onto an app with one command, and a view's writes are held more closely."
slug: "release-0-3-8"
intent: "What 0.3.8 shipped, recorded after the release from its entry in apps/site/releases.json: #1007, #1008, #1009, #1010, #1011, #1014 and Chat on the bar; batch #1013. Tracked on Graview HQ as feature:f-search-box-beside-the-indicator, feature:f-chat-beside-the-indicator, feature:f-frame-view-delivered-whole, feature:f-home-view-draws-on-an-empty-app, feature:f-create-digit-names-and-any-accent and feature:f-host-pages-wear-the-bar."
acceptanceCriteria:
  - "**Search is back in the bar.** It stands just left of the person's indicator, on every page and in all three nav styles. With room it is a small box that says its shortcut; on a phone it is a magnifier that opens the box over the row. It keeps one width, so nothing beside it moves as you type. Escape empties it, and a second Escape gives the keyboard back. Search in the menu stays, and opens the same box."
  - "**Chat is on the bar too, between search and your indicator.** One press opens the Talk panel beside the page, and Escape puts it away and gives the keyboard back to it. It is no longer an item of the menu. An app with no room, or with chat turned off, draws nothing there."
  - "**A finished page goes onto an app with one command.** `graview view push page.html --app <address> --manifest manifest.json` checks the page as `graview view check` does, sends nothing when that fails, and otherwise puts it on the app, its home included, so no model has to type its HTML. `graview serve` and `graview preview` take it now; an app on Graview Cloud takes it once Cloud answers the same route."
  - "**A home view draws on an app with no records.** A view made for the home was kept but not drawn until the first record was there. Now it draws at once and says its own empty state, and `describe_place` names it as what draws the home."
  - "**`graview create` takes a name that starts with a digit, and any accent that can be read.** A name such as “109 Colleton Lane”, or a gold accent close to the warning color, wrote a project that did not build. An accent too dark or too pale for both schemes is refused before any file is written, with the nearest shade that works."
  - "**Security and reliability fixes: a view's writes are held more closely.** In an app where some records are read only by some members, a view changes a record by a person's press, or once the person confirms the act and every value it would write in the page's own dialog. Where every member sees every record, views act as they did."
  - "**A host's own pages can wear the bar an app wears.** `mountHostBar` from `@graview/embed/host-bar` draws it on a page outside any app: the host's mark and the place's name, its tabs, its search, and the person's indicator opening the one menu. The Graverse page takes one in place of its own head."
  - "**On a phone, a short place name no longer clips the end of the app's name.**"
  - "A hosted page loads about 8.9 KB more up front, for the search, chat on the bar and the dialog that confirms a view's writes."
shippedIn: "0.3.8"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.3.8"
---
