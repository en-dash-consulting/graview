---
name: graview-chat
description: Let the people in a Graview app talk to each other inside it — a room for the whole app, a thread on each record of a kind, replies, mentions that tell the person named, unread counts on the bell, and the conversations kept with the app's AI — declared as rooms and checked by graview check, then opened as two people; and let a host offer “Chat with …” its own staff, take visitors' requests, or turn chat off.
---

# Let people talk inside the app

People who share an app talk about it somewhere else — a group chat, an
email thread — and lose the record they were talking about. A **room**
puts that talk in the app: declared once, beside `kinds`, so the checker
reads it, every face draws it, and what is said is a record the app's
sight, roles, history and undo already hold.

```jsonc
"rooms": {
  "household": { "title": "Household" },                       // one room for the whole app
  "task-talk": { "title": "Comments", "about": "task",          // a thread on each task
                 "moderate": ["keeper"] },
  "keepers":   { "title": "Keepers", "read": ["keeper"] }        // only some roles read it
}
```

The same shape in `defineApp({ rooms })`. A room's address word is
lowercase and hyphenated; `title` is what people see. `read`, `post` and
`moderate` name roles: unsaid, whoever may see the app (or the record, for
a thread) reads it, whoever reads it posts, and only each message's author
removes it. `mentions: false` reads `@Name` as plain words. Every key is in
`@graview/core/dist/document.schema.json` under `rooms`.

To a declaration already there, `editDocument` adds, changes and removes a
room by its address word: `{ "op": "add-room", "room": "household",
"title": "Household" }`, `set-room` with only the parts to change (`null`
takes one away; what was said in it is kept) and `remove-room`, which takes
what was said with it, so its preview is breaking. A room is the owner's to
change.

## What you get without writing it

