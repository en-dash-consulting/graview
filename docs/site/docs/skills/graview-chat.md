# graview-chat

`graview-chat` is one of Graview's 34 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Let the people in a Graview app talk to each other inside it — a room for the whole app, a thread on each record of a kind, replies, mentions that tell the person named, unread counts on the bell, and the conversations kept with the app's AI — declared as rooms and checked by graview check, then opened as two people; and let a host offer “Chat with …” its own staff, take visitors' requests, or turn chat off.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Let people talk inside the app

People who share an app talk about it somewhere else — a group chat, an email thread — and lose the record they were talking about. A **room** puts that talk in the app: declared once, beside `kinds`, so the checker reads it, every face draws it, and what is said is a record the app's sight, roles, history and undo already hold.

```jsonc
"rooms": {
  "household": { "title": "Household" },                       // one room for the whole app
  "task-talk": { "title": "Comments", "about": "task",          // a thread on each task
                 "moderate": ["keeper"] },
  "keepers":   { "title": "Keepers", "read": ["keeper"] }        // only some roles read it
}
```

The same shape in `defineApp({ rooms })`. A room's address word is lowercase and hyphenated; `title` is what people see. `read`, `post` and `moderate` name roles: unsaid, whoever may see the app (or the record, for a thread) reads it, whoever reads it posts, and only each message's author removes it. `mentions: false` reads `@Name` as plain words. Every key is in `@graview/core/dist/document.schema.json` under `rooms`.

To a declaration already there, `editDocument` adds, changes and removes a room by its address word: `{ "op": "add-room", "room": "household", "title": "Household" }`, `set-room` with only the parts to change (`null` takes one away; what was said in it is kept) and `remove-room`, which takes what was said with it, so its preview is breaking. A room is the owner's to change.

### What you get without writing it

- **The `message` kind and three acts**, folded in by `defineApp` and a compiled document: `post-message`, `edit-message` (its author's) and `remove-message` (its author's, or anybody's for a `moderate` role). They are ordinary acts: an agent's seat has them as tools and posts as itself, and undo takes a message back. Do not declare a `message` kind or acts of those names yourself.
- **Sight.** A room that `read`s only some roles is kept from everybody else — the room, its messages and their history. A thread follows its record: a seat that may not see a task sees none of what was said about it. Hand a page `store.seenBy(principal)` and it is already so.
- **The face.** Each app-wide room is a page at `/~rooms/<word>` ("Talk in …" in the one menu); a record with a thread shows it under its page, in the page's column, whoever designed the page. A log a screen reader hears grow, a composer ("Message Household", "Write a comment…") — Enter sends, Shift+Enter is a new line — and Edit and Remove on what is yours.
- **Replies.** Reply on any message answers it (`replyTo`); replies fold under it as "3 replies", one level deep — a reply to a reply goes under the same first message. What is new is counted by thread too (`unreadFor(...).byThread`), and the bell still counts all of it. An agent's seat replies with `post-message` and `replyTo`.
- **Conversations.** "Conversations" in the one menu (`/~conversations`) lists every room and record thread the reader may see, newest first, what is new marked (`conversationsOf`). A record something is said about has a count on its building at Nearby and on the Map that opens its thread (`talkAbout`).
- **Talk, beside every face.** Chat on the bar, between the search and the person's indicator, opens one panel docked beside the Page, Nearby or the Map (a sheet on a phone): every conversation the reader may see, narrowed to theirs, the AI's, people's or requests, and to the record they are on. Its one composer sends where the person put it (the conversation's way, else the way they last sent by, else the first they may use) and only offers a guess in one line, a tap away; a conversation chosen lights the records it touched on the Map, and a record's page lists the threads elsewhere that named it.
- **Mentions and unread.** `@Nora` tells Nora through the subscriptions' hook (`onSubscriptionMatch`, `when.on: "mentioned"`), where a host sends an email or a push. What a person has not read is counted on the bell ("2 new in Household"; "Sam mentioned you" needs them), from a read-up-to marker kept like any per-viewer value (`viewerState`, view `graview:rooms`).
- **An `@` always answers.** Typing `@`, or the @ button in the composer, lists who can be named, people and agents apart. An app with no people kind offers the members its host names (`examples/host-talk.md`); with nobody to name it says so, and tells an owner how to add somebody. A name whose mention tells nobody says that beside it.
- **More than people.** `@` offers the people, an agent's personas (`personaKind()`: a name, an `owner`, `rules`) and any kind marked `mentionable: true` (it needs a label; the owner's edit `set-mentionable` switches it), grouped and badged. `{ "op": "add-persona-kind" }` declares the persona kind as `personaKind()` does, and a people kind with it where there is none. A persona reaches whoever holds it (`graview:act-as`, one holder, it expires), else its owner; another record the people linked to it (a role, its holders). Say otherwise with `registerMentionResolver` from `@graview/core/rooms`. An agent's post says "Desk, for Nick"; that person may resolve, archive (`graview:archive-thread`) and remove it, never edit it.
- **Kept out of** lists, counts, the Map's districts, the home, Activity and a static export; an export of the app's data carries them. For a template or a remix, pass the snapshot through `withoutTalk` from `@graview/core/rooms`.
- **Pictures, resolved threads:** `examples/`.

