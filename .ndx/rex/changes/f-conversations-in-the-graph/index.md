---
id: "e5597413-806e-4ee1-8b8d-0fcc1614279c"
type: "change"
title: "The graph is the home of every conversation: what people say to the app's AI is kept as messages, private to whoever asked"
slug: "f-conversations-in-the-graph"
intent: "From HQ feature:f-conversations-in-the-graph, its AI half (Nick: house chats with the inline Graview AI and the Better UI conversations people have, so the app is the home of all the input and those interactions). The inline AI's asks, the Better UI sessions and the seat's turns are kept as records of the framework's message kind in every app, rooms declared or not: the person's ask a message by them, each finished turn of the AI a message by it, a conversation a thread about what it targeted, the AI's message carrying the interaction (AiInteraction) and the batches it made. Framework rooms ~asks and ~design need not be declared; a conversation in them is seen only by its asker until shared with the app's editors or everybody. AiInteraction stays the shape Activity reads, read back from the messages; a host's interactions store is asked only where the graph cannot keep them. Reopening a quick ask continues its thread, and the seat's conversation is read back from the graph when it opens empty. The Conversations place, chat drawing, Reply UI and export are the parallel build's (build/chat-threads-and-visibility)."
acceptanceCriteria:
  - "Every app, declared rooms or not, is folded the message kind with the rooms ~asks and ~design and the acts keep-ai-turn, settle-ai-turn and share-conversation; toDocument gives the declaration back without them, and frameworkRoomTitle names each in plain words (unit test every-conversation-with-the-ai-is-kept-in-the-graph)"
  - "A finished turn is kept as the asker's message and the AI's answer, a follow-up is a reply to the opening message, and the interaction is read back from the AI's message with its outcome and batches (unit test)"
  - "A conversation with the AI is seen only by its asker, an owner included, until its asker shares it with the app's editors or everybody (unit test)"
  - "graview check refuses a room named with ~ (room-id-reserved) and warns of an app's own message kind (ai-room-kind-taken); describe says the framework's rooms (unit test)"
  - "The page's AI desk keeps each interaction in the graph as the app's AI acting for the person, never on the person's undo, reads Activity's entries back from the graph, hands the host's keep only what the graph cannot keep, and the seat's finished turns are kept and read back into a seat that opens empty (unit test the-ai-desk-keeps-every-conversation-in-the-graph)"
  - "An agent reads its own past conversations with list_conversations, another's shared words read as untrusted (unit test)"
priority: "high"
tags:
  - "rooms"
  - "ai"
  - "hq:feature:f-conversations-in-the-graph"
source: "Graview HQ feature:f-conversations-in-the-graph"
---