- **The `message` kind and three acts**, folded in by `defineApp` and a
  compiled document: `post-message`, `edit-message` (its author's) and
  `remove-message` (its author's, or anybody's for a `moderate` role).
  They are ordinary acts: an agent's seat has them as tools and posts as
  itself, and undo takes a message back. Do not declare a `message` kind or
  acts of those names yourself.
- **Sight.** A room that `read`s only some roles is kept from everybody
  else — the room, its messages and their history. A thread follows its
  record: a seat that may not see a task sees none of what was said about
  it. Hand a page `store.seenBy(principal)` and it is already so.
- **The face.** Each app-wide room is a page at `/~rooms/<word>` ("Talk
  in …" in the one menu); a record with a thread shows it under its page, in the
  page's column, whoever designed the page. A log a screen reader hears
  grow, a composer ("Message Household", "Write a comment…") — Enter
  sends, Shift+Enter is a new line — and Edit and Remove on what is yours.
- **Replies.** Reply on any message answers it (`replyTo`); replies fold
  under it as "3 replies", one level deep — a reply to a reply goes under
  the same first message. What is new is counted by thread too
  (`unreadFor(...).byThread`), and the bell still counts all of it. An
  agent's seat replies with `post-message` and `replyTo`.
- **Conversations.** "Conversations" in the one menu
  (`/~conversations`) lists every room and record thread the reader may
  see, newest first, what is new marked (`conversationsOf`). A record
  something is said about has a count on its building at Nearby and on the
  Map that opens its thread (`talkAbout`).
- **Talk, beside every face.** Chat on the bar, between the search and the
  person's indicator, opens one panel docked beside the Page, Nearby or the Map (a sheet on a phone): every
  conversation the reader may see, narrowed to theirs, the AI's, people's
  or requests, and to the record they are on. Its one composer sends
  where the person put it (the conversation's way, else the way they last
  sent by, else the first they may use) and only offers a guess in one
  line, a tap away; a conversation chosen lights the records it touched on the
  Map, and a record's page lists the threads elsewhere that named it.
- **Mentions and unread.** `@Nora` tells Nora through the subscriptions'
  hook (`onSubscriptionMatch`, `when.on: "mentioned"`), where a host sends
  an email or a push. What a person has not read is counted on the bell
  ("2 new in Household"; "Sam mentioned you" needs them), from a read-up-to
  marker kept like any per-viewer value (`viewerState`, view
  `graview:rooms`).
- **An `@` always answers.** Typing `@`, or the @ button in the composer,
  lists who can be named, people and agents apart. An app with no people
  kind offers the members its host names (`examples/host-talk.md`); with
  nobody to name it says so, and tells an owner how to add somebody. A
  name whose mention tells nobody says that beside it.
- **More than people.** `@` offers the people, an agent's personas
  (`personaKind()`: a name, an `owner`, `rules`) and any kind marked
  `mentionable: true` (it needs a label; the owner's edit `set-mentionable` switches
  it), grouped and badged. `{ "op": "add-persona-kind" }` declares the persona kind
  as `personaKind()` does, and a people kind with it where there is none. A persona
  reaches whoever holds it (`graview:act-as`, one holder, it expires),
  else its owner; another record the people linked to it (a role, its
  holders). Say otherwise with `registerMentionResolver` from
  `@graview/core/rooms`. An agent's post says "Desk, for Nick"; that
  person may resolve, archive (`graview:archive-thread`) and remove it,
  never edit it.
- **Kept out of** lists, counts, the Map's districts, the home, Activity
  and a static export; an export of the app's data carries them. For a
  template or a remix, pass the snapshot through `withoutTalk` from
  `@graview/core/rooms`.
- **Pictures, resolved threads:** `examples/`.

**What people say to the app's AI is kept the same way**, in every app,
declared rooms or not: a quick ask, the seat's turns and a "Better UI"
conversation are `message` records in the framework's own rooms, `~asks`
("Questions to the AI") and `~design` ("Design changes";
`frameworkRoomTitle` from `@graview/core/rooms`). The person's words are
theirs, the answer the AI's, a follow-up a reply to the first. Each is
seen only by whoever asked it — the app's owner included — until its
asker runs `share-conversation` (with the app's editors who are members, or everybody).
Do not name a room of your own with `~` (`room-id-reserved`).

The worked example is `apps/todo/src/domain/app.ts` (a room and a thread
on each task); `apps/gauntlet/src/domain/app.ts` has one only some roles
read and a thread on a kind a visitor cannot see.

## What a host decides

Talk a host turns on for an app that declares no room, requests and
reports to the owners, a link's visitors, "Chat with …" its own staff and
turning chat off are the host's, not the declaration's:
`examples/host-talk.md`.
A room people who open the app's link may read says so in its
composer ("People who open this app's link can read this, with your
name."), Talk's composer too: hand the page `linkSeat`, the seat or
seats they are served as (signed out, and signed in on the link), or
`null` where only members come in. Unsaid, it assumes the link's people
read, and says it wherever a room's readers would let them in.

## Then find out whether it worked

```sh
npx graview check            # room-* findings, each with its fix
npx graview describe .       # "Where its people talk": each room, who reads and posts
```

`graview check` names a thread on a kind the app lacks
(`room-about-unknown`), a role the policy does not know
(`room-role-unknown`), two rooms of one title or a room titled as a place
(`room-title-taken`), a room with no title (`room-title-missing`), an
address word that is not one (`room-id`), a role that may post but not
read (`room-post-not-read`), and a `message` kind or a room act of your
own (`room-kind-taken`, `room-act-taken`). Each says the edit.

Then open it as two people. Two browsers on one served store
(`graview serve`, and the example's `server` parameter) each see the other's message
as it is said; sit down as a seat a room does not admit and it says "No
room here"; open the record page of a record that seat cannot see and
there is nothing to read. `pnpm verify rooms` in the framework does all of
it, at a desk, on a phone and from the keyboard.

## What the check cannot see

- **Whether people will use it.** A room nobody opens is noise on the bar;
  start with one, and threads where talk is already about a record.
- **Delivery.** A mention is a subscription match; whether it reaches a
  phone is the host's hook. A page alone tells only its own bell.
- **Moderation as policy.** `moderate` lets roles remove; deciding what
  should be removed is people's.
