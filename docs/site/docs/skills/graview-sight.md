# graview-sight

`graview-sight` is one of Graview's 34 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Say who sees which records of a Graview app, and which of their fields — by role, their own, or only what a relation joins to their own record, the owner held to it where it must be — so a seat is served only what it may see, on every surface at once, verified by graview check and by comparing what a seat is told with a hidden record and without one.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Say who sees what

A grant says who may DO an act; a sight says who may SEE a record, and which of its fields. Both are said once, in the policy, and the store enforces them: every surface a seat reads (the scene, the pages, Find, the log, an agent's tools, the wire) is handed the seat's view, `store.seenBy(principal)`, so none of them has to remember.

### Do this

1. **Say it for every kind.** `sees` keeps records from seats the way grants keep acts: once there is one sight, a kind no sight names is seen by nobody but the system (`sight-unnamed-kind` says which).

```ts sees: [ { roles: "*", kinds: ["car"] }, // the shop window { roles: ["shopper"], kinds: ["test-drive"], own: true }, // theirs, joined to theirs, or made by them { roles: ["participant"], kinds: ["match"], via: "givenBy" }, // only what that relation joins to their own record ] ```

A served store sends a seat only what it sees, withholds the rest of the log in place, and refuses an act that names a record it may not see exactly as one that names nothing — a document's `setsOther` target too; an act's `setsLinked` reaches only the linked records the seat sees, and is refused, naming the record, where one of them is not the seat's to change. A record whose required reference names a kind its seat may not see is withheld whole (`sight-hides-required-ref`): let the role see the target, or make the field optional.

**The owner too, where it must be.** A host shows its owners (the `owner` role) every record; sights add up. `owner: "bound"` holds the owner, and an agent for them, to the sights that say it on those kinds, never to what they made: `{ roles: ["owner", "editor"], kinds: ["match"], via: "givenBy", owner: "bound" }`. The host's own seat is never bound.

1. **Hide a field, not only a kind.** `hide` and `fields` keep some of a record's fields from a role — the parents see every player's name, not their phone — and need the field judge loaded where the store is: `examples/field-sight.md`.

1. **Edit it as a document.** `add-sight` and `remove-sight` take each key, `where`, `unless`, `follows`, `reachedFrom`, `mine`, `heldIn`, `credential` too (a record's state: `examples/exit-interview.md`); what its kinds lack is refused.

1. **Only where they hold a role in it.** A membership kind says who holds which role in which record, and `heldIn` shows only what the seat is a member of: `{ roles: ["person"], kinds: ["app"], heldIn: { through: "inWorkspace", as: ["owner", "admin"] } }`. Archived or removed, a membership gives nothing at once, on every surface: `graview-permissions/examples/team-membership.md`.

1. **Until a time, and say what it is.** A test may read the clock: `where: [{ field: "revokedAt", empty: true }, { field: "expiresAt", after: "now" }]` shows a grant until it runs out or is revoked, and it leaves every surface, an open page too, at that instant with nothing written. Name the sight, describe it, and keep `notes` for maintainers (never told to a model): `examples/time-and-names.md`.

1. **Through another record, by name.** `follows: { relation, seenBy: [names] }` counts the record followed only where one of those sights shows it, and `reachedFrom: { kind, relation, seenBy? }` shows a record while some record of `kind` naming it is seen — support sees an app while its grant is live: `examples/through-another-record.md`. **By the credential a seat came in on.** The host names it (`Principal.credential`, a kind saying `credential: true`): `credential: true`, `reachedFrom.credential` and `whileCredential` read that one grant, so two chats of one person are two seats: `examples/the-credential-a-seat-came-in-on.md`.

1. **A notification is a read too.** "Notify me" (`@graview/core/subscriptions`) judges each commit as the subscriber's seat: a change to a record they cannot see never matches, a field kept from them is neither said in the match nor read by its condition, and a change withheld from them says "Someone". Prove it: `matchSubscriptions(store, ops, [sub])` for a world with the hidden record answers `[]` (`packages/core/tests/unit/a-subscription-is-told-what-its-subscriber-may-see.test.ts`).

1. **What a seat reads beside a record keeps to its sight too.** - An id is served wherever its record is, so it is never minted from a field some sight keeps from a role: a tip whose title the public may not see is `tip:tip-2`, not `tip:secret-merger-plan` — an act, an import, and a day of a series changed apart alike. An act of your own gets the same from `freshId(name, kind, record?)` when the name quotes an argument for such a field, or a field of the record handed third; a name it builds from anything else is yours to keep clean. - A record withheld whole — its required reference names a kind the seat may not see — is refused as one that is not there, whatever the grant says, exactly as an id that names nothing. - The app's own actor's suggestions say why in words that quote fields; a seat whose sight keeps one the basis read is served the suggestion, and the change it made, withheld. - A sight with `hide` or `fields` shows a kind in part, so even a `roles: "*"` one is not total sight for a worker view: the view's own acts need a press the host saw.

### Who the seat is

Which record is the person at the screen — the people kind, a profile at a shared screen, a joining account bound to the person entered for them, and why only the host's own seat binds — is `graview-permissions/examples/people.md`. A host always reads through `seenBy` and forwards a change through `answerSeenBy`, never what a listener is handed. The declaration a seat is handed follows the same sight: `declarationSeenBy` (`@graview/core/declaration-seen`). What of the app's past a seat is served, and `Principal.seesPast`, is `examples/the-past-a-seat-is-served.md`.

What a view keeps for that viewer (`graview.mine`, `graview-view-forms/examples/remember.md`) goes where the host says, for the viewer it knows, handed to `mount`, `<Embed>` and `PagesApp` as `viewerState`:

```ts
const viewerState: ViewerState = {
  read: (view) => fetchMine(view),                    // that view's values, by its name
  write: (view, key, value) => keepMine(view, key, value), // { ok: true } or { ok: false, sentence }
};
```

Keep it out of the record store: it is never history, an export or an agent's. Key it by the viewer and `view` both: every value is that one viewer's and reaches nobody else. `view` is the view's name, or that and `:apart` (a view that names acts, where every member sees every record), so take a name of up to 69 characters, a colon among them.

### What a view is told it cannot see

A worker view is handed `props.unseen` where its seat is kept from some of what it reads, so it says why a part is empty:

```js
const { kinds = [], fields = {} } = graview.props.unseen ?? {};
if (kinds.includes("vendor")) draw("Sign in to see the vendors");
```

`kinds`: the kinds it reads the seat sees none of (no sight for its roles, an `own` or `via` sight and no id, a module off). `fields`: per kind it sees, the fields `hide` or `fields` may keep from it, read from the policy. Nothing of any record is said: no count, no id. A frame, somebody else's code, is handed `kinds` alone, of those its own `reads` names. Where everything a view reads is kept, the host draws its `signIn` line (or "Nothing here is shown to you.") instead of starting it. `graview view check --seats` runs a view as each seat the policy names and says what each could not see: for the owner's eyes only.

Who made a record reaches a view, worker or frame, as the seat may know it: `node.$mine` (`true` on what the viewer made, by the judgment `own` reads) to every seat, and `node.$by` (`{ name }`) only to a seat that sees every record of the kind, where its Activity names the change that made it. A seat shown records as its own (`own`, `via`) is told no other maker: no name, no id (`graview-worker-view`).

### Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js
```

- `sight-unnamed-kind`: a kind no sight names, seen by nobody but the system. The field findings are `examples/field-sight.md`'s.
- `act-reads-hidden-kind` (a warning): an act a role may run reads a kind that role may not see — its condition, its refusal, a value it sets, or what a TypeScript act declares it `reads`. Let the role see the kind, keep the act from it, or read only what it sees.
- `unique-beside-a-narrow-sight` (a warning) and `unique-within-sight-seen-whole` (a note): `examples/unique-and-sight.md`.
- `sight-binds-the-owner`, `sight-owner-exempt` and `sight-skips-a-bound-owner`: whether the owner is held to a sight.
- `membership-*` and `sight-held-in-*`, `membership-self-granted` (a warning: a role the sight is for could write its own membership) and `membership-kept-by-host` (a warning: the host keeps the membership kind, so nothing is held in it): `graview-permissions/examples/team-membership.md`.
- `rule-says-hidden-fact` (a warning): a rule's message says a fact over a kind some role told of it may not see in full. A seat's problems are judged over what it sees.

**And try it.** The test that matters is a world with the hidden record and the same world without it: everything the seat reads — its snapshot, its log, its problems, what Find says, an act's answer — must be the same. `examples/field-sight.md` shows the comparison in full.

### Worked examples

- `packages/core/tests/unit/an-act-runs-under-its-callers-sight.test.ts` — a hidden record, the same comparison for an act's answer
- `packages/core/tests/document/fixtures/gift-exchange.gdd.json` — sights via a relation that bind the owner

### What the check cannot see

- Whether a TypeScript act's `describe` reads a hidden field directly: the store withholds such an op from the seat as it runs, but the author is the one who knows it was meant.
- Whether what a seat may not see is what the people involved expect. That is a conversation, not a declaration.

### An exit interview: seen once it is submitted

A leaver writes about twelve answers, one `answer` record each, saved as they type, each linked to their `interview`. The owner and the editors see none of it until the leaver presses Submit once on the interview.

```json
"kinds": {
  "person": { "people": true, "fields": { "name": { "type": "string", "required": true } } },
  "interview": {
    "fields": { "title": { "type": "string", "required": true }, "submitted": { "type": "boolean", "default": false } },
    "edges": { "leaver": { "to": ["person"], "cardinality": "one" } }
  },
  "answer": {
    "fields": { "question": { "type": "string", "required": true }, "text": { "type": "text" } },
    "edges": { "forInterview": { "to": ["interview"], "cardinality": "one" } }
  }
},
"acts": {
  "start-interview": { "title": "Start the interview", "creates": "interview", "effects": [{ "connect": "leaver", "from": "$new", "to": "$me" }] },
  "write-answer": { "title": "Answer a question", "creates": "answer", "effects": [{ "connect": "forInterview", "from": "$new", "to": "$interview" }] },
  "submit": { "title": "Submit", "on": "interview", "effects": [{ "set": { "submitted": true } }] }
},
"policy": {
  "grants": [
    { "roles": ["owner", "editor"], "mutations": "*" },
    { "roles": ["leaver"], "mutations": ["start-interview", "write-answer", "edit-answer", "submit"] }
  ],
  "sees": [
    { "roles": "*", "kinds": ["person"] },
    { "roles": ["leaver"], "kinds": ["interview", "answer"], "own": true },
    { "roles": ["owner", "editor"], "kinds": ["interview"], "where": { "field": "submitted", "is": [true] }, "owner": "bound" },
    { "roles": ["owner", "editor"], "kinds": ["answer"], "follows": "forInterview", "owner": "bound" }
  ]
}
```

- `where: { field, is }` shows a record only while its field holds one of the values; `unless: { field, is }` keeps back the ones that do. The field is one every kind the sight shows has, and the values are ones it can hold: `is: ["true"]` on a boolean is refused.
- `follows` names a relation of the kinds the sight shows: a record is seen only while the seat sees the record it links to, archived or not. An answer linked to no interview, or taken back, is not shown by it. Renaming the relation (or the `where` field) carries the sight with it; removing one is refused until the sight changes.
- `mine` names a relation to the people kind: a record is seen only by the person it links to.
- `own` keeps the leaver's own interview and answers theirs throughout. `owner: "bound"` holds the owner to these sights, though a host shows its owners every record.

`graview check` and `add-sight` refuse a `where` or `unless` field the kinds lack (`sight-field`), a `follows` that is no relation of them to another kind of this app (`sight-follows-no-relation`), and a `mine` that is no relation to the people (`sight-mine-misses-people`); each says the edit that fixes it. A change says each one in words: "An owner or an editor sees interviews, only those whose submitted is true".

Prove it as the editor before and after Submit, on every surface: `packages/tools/tests/unit/an-exit-interview-is-seen-once-it-is-submitted.test.ts`.

*From `examples/exit-interview.md`.*

### Hide a field, not only a record

A sight says which records a role sees (`graview-sight`). Often the record is fine to show and one of its fields is not: a roster everybody reads, with phone numbers only the coach may. Say it on the same sight, and the store keeps the field out of everything the seat is served.

#### Do this

1. **Say which fields.** A roster where parents see every player's name and not their phone number:

```ts sees: [ { roles: ["coach"], kinds: ["player"] }, { roles: ["parent"], kinds: ["player"], hide: ["phone", "medical"] }, { roles: ["parent"], kinds: ["player"], own: true }, // their own child, whole ] ```

`hide` keeps those fields; `fields: ["name"]` is an allow list, so a field added tomorrow is kept until a sight shows it.

1. **Remember sights add up.** A field is shown when any sight that shows the seat the record shows it, so the `own` sight gives a parent their own child's phone back, and a person with two roles sees what either shows.

1. **Know what "kept" covers.** A kept field is not in anything the seat is served — the record, the log (an op that wrote it, or whose sentence read it, is withheld), a search, a name, a form, an import — and the seat may not write it: the act is refused as one given an argument it does not take, whatever the field held. A computed field and a rule are worked out over what the seat is served, so to a parent a phone it may not see reads as none. An agent's tool for an act lists no argument writing a field the seat never sees.

A field every record needs may be kept too: a public directory that shows visitors a workspace's name and slug and never its billing contact (`fields: ["name", "slug"]`). The record is served without it, and a page holds it so. An act that cannot run without that field is offered to that seat nowhere — no form, no action, no agent's tool.

1. **Load the judge where the store is.** Field sight is `@graview/core/field-sight`: `@graview/ship`'s server entry loads it. A page that holds the whole store (`openStore` from `@graview/ship/browser`, or a `Store` of its own) imports it once — `import "@graview/core/field-sight";`, as `apps/gauntlet/src/main.tsx` does — and so does a host that serves seats without `@graview/ship`. Without it a sight with `hide` or `fields` shows nothing: the store keeps the record rather than serve a field it cannot judge — a maker's own record too, so `{ roles: "*", kinds: ["ticket"], own: true, hide: ["triage"] }` that shows a sender nothing means the import is missing; loaded, it shows them their ticket without `triage`. A page `openRemote` opened needs nothing: its host judged what it was sent, and that store alone is trusted — a whole store on the same page still needs the import.

1. **Edit it as a document.** `add-sight` and `remove-sight` take `hide` and `fields` like any other key; a field none of the sight's kinds has is refused (`sight-field`).

1. **Mind what is read beside the record.** An id minted from a kept field, a suggestion quoting one, a worker view's press on a kind shown in part: each keeps to the sight too (`graview-sight`).

#### Worked examples

- `packages/core/tests/unit/a-sight-can-hide-a-field.test.ts` and `packages/core/tests/support/hidden-phones.ts` — the roster, world with and without a phone number, every read compared

#### Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js
```

- `sight-names-an-unknown-field` (an error): a `hide` or `fields` naming a field none of the sight's kinds has — it keeps or shows nothing.
- `sight-hides-a-required-field-an-act-needs` (an error): a role may run an act that must set a field every record needs and no sight shows that role — it makes such a record, or cannot run without writing the field — so the act is refused every time. Show the field, take the act from the role, or make the field optional. A kept required field by itself is fine: the record is served without it.
- `sight-hides-a-labeled-field` (a warning): a kind's label or description reads a field some role may not see; that role is told the name worked out without it.

**And try it.** The test that matters is a world with the hidden value and the same world with another, or none — everything the seat reads must be the same:

```ts
const told = (store: Store<AnySchema>) => JSON.stringify({
  snapshot: store.seenBy(parent).snapshot(),
  log: store.seenBy(parent).log.all(),
  problems: store.seenBy(parent).violations(),
  found: search(store, "555", { principal: parent }).hits,
});
expect(told(world("555 0101"))).toBe(told(world(undefined)));
```

If the two differ, the field leaked somewhere the seat reads; the key that differs says where.

#### What the check cannot see

- Whether a TypeScript act's `describe` reads a hidden field directly: the store withholds such an op from the seat as it runs, but the author is the one who knows it was meant.
- Whether the fields kept are the ones the people involved expect kept. Ask them, then open the app as each role and look.

*From `examples/field-sight.md`.*

### A sight read by the credential a seat came in on

A chat is let into a person's apps by a grant. Its seat is its person's account, so a sight that reads "a live grant" would count any of that person's grants, and one chat would see what another was granted. The host says which grant this request came in on, and the sights read that one alone.

The host hands the principal the record it authenticated the request with:

```ts
const chat: Principal = { kind: "agent", id: account.id, roles: grant.allApps ? ["chat", "chat-all"] : ["chat"], credential: grant.id };
```

Which principal a request is stays the host's; the store only reads the id. The kind says it is one a request is let in by, and the sights ask of it:

```json
{
  "kinds": { "agent-grant": { "credential": true, "fields": { "revokedAt": { "type": "datetime" }, "endsAt": { "type": "datetime" } },
    "edges": { "namedApps": { "to": ["app"], "cardinality": "many" } } } },
  "policy": { "sees": [
    { "name": "chat-sees-its-live-grant", "roles": ["chat"], "kinds": ["agent-grant"], "credential": true,
      "where": [{ "field": "revokedAt", "empty": true }, { "field": "endsAt", "after": "now", "ifEmpty": true }] },
    { "roles": ["chat"], "kinds": ["app"],
      "reachedFrom": { "kind": "agent-grant", "relation": "namedApps", "seenBy": ["chat-sees-its-live-grant"], "credential": true } },
    { "roles": ["chat-all"], "kinds": ["app"],
      "whileCredential": { "kind": "agent-grant", "seenBy": ["chat-sees-its-live-grant"] } }
  ] }
}
```

- **`credential: true`** shows only the record the seat came in on — its own grant, never another grant of the person.
- **`reachedFrom.credential`** counts only that record as what reaches one: an app is seen while the chat's own grant names it.
- **`whileCredential: { kind, seenBy? }`** holds a sight only while the credential is a record of `kind` the seat sees. A role given for one grant (`chat-all`) loses its sight the moment the grant is revoked or runs out, on every surface, an open socket too, though no app changed.
- **Fails closed.** A seat that names no credential, names a record of a kind that says no `credential`, or one set aside, is shown nothing by any of these.
- **The check.** Asking of a kind that is no credential is `sight-credential-not-a-credential` (fix: `set-credential`); a policy in code naming a kind the app lacks in `credentials` is `credential-kind-unknown`; a role such a sight is for that may make or change a grant is warned, `credential-self-granted`; so is a `whileCredential` held by a sight of the grant that tests none of its fields, `credential-sight-never-ends` — with no `seenBy` any sight of the kind holds it, so name the live one.
- **Two seats.** Two chats of one person on different grants are cached and served apart (`seatKeyOf` says the credential); an op a chat writes keeps no credential.

Prove it: two chats of one person, each on its own grant; read both, revoke one grant, read again — each seat's graph, `logSeenBy` and an open page hold only what its own grant reaches (`packages/tools/tests/unit/a-sight-read-through-a-credential-serves-alike-on-every-surface.test.ts`).

*From `examples/the-credential-a-seat-came-in-on.md`.*

### What of the app's past a seat is served

A member is served the app's past as its sight shows it: the values a record held before, who made each change, and a record since removed as its sight would have shown it as it last stood. A seat that came by the app's link (the seat signed-out visitors share, `Principal.shared`, or a person signed in who is not a member, `Principal.linkVisitor`) is served the app as it is now: every change in its place, saying only what the app says now, by nobody's account but its own. It looks back over no moment (`pastOf` refuses it), and a record since removed is never its to read.

The host says otherwise for one seat with `Principal.seesPast`:

```ts
// The owner chose to show visitors the app's history.
const visitor: Principal = { kind: "human", id: "anonymous", shared: true, visitorKey, roles: ["guest"], seesPast: true };
// A member served the present alone.
const kiosk: Principal = { kind: "human", id: "acct-hall", roles: ["member"], seesPast: false };
```

- **`true`** serves a seat that came by the link the past as a member's sight would show it. A record since removed is still none of its.
- **`false`** serves any seat the present alone.
- **Viewing as another seat** (`boundBy`) is served the past only where every seat it is judged as is: an owner viewing the app as a visitor is served what that visitor is.
- `servesPast(principal)` (`@graview/core/seat`) says which a seat is.

Who made a change is named apart to a seat served the present alone (a waiting suggestion's author, a vote's). A host keeps those names across a restart by handing the store a key of its own for the app, `StoreOptions.authorsApartKey`, kept with the app and served to nobody; `openStore` (`@graview/ship`) passes the app's own secret. Unsaid, the store draws a key as it opens, and the names change when it opens again.

Taking back a change of its own that somebody changed since is refused in fixed sentences that say nothing of the later change.

A store a host opens itself, not through `@graview/ship`, imports `@graview/core/serving` once (`import "@graview/core/serving";`). Without it, serving a seat that sees the app only as it is now, or a log holding records kept as Busy, throws `ServingPartNotLoaded` rather than serving it.

*From `examples/the-past-a-seat-is-served.md`.*

### A sight read through another record, by name

A workspace is seen by its members while it is open, and by everybody as a public page. An app follows its workspace — but only as its members see it, so a visitor to the public page sees none of its apps. Staff see an app while a live support grant names it. Said in a document:

```json
[
  { "name": "workspace-members", "roles": ["person"], "kinds": ["workspace"], "where": { "field": "open", "is": [true] } },
  { "name": "public-page", "roles": "*", "kinds": ["workspace"], "where": { "field": "public", "is": [true] } },
  { "roles": ["person"], "kinds": ["app"],
    "follows": { "relation": "inWorkspace", "seenBy": ["workspace-members"] } },
  { "name": "live-support", "roles": ["support"], "kinds": ["support-grant"],
    "where": [{ "field": "revokedAt", "empty": true }, { "field": "expiresAt", "after": "now" }] },
  { "roles": ["support"], "kinds": ["app"],
    "reachedFrom": { "kind": "support-grant", "relation": "supportFor", "seenBy": ["live-support"] },
    "unless": { "field": "status", "is": ["deleted"] } }
]
```

- **`follows` asks EVERY record it names** to be seen; with `seenBy`, seen by one of those sights, each judged in full (its roles, its tests, the owner's binding). Bare, any sight counts — `graview check` notes `follows-inherits-every-sight` where the same roles see that kind more than one way.
- **`reachedFrom` asks SOME record** of `kind` whose `relation` names this one to be seen, by one of `seenBy` or by any sight. A record set aside (archived) reaches nothing; a kind reached from itself is refused (`sight-reached-from-self`). It composes with time: the grant runs out, and the app leaves every surface at that instant.
- **Names must be there.** A `seenBy` name no sight has (`sight-seen-by-unknown`), or a sight of another kind (`sight-seen-by-wrong-kind`), counts nothing; a relation the kind lacks is `sight-reached-from-no-relation`.
- **Who may make the record that reaches.** A role that may create a grant, or link one, may show itself what it names: `reached-from-self-granted` warns. Grant those acts to someone else.

Prove it: read the app as staff, revoke the grant (an op on the grant alone), and read again — the seat's graph, `logSeenBy` and an open page say it is gone (`packages/core/tests/unit/support-sees-an-app-only-while-its-grant-is-live.test.ts`).

*From `examples/through-another-record.md`.*

### A sight until a time, named

A grant to open the hall is shown to staff until it runs out or somebody revokes it. Said in a document:

```json
{
  "name": "live-grants",
  "description": "Staff see a grant until it runs out or is revoked.",
  "notes": "Ask the security lead before widening this.",
  "roles": ["staff"],
  "kinds": ["grant"],
  "where": [
    { "field": "revokedAt", "empty": true },
    { "field": "expiresAt", "after": "now", "ifEmpty": true }
  ]
}
```

- **A list.** `where` shows a record that meets EVERY test; `unless` keeps back one that meets ANY. One test alone is a list of one.
- **The tests.** `{ field, is: [values] }`; `{ field, empty: true | false }` (absent, null and "" are empty); `{ field, after | before: … }` with `"now"`, `"now+2h"`, `"now-30d"`, `"now+15m"` against a date and time field, or `"today"`, `"today+7d"` against a date (or the day a date and time falls on, in the app's zone). An empty time holds as `ifEmpty` says: false unless it says true.
- **Fail closed.** A test that cannot be judged — a time that is no time, an offset no sight reads, a store with no clock — shows nothing, in `where` and in `unless` alike. `graview check` refuses a time test of a field that holds no time (`sight-time-on-a-non-time-field`) and an offset it cannot read; it warns of `empty` on a required field.
- **The clock.** A store judges at its sight clock and moves it before it answers once `store.nextSightFlip()` has passed, so a read never serves a grant that ran out. `openStore`, the served handler and `openRemote` set a timer to the next flip; a host that sleeps through timers sets its alarm to `nextSightFlip()` and calls `store.tickSight()`, then publishes to its sockets as after a commit. The check's `sights-read-the-clock` note says so.
- **Names.** `name` is the sight's handle (`remove-sight` takes it alone, `set-notes` takes `sight: <name>`); `description` is said with the sight wherever it is said in words. `notes` — on a sight, a kind, a field, a relation or a rule — are for the people who keep the app: kept in the declaration, never in what a running app holds, told or draws.

Prove it: open a store with `sightClock: () => wall`, read the grant as staff, move `wall` past `expiresAt`, and read again — the seat's graph, its log (`logSeenBy`) and `store.sees` say it is gone, with nothing written (`packages/core/tests/unit/a-sight-shows-a-grant-only-until-it-ends.test.ts`).

*From `examples/time-and-names.md`.*

### A unique field beside a narrow sight

A field a kind holds `unique` (`graview-node-kind`) is held across every record of the kind. An act that would make a second holder is refused, and the refusal tells whoever wrote the value that it is taken. Where a seat that sees only part of the kind, or not the field, may write it, the checker asks the author to say where the value must be unique.

#### What the checker says

`unique-beside-a-narrow-sight` (a warning) names each role that may make a record of the kind, bring one back, set one aside or remove it (its undo brings it back), or set the field, while seeing only some of the kind's records or not the field. It is said once per field.

`unique-within-sight-seen-whole` (a note) says a field held `within: "sight"` that every seat that may write it sees whole: it is held as `within: "app"` holds it, except that records that come to share a value are not reported.

#### Which to choose

An id, a number, a slug or a username: `within: "app"`. A per-team or per-project key: `within: "<relation>"`. A per-person or per-team label: `within: "sight"`.

#### The four answers

1. **Unique across the app, on purpose.** An invoice number, a username, a slug in an address: two records must never share it, whoever made them. Say so, and the warning is answered.

```ts unique: { number: { within: "app" } } // a document: "unique": { "within": "app" } ```

1. **Unique among what each writer sees.** A label, not a key: when someone writes it, no record they see holds it. Records they can't see may, a seat that sees more will see duplicates, and nothing reports them. Don't use it for anything looked up, linked or imported by this value.

```ts unique: { code: { within: "sight" } } // a document: "unique": { "within": "sight" } unique: { code: { asWritten: true, within: "sight" } } ```

1. **Unique within a relation.** A key per team or per project: two records linked to the same record through one of the kind's own relations can't share it, whoever writes it, and two teams can each hold "A-1". Records linked to none are one scope among themselves. Moving a record into a team that holds its key is refused, as writing the key would be. Records that share a value in one scope are a `unique-shared` finding, said with the scope.

```ts unique: { key: { within: "team" } } // a document: "unique": { "within": "team" } ```

The relation must be the kind's own (`unique-within-unknown-relation`), and "app" and "sight" are always read as themselves. A relation scope still refuses on records of the scope the writer may not see, so `unique-beside-a-narrow-sight` is said for it as for a field held across the app, until only roles that see every record and the field write it.

1. **Narrow who writes it.** Let only roles that see every record of the kind, and the field, make or change it (`graview-permissions`).

#### What `within: "sight"` does not promise

- Duplicates become visible when records come into someone's view (a record moved, a seat given more sight), and nothing reports them: records that share a value are no `unique-shared` finding.
- A seat that sees more is held to what it sees. Bringing a record back, or renaming one, can be refused because of a value a narrower seat wrote where it could not see the first.
- An import, a link or a lookup by such a field must refuse, or resolve within what the seat sees, when more than one record holds the value.
- Changing the field to `within: "app"` later is a migration that says the records then sharing a value, as making a field unique does.
- The refusal's words name the value the act wrote, never the record that holds it, in both modes.

#### Then find out whether it worked

`npx graview check` no longer says `unique-beside-a-narrow-sight` for the field.

*From `examples/unique-and-sight.md`.*

---

Say who sees which records of a Graview app, and which of their fields — by role, their own, or only what a relation joins to their own record, the owner held to it where it must be — so a seat is served only what it may see, on every surface at once, verified by graview check and by comparing what a seat is told with a hidden record and without one.

The page: https://graview.dev/docs/skills/graview-sight.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