**What people say to the app's AI is kept the same way**, in every app, declared rooms or not: a quick ask, the seat's turns and a "Better UI" conversation are `message` records in the framework's own rooms, `~asks` ("Questions to the AI") and `~design` ("Design changes"; `frameworkRoomTitle` from `@graview/core/rooms`). The person's words are theirs, the answer the AI's, a follow-up a reply to the first. Each is seen only by whoever asked it — the app's owner included — until its asker runs `share-conversation` (with the app's editors who are members, or everybody). Do not name a room of your own with `~` (`room-id-reserved`).

The worked example is `apps/todo/src/domain/app.ts` (a room and a thread on each task); `apps/gauntlet/src/domain/app.ts` has one only some roles read and a thread on a kind a visitor cannot see.

### What a host decides

Talk a host turns on for an app that declares no room, requests and reports to the owners, a link's visitors, "Chat with …" its own staff and turning chat off are the host's, not the declaration's: `examples/host-talk.md`. A room people who open the app's link may read says so in its composer ("People who open this app's link can read this, with your name."), Talk's composer too: hand the page `linkSeat`, the seat or seats they are served as (signed out, and signed in on the link), or `null` where only members come in. Unsaid, it assumes the link's people read, and says it wherever a room's readers would let them in.

### Then find out whether it worked

```sh
npx graview check            # room-* findings, each with its fix
npx graview describe .       # "Where its people talk": each room, who reads and posts
```

`graview check` names a thread on a kind the app lacks (`room-about-unknown`), a role the policy does not know (`room-role-unknown`), two rooms of one title or a room titled as a place (`room-title-taken`), a room with no title (`room-title-missing`), an address word that is not one (`room-id`), a role that may post but not read (`room-post-not-read`), and a `message` kind or a room act of your own (`room-kind-taken`, `room-act-taken`). Each says the edit.

Then open it as two people. Two browsers on one served store (`graview serve`, and the example's `server` parameter) each see the other's message as it is said; sit down as a seat a room does not admit and it says "No room here"; open the record page of a record that seat cannot see and there is nothing to read. `pnpm verify rooms` in the framework does all of it, at a desk, on a phone and from the keyboard.

### What the check cannot see

- **Whether people will use it.** A room nobody opens is noise on the bar; start with one, and threads where talk is already about a record.
- **Delivery.** A mention is a subscription match; whether it reaches a phone is the host's hook. A page alone tells only its own bell.
- **Moderation as policy.** `moderate` lets roles remove; deciding what should be removed is people's.

### Talk the host decides

An app's own rooms are its declaration's (`graview-chat`). What a host running many apps decides — talk for an app that declares none, what a visitor may say, a way to its own staff, or no chat at all — is said where the host opens the store or mounts the face, never in the app's files, so the declaration stays the author's.

#### Rooms a host supplies, with one switch

A host turns talk on for an app that declares no room: `talk: true` where it opens the store (`StoreOptions.talk`, `openStore`'s and `openRemote`'s `storeOptions`, `createStoreHandler`, `mount`, `<Embed>`, `toolDefinitions`) — the server's and the page's alike. The standard set (`STANDARD_ROOMS`) is `everyone` (only where the app has no room for the whole app), `comments` (`about: "*"`: a thread on any record of a kind with no thread of its own) and `owners` (`to: "owners"`: each conversation seen by whoever began it and the app's editors, a request or a report). `{ rooms: {...} }` brings the host's own instead; the app's rooms keep a word they share, and the declaration stays yours. `visitors: "limited"` lets a visitor send the owners a request or a report, never a room; unsaid, visitors say nothing. A person signed in on a shared link who is not a member holds the link's role: the host sets `linkVisitor: true` on their principal (the seat headers carry it) and Talk takes them as a visitor whatever that role: the same limits, their own requests and the owners' answers in them, kept under their own account; a member of that role is not held. `chat: false` still wins.

Each message carries `intent` (`INTENTS`: `answer`, `act`, `change`, `request`, `report`, `discussion`; `INTENT_LABELS` says them), guessed with no model when it is said (`guessIntent`; `intentFor` asks a host's guess first) and switched in one tap by its author or the host; and `touches`, the records it names by `@` or a link. `touchpointsOf(message, store, seat)`, `threadTouchpoints(store, key, seat)` and `threadsTouching(store, recordId, seat)` on `@graview/core/rooms` say what was touched, the AI's batch changes included, never a record the seat may not see. A host tells its owners of requests and reports with a subscription, `when: { on: "requested" }`. In a room to the owners, the host's seat (or the owners: the `owner` role, or where the policy names none, a role that may do everything) marks a thread `open`, `planned` or `done` (`graview:set-request-status`), drawn in Talk to whoever asked and the owners, and hides a message (`graview:hide-message`): shown and told to nobody. Neither act is offered. A host lends the owners and its seat its own actions there, `requestActions: [{ id, label, run }]` on `mount`, answered `{ said }` or `{ refused }` in place. The framework names an act it adds `graview:<name>`, which no app's act can take, so an app's own act named set-request-status stays its own.

#### Members `@` can name, where the app declares no people

Hand the page the members the host knows, as `people` on `mount` or `PagesApp`'s context (`setPeople` as they change):

```ts
people: [
  { id: "acct-nora", name: "Nora Park" },                            // the id her principal carries
  { id: "agent-desk", name: "Desk", kind: "agent", mentionable: true }, // an agent you deliver mentions to
  { id: "acct-gone", name: "Gary", mentionable: false },             // only names who did what
]
```

An app with a kind marked `people` offers its own records and ignores these. A person is offered unless `mentionable: false`; an agent only with `mentionable: true`, since it has no bell. Hand only whom this reader may know of, the reader among them. Hand the server the same list, so whoever is named is told: `people` (a list, or where members see only some of each other, a function handed who wrote) on `createStoreHandler`, `serveStore`, `watchSubscriptions` or `matchSubscriptions` (with `mentionSubscriptions(store, ops, listed, app, people)`). Each one named reaches `onSubscriptionMatch` with `when: { on: "mentioned" }`, judged as `subscriberNow` says they are now: without it they hold no role, and hear only of what anybody may read. `graview serve` knows no members, so there only the bell tells.

#### Chat with the host's staff

A host — Graview Cloud, your own product — offers its people a way to ask it for help from inside any app. Give `PagesApp`'s context, or `mount`, `support`:

```ts
import { memorySupport } from "@graview/core/rooms";
support: { title: "Graview", transport: myStaffTransport ?? memorySupport() }
```

The one menu's last row, in the host's part, then says "Chat with support" (`label` says it otherwise; `at: "app"` puts it among the app's items) and opens a panel headed "Chat with Graview" that says replies come later. The transport is `{ send(message, context), subscribe(onReply), history?() }`; the thread is the person's and the staff's, never in the app's graph. Each message carries `context`: the app, the place and record, the person and their roles, what they last could not do (the friction digest) and the version — so staff never ask. Without `support`, nothing shows.

#### Turning chat off

A host turns chat off where it opens the store: `chat: false` on a `Store`, in `openStore`'s and `openRemote`'s `storeOptions`, on `createStoreHandler`, or on `mount` and `<Embed>` when they make the store from the app. Open both the server's store and the page's with it. The store then has no message act, and the face routes and offers no room, no thread, no Conversations and no talk on the city or the bell (`chatOn(store)`). What was said stays in the graph, drawn again once chat is back. The conversations kept with the AI are not chat: they are kept whenever the AI answers. `support` is separate: given, it shows.

#### Then find out whether it worked

```sh
npx graview check            # the app's own rooms, room-* findings with their fixes
npx graview describe .       # "Where its people talk"
```

`graview check` judges the rooms the app declares; what a host turns on is not in the declaration, so open it. With `talk: true` on both the server's store and the page's, sit as a member and find Talk on the bar with the standard rooms; sit as a visitor with `visitors: "limited"` and find only a request or a report to the owners; mark a request `planned` as the host's seat and see it so to whoever asked. Open the app with `chat: false` and find no room, thread or Conversations, then turn it back on and find what was said. With `support`, the one menu says "Chat with …" and a message sent carries its `context`.

#### What the check cannot see

- **The staff behind a transport.** `memorySupport` answers in the page for development; a real inbox, its replies and its limits are the host's.
- **Who is a link's visitor.** `linkVisitor: true` is the host's to set on the principal; a person it forgets to mark is held to their role.
- **Whether the owners answer.** A request reaches them as a subscription match; reading and acting on it is people's.

*From `examples/host-talk.md`.*

### Pictures in a message

A comment, a room's message or a request to the owners may carry pictures: a screenshot pasted into the composer, a photo dropped on it, or one picked with its picture button. Each goes to the host's upload exactly as a record's picture field does, waits small above the field (× takes it off), and is posted with the words, or alone. The thread shows it small and opens it full size.

#### What the host gives

The same `files` a record's picture field uses (`HostFiles`), handed to `mount`, `<Embed>`, `GraviewProvider`, the Shell or `PagesApp`:

```ts
files: filesAt("/graview/files", { maxBytes: 10_000_000, kinds: ["image/*"] })
```

`upload(blob, name)` stores the bytes and answers the `FileValue` the message keeps (`href`, a path on the host, `name`, `type`, `bytes`). A host that takes no pictures (no `files`, `maxBytes: 0`, or no `image/*` among its kinds) is offered no picture button, and a paste stays in the field.

The host decides which stored pictures a seat may attach, with `mayAttach` where it opens the store (`StoreOptions.mayAttach`, or `createStoreHandler`'s `mayAttach` on a server):

```ts
mayAttach: (href, seat) => myFiles.uploadedBy(href) === seat?.id && myFiles.appOf(href) === appId
```

`post-message` and `keep-ai-turn` ask it of each picture, with the seat acting; anything it does not answer `true` is refused. Unsaid, a store takes only a picture this page's own upload answered this session (`uploadedHere`, kept by the composer through `rememberUpload`), so a server's store takes none until its host answers. Answer from what you stored: the seat that uploaded each file, and the app it was uploaded in.

The host serves a picture's bytes only to a seat that may read a message of this app that holds it now, the same rule as a record's picture: the message's sight decides. Removing the message takes `pictures` off it, but undo puts them back and another record may hold the same file: the host lets the bytes go only once no record holds them and no change that could bring one back is kept.

#### Who may attach

Anybody who joined the app, wherever they may post. A visitor only where the owner allowed it, said where the host opens the store:

```ts
talk: { visitors: "limited", visitorPictures: true }
```

Unsaid, a visitor's picture is refused ("Visitors may not add pictures here.") and their composer shows no picture button (`mayAttachPictures(principal, talkOfSchema(schema))` from `@graview/core/rooms`).

#### What an agent does

- **Reads them:** `get_node` returns a message's `pictures` (each `href`, `name`, `type`, `caption`), and `list_conversations` returns the pictures in a conversation with the AI. The agent opens an `href` where the host serves files, as whoever it acts for.
- **Attaches one:** `post-message` with `pictures: [FileValue, …]`, up to `MOST_PICTURES` (10), `body` optional. `edit-message` with `pictures` keeps or takes off what the message carries and never adds one.
- **Keeps what a person showed the AI:** `keep-ai-turn` with `askPictures`.

#### Then find out whether it worked

1. Paste a screenshot into a comment. It shows small, and opens full size.
2. Open the thread as a seat that may not read the record: no message and no `href` in what that seat is served (`store.seenBy(principal)`).
3. Remove the message: the thread says it was removed, and the message no longer holds `pictures`.
4. As a visitor with `visitorPictures` unsaid, a post with a picture is refused.

*From `examples/pictures.md`.*

### Resolving a thread

Threads pile up. A thread is a message and the replies under it, in a room for the whole app or in a record's thread, and somebody may resolve it once it is settled.

#### Who may

Whoever began the thread, a role the room lets moderate (`moderate`, the roles that may remove anybody's message there), and the host's own seat. Anybody else is refused. Declare `moderate` on a room where somebody should tidy what others began:

```ts
rooms: {
  household: { title: "Household", moderate: ["keeper"] },
}
```

#### What it does

- `graview:resolve-thread` with any message of the thread keeps `resolvedAt` and `resolvedBy` on the message it began with; `graview:reopen-thread` takes them off. Both are on that message's menu, and an agent's tools where its seat may use a room.
- A resolved thread folds into "N resolved" at the foot of its room, opened in place. It leaves the unread count and the bell; nothing of it is deleted, and undo takes a resolve back.
- A new reply reopens it, in the same change as the reply.
- A request or a report to the owners (`to: "owners"`) is never resolved: its status says where it stands (`graview:set-request-status`).

The names are the framework's own form, so an act of your app named `resolve-thread` stays yours. Read a thread's state with `isResolved` and who may with `mayResolve`, both on `@graview/core/rooms`.

*From `examples/resolved-threads.md`.*

---

Let the people in a Graview app talk to each other inside it — a room for the whole app, a thread on each record of a kind, replies, mentions that tell the person named, unread counts on the bell, and the conversations kept with the app's AI — declared as rooms and checked by graview check, then opened as two people; and let a host offer “Chat with …” its own staff, take visitors' requests, or turn chat off.

The page: https://graview.dev/docs/skills/graview-chat.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
