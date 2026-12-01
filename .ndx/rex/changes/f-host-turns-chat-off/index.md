---
id: "9d2ac443-8235-4d99-953a-61f7eeb83806"
type: "change"
title: "A host can turn chat off for an app: rooms, Conversations and talk badges not drawn or routed"
slug: "f-host-turns-chat-off"
intent: "From HQ feature:f-host-turns-chat-off (Cloud took 0.2.18 with chat behind a flag, off by default). The rooms module ROOMS_MODULE named was never registered, so enabledModules did nothing. Decided: chat is a store option, chat: false (StoreOptions, openStore/openRemote storeOptions, createStoreHandler, mount/Embed), not a module — a module would have turned chat off for every host already passing enabledModules, and for every log that recorded a module set before it existed. With chat off the face routes and offers no room, thread, Conversations, talk badge or bell notice (chatOn, roomsOn, talkOn). The conversations kept with the AI follow the AI, not chat: they are the AI's record of what it was asked and did, kept whenever the host lends a model, and not offered as chat while chat is off. Support chat is the host's own, offered while given. Also: seats share one state again where nobody has talked (the framework's sights keep nothing until there is talk), a previewAll told to a seat names problems of a record it would make, and an app's own message kind no longer takes over the framework's kept conversations (store refuses to open, ai-room-kind-taken an error given held)."
acceptanceCriteria:
  - "A store opened with chat: false has no post-, edit- or remove-message act and chatOn false, leaves the host's enabled modules as they were, still keeps a conversation with the AI, and its past is chat-off too (unit test a-host-turns-chat-off-where-it-opens-the-store)"
  - "With chat off, PagesApp routes no room and no Conversations and draws no thread under a record (unit test with-chat-off-nothing-of-chat-is-drawn-or-routed)"
  - "mount, Embed and the pages mount make their store with chat off when passed chat: false (unit test a-host-passes-chat-off-and-the-store-has-no-chat)"
  - "With chat off in a browser, nothing of chat is drawn or routed: no thread, no Conversations or room in the person's menu, nothing on the bell, no talk badge, /~conversations and /~rooms not routed, no message act, what was said kept, support still offered (harness rooms, claim withChatOffNothingOfChatIsDrawnOrRouted)"
  - "A preview, single or of several calls, told to a seat names the problems of a record it would make (unit test a-preview-names-the-records-it-would-make)"
  - "A seat is not a sighted one in an app nobody has talked in, and seats read one state; it is one once a message is said, taken back or not (unit test seats-share-one-state-while-nothing-is-kept)"
  - "An app's own message kind does not open over the framework's kept conversations, and graview check given held says ai-room-kind-taken as an error (unit test an-apps-own-message-kind-does-not-take-over-the-frameworks-kept-conversations; the studio given held, the-studio-judges-a-change-with-what-the-app-holds)"
priority: "high"
tags:
  - "rooms"
  - "embed"
  - "hq:feature:f-host-turns-chat-off"
source: "Graview HQ feature:f-host-turns-chat-off"
---
