# Talk the host decides

An app's own rooms are its declaration's (`graview-chat`). What a host
running many apps decides — talk for an app that declares none, what a
visitor may say, a way to its own staff, or no chat at all — is said where
the host opens the store or mounts the face, never in the app's files, so
the declaration stays the author's.

## Rooms a host supplies, with one switch

A host turns talk on for an app that declares no room: `talk: true`
where it opens the store (`StoreOptions.talk`, `openStore`'s and
`openRemote`'s `storeOptions`, `createStoreHandler`, `mount`, `<Embed>`,
`toolDefinitions`) — the server's and the page's alike. The standard set
(`STANDARD_ROOMS`) is `everyone` (only where the app has no room for the
whole app), `comments` (`about: "*"`: a thread on any record of a kind
with no thread of its own) and `owners` (`to: "owners"`: each
conversation seen by whoever began it and the app's editors, a request or
a report). `{ rooms: {...} }` brings the host's own instead; the app's
rooms keep a word they share, and the declaration stays yours.
`visitors: "limited"` lets a visitor send the owners a request or a
report, never a room; unsaid, visitors say nothing. A person signed in
on a shared link who is not a member holds the link's role: the host
sets `linkVisitor: true` on their principal (the seat headers carry it)
and Talk takes them as a visitor whatever that role: the same limits,
their own requests and the owners' answers in them, kept under their
own account; a member of that role is not held. `chat: false` still wins.

Each message carries `intent` (`INTENTS`: `answer`, `act`, `change`,
`request`, `report`, `discussion`; `INTENT_LABELS` says them), guessed
with no model when it is said (`guessIntent`; `intentFor` asks a host's
guess first) and switched in one tap by its author or the host;
and `touches`, the records it names by `@` or a link.
`touchpointsOf(message, store, seat)`, `threadTouchpoints(store, key,
seat)` and `threadsTouching(store, recordId, seat)` on
`@graview/core/rooms` say what was touched, the AI's batch changes
included, never a record the seat may not see. A host tells its owners of
requests and reports with a subscription, `when: { on: "requested" }`.
In a room to the owners, the host's seat (or the owners: the `owner`
role, or where the policy names none, a role that may do everything)
marks a thread `open`, `planned` or `done`
(`graview:set-request-status`), drawn in Talk to whoever asked and the
owners, and hides a message (`graview:hide-message`): shown and told to
nobody. Neither act is offered. A host lends the owners and its seat its
own actions there, `requestActions: [{ id, label, run }]` on `mount`,
answered `{ said }` or `{ refused }` in place. The framework names an act it adds
`graview:<name>`, which no app's act can take, so an app's own act
named set-request-status stays its own.

## Members `@` can name, where the app declares no people

Hand the page the members the host knows, as `people` on `mount` or
`PagesApp`'s context (`setPeople` as they change):

```ts
people: [
  { id: "acct-nora", name: "Nora Park" },                            // the id her principal carries
  { id: "agent-desk", name: "Desk", kind: "agent", mentionable: true }, // an agent you deliver mentions to
  { id: "acct-gone", name: "Gary", mentionable: false },             // only names who did what
]
```

An app with a kind marked `people` offers its own records and ignores
these. A person is offered unless `mentionable: false`; an agent only with
`mentionable: true`, since it has no bell. Hand only whom this reader may
know of, the reader among them. Hand the server the same list, so whoever
is named is told: `people` (a list, or where members see only some of each
other, a function handed who wrote) on `createStoreHandler`, `serveStore`,
`watchSubscriptions` or `matchSubscriptions` (with `mentionSubscriptions(store, ops, listed, app,
people)`). Each one named reaches `onSubscriptionMatch` with `when: { on:
"mentioned" }`, judged as `subscriberNow` says they are now: without it
they hold no role, and hear only of what anybody may read. `graview
serve` knows no members, so there only the bell tells.

## Chat with the host's staff

A host — Graview Cloud, your own product — offers its people a way to ask
it for help from inside any app. Give `PagesApp`'s context, or `mount`,
`support`:

```ts
import { memorySupport } from "@graview/core/rooms";
support: { title: "Graview", transport: myStaffTransport ?? memorySupport() }
```

The one menu's last row, in the host's part, then says "Chat with
support" (`label` says it otherwise; `at: "app"` puts it among the app's
items) and opens a panel headed "Chat with Graview" that says replies
come later. The transport is `{ send(message, context),
subscribe(onReply), history?() }`; the thread is the person's and the
staff's, never in the app's graph. Each message carries `context`: the
app, the place and record, the person and their roles, what they last
could not do (the friction digest) and the version — so staff never ask.
Without `support`, nothing shows.

## Turning chat off

A host turns chat off where it opens the store: `chat: false` on a
`Store`, in `openStore`'s and `openRemote`'s `storeOptions`, on
`createStoreHandler`, or on `mount` and `<Embed>` when they make the store
from the app. Open both the server's store and the page's with it. The
store then has no message act, and the face routes and offers no room,
no thread, no Conversations and no talk on the city or the bell
(`chatOn(store)`). What was said stays in the graph, drawn again once chat
is back. The conversations kept with the AI are not chat: they are kept
whenever the AI answers. `support` is separate: given, it shows.

## Then find out whether it worked

```sh
npx graview check            # the app's own rooms, room-* findings with their fixes
npx graview describe .       # "Where its people talk"
```

`graview check` judges the rooms the app declares; what a host turns on is
not in the declaration, so open it. With `talk: true` on both the
server's store and the page's, sit as a member and find Talk on the bar
with the standard rooms; sit as a visitor with `visitors: "limited"` and
find only a request or a report to the owners; mark a request `planned`
as the host's seat and see it so to whoever asked. Open the app with
`chat: false` and find no room, thread or Conversations, then turn it back
on and find what was said. With `support`, the one menu says "Chat
with …" and a message sent carries its `context`.

## What the check cannot see

- **The staff behind a transport.** `memorySupport` answers in the page for
  development; a real inbox, its replies and its limits are the host's.
- **Who is a link's visitor.** `linkVisitor: true` is the host's to set on
  the principal; a person it forgets to mark is held to their role.
- **Whether the owners answer.** A request reaches them as a subscription
  match; reading and acting on it is people's.
