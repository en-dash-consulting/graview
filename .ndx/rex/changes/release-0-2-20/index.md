---
id: "309c0341-db2f-4f89-9cd7-385872ed7e87"
type: "change"
title: "0.2.20: A room now reads like a chat, a host can turn chat off for an app, and the local hub manages its apps from its own page and finds the Graview apps on your machine."
slug: "release-0-2-20"
intent: "What 0.2.20 shipped, recorded after the release from its entry in apps/site/releases.json. The work was tracked on Graview HQ as feature:f-room-page-looks-like-chat, feature:f-host-turns-chat-off, feature:f-hub-manages-its-apps: #746, #747, #748, #750, #752; batch #751."
acceptanceCriteria:
  - "**The room page looks like a chat.** A room fills the screen under the bar, newest message at the bottom and kept in sight, with \"1 new message\" for a reader who scrolled back. The composer sits on the bottom edge and grows with its text, and on a phone it stands above the keyboard. A run of messages from one person stands under one picture and name, and a day is said once where it changes. Reply, Edit, Remove and Copy text stay out of sight until a message is pointed at, reached by the keyboard, tapped or held. A mention of the reader stands out. A record's comments and the Conversations place take the same look."
  - "**A host can turn chat off.** `chat: false` where the store is opened (`openStore`, `openRemote`, `createStoreHandler`, `mount` and `<Embed>`) leaves the app with no act that posts a message, and its pages route and offer no room, thread or Conversations, no talk on the city and nothing on the bell. What was said stays in the graph. A host's own support chat is still offered. `chatOn`, `roomsOn` and `talkOn` say whether chat is on."
  - "**An app's own message kind no longer takes over the framework's kept conversations.** `graview check` and the studio, told what the app holds, say `ai-room-kind-taken` as an error."
  - "**The hub manages its apps.** At the end of the Graverse page, \"Apps on this machine\" lists each app and its checkouts: remove one, or make another checkout current. \"Add a folder\" says where a folder lands before anything is written."
  - "**The hub finds the Graview apps on your machine.** \"Find Graview apps on this machine\" and `graview hub scan` walk the folders you name, read only small manifest files, never run an app's code, and list an app in several checkouts of one repository once. Each is added with one press, or with `--add`."
  - "**An app that declares no address is named by its project**, not by the folder its declaration sits in: `north-pole/src/domain` lands at `@<owner>/north-pole`, and a scan shows a registered checkout at the address the hub keeps it under."
  - "**Security and reliability fixes.**"
shippedIn: "0.2.20"
source: "apps/site/releases.json"
tags:
  - "release"
  - "0.2.20"
---
