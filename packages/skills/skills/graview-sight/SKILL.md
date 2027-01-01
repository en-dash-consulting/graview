---
name: graview-sight
description: Say who sees which records of a Graview app, and which of their fields — by role, their own, or only what a relation joins to their own record, the owner held to it where it must be — so a seat is served only what it may see, on every surface at once, verified by graview check and by comparing what a seat is told with a hidden record and without one.
---

# Say who sees what

A grant says who may DO an act; a sight says who may SEE a record, and
which of its fields. Both are said once, in the policy, and the store
enforces them: every surface a seat reads
(the scene, the pages, Find, the log, an agent's tools, the wire) is
handed the seat's view, `store.seenBy(principal)`, so none of them has
to remember.

## Do this

1. **Say it for every kind.** `sees` keeps records from seats the way
   grants keep acts: once there is one sight, a kind no sight names is seen
   by nobody but the system (`sight-unnamed-kind` says which).

   ```ts
   sees: [
     { roles: "*", kinds: ["car"] },                        // the shop window
     { roles: ["shopper"], kinds: ["test-drive"], own: true }, // theirs, joined to theirs, or made by them
     { roles: ["participant"], kinds: ["match"], via: "givenBy" }, // only what that relation joins to their own record
   ]
   ```

   A served store sends a seat only what it sees, withholds the rest of the
   log in place, and refuses an act that names a record it may not see
   exactly as one that names nothing — a document's `setsOther` target
   too; an act's `setsLinked` reaches only the linked records the seat
   sees, and is refused, naming the record, where one of them is not the
   seat's to change. A record whose required reference names a kind its seat may not
   see is withheld whole (`sight-hides-required-ref`): let the role see
   the target, or make the field optional.

   **The owner too, where it must be.** A host shows its owners (the
   `owner` role) every record; sights add up. `owner: "bound"` holds
   the owner, and an agent for them, to the sights that say it on those
   kinds, never to what they made:
   `{ roles: ["owner", "editor"], kinds: ["match"], via: "givenBy", owner: "bound" }`.
   The host's own seat is never bound.

2. **Hide a field, not only a kind.** `hide` and `fields` keep some of a
   record's fields from a role — the parents see every player's name, not
   their phone — and need the field judge loaded where the store is:
   `examples/field-sight.md`.

3. **Edit it as a document.** `add-sight` and `remove-sight` take each
   key, `where`, `unless`, `follows`, `reachedFrom`, `mine`, `heldIn`, `credential` too (a record's state:
   `examples/exit-interview.md`); what its kinds lack is refused.

4. **Only where they hold a role in it.** A membership kind says who
   holds which role in which record, and `heldIn` shows only what the
   seat is a member of: `{ roles: ["person"], kinds: ["app"], heldIn:
   { through: "inWorkspace", as: ["owner", "admin"] } }`. Archived or
   removed, a membership gives nothing at once, on every surface:
   `graview-permissions/examples/team-membership.md`.

5. **Until a time, and say what it is.** A test may read the clock:
   `where: [{ field: "revokedAt", empty: true }, { field: "expiresAt", after: "now" }]`
   shows a grant until it runs out or is revoked, and it leaves every
   surface, an open page too, at that instant with nothing written. Name
   the sight, describe it, and keep `notes` for maintainers (never told to
   a model): `examples/time-and-names.md`.

6. **Through another record, by name.** `follows: { relation, seenBy: [names] }`
   counts the record followed only where one of those sights shows it, and
   `reachedFrom: { kind, relation, seenBy? }` shows a record while some
   record of `kind` naming it is seen — support sees an app while its grant
   is live: `examples/through-another-record.md`.
   **By the credential a seat came in on.** The host names it
   (`Principal.credential`, a kind saying `credential: true`):
   `credential: true`, `reachedFrom.credential` and `whileCredential` read
   that one grant, so two chats of one person are two seats:
   `examples/the-credential-a-seat-came-in-on.md`.

7. **A notification is a read too.** "Notify me" (`@graview/core/subscriptions`)
   judges each commit as the subscriber's seat: a change to a record they
   cannot see never matches, a field kept from them is neither said in the
   match nor read by its condition, and a change withheld from them says
   "Someone". Prove it: `matchSubscriptions(store, ops, [sub])`
   for a world with the hidden record answers `[]`
   (`packages/core/tests/unit/a-subscription-is-told-what-its-subscriber-may-see.test.ts`).

8. **What a seat reads beside a record keeps to its sight too.**
   - An id is served wherever its record is, so it is never minted from a
     field some sight keeps from a role: a tip whose title the public may
     not see is `tip:tip-2`, not `tip:secret-merger-plan` — an act, an
     import, and a day of a series changed apart alike. An act of your own
     gets the same from `freshId(name, kind, record?)` when the name quotes
     an argument for such a field, or a field of the record handed third;
     a name it builds from anything else is yours to keep clean.
   - A record withheld whole — its required reference names a kind the
     seat may not see — is refused as one that is not there, whatever the
     grant says, exactly as an id that names nothing.
   - The app's own actor's suggestions say why in words that quote fields;
     a seat whose sight keeps one the basis read is served the suggestion,
     and the change it made, withheld.
   - A sight with `hide` or `fields` shows a kind in part, so even a
     `roles: "*"` one is not total sight for a worker view: the view's own
     acts need a press the host saw.

## Who the seat is

Which record is the person at the screen — the people kind, a profile at a
shared screen, a joining account bound to the person entered for them, and
why only the host's own seat binds — is `graview-permissions/examples/people.md`. A host always
reads through `seenBy` and forwards a change through `answerSeenBy`, never
what a listener is handed. The declaration a seat is handed follows the same sight:
`declarationSeenBy` (`@graview/core/declaration-seen`).
What of the app's past a seat is served, and `Principal.seesPast`, is
`examples/the-past-a-seat-is-served.md`.

What a view keeps for that viewer (`graview.mine`, `graview-view-forms/examples/remember.md`) goes
where the host says, for the viewer it knows, handed to `mount`, `<Embed>` and
`PagesApp` as `viewerState`:

```ts
const viewerState: ViewerState = {
  read: (view) => fetchMine(view),                    // that view's values, by its name
  write: (view, key, value) => keepMine(view, key, value), // { ok: true } or { ok: false, sentence }
};
```

Keep it out of the record store: it is never history, an export or an agent's.
Key it by the viewer and `view` both: every value is that one viewer's and
reaches nobody else. `view` is the view's name, or that and `:apart` (a view
that names acts, where every member sees every record), so take a name of up to
69 characters, a colon among them.

## What a view is told it cannot see

A worker view is handed `props.unseen` where its seat is kept from some of
what it reads, so it says why a part is empty:

```js
const { kinds = [], fields = {} } = graview.props.unseen ?? {};
if (kinds.includes("vendor")) draw("Sign in to see the vendors");
```

`kinds`: the kinds it reads the seat sees none of (no sight for its roles, an
`own` or `via` sight and no id, a module off). `fields`: per kind it sees, the
fields `hide` or `fields` may keep from it, read from the policy. Nothing of
any record is said: no count, no id. A frame, somebody else's code, is handed
`kinds` alone, of those its own `reads` names. Where everything a view reads
is kept, the host draws its `signIn` line (or "Nothing here is shown to you.")
instead of starting it. `graview view check --seats` runs a view as each seat
the policy names and says what each could not see: for the owner's eyes only.

Who made a record reaches a view, worker or frame, as the seat may know it:
`node.$mine` (`true` on what the viewer made, by the judgment `own` reads)
to every seat, and `node.$by` (`{ name }`) only to a seat that sees every
record of the kind, where its Activity names the change that made it. A
seat shown records as its own (`own`, `via`) is told no other maker: no
name, no id (`graview-worker-view`).

## Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js
```

- `sight-unnamed-kind`: a kind no sight names, seen by nobody but the
  system. The field findings are `examples/field-sight.md`'s.
- `act-reads-hidden-kind` (a warning): an act a role may run reads a kind
  that role may not see — its condition, its refusal, a value it sets, or
  what a TypeScript act declares it `reads`. Let the role see the kind,
  keep the act from it, or read only what it sees.
- `unique-beside-a-narrow-sight` (a warning) and
  `unique-within-sight-seen-whole` (a note): `examples/unique-and-sight.md`.
- `sight-binds-the-owner`, `sight-owner-exempt` and
  `sight-skips-a-bound-owner`: whether the owner is held to a sight.
- `membership-*` and `sight-held-in-*`, `membership-self-granted`
  (a warning: a role the sight is for could write its own membership) and
  `membership-kept-by-host` (a warning: the host keeps the membership kind,
  so nothing is held in it): `graview-permissions/examples/team-membership.md`.
- `rule-says-hidden-fact` (a warning): a rule's message says a fact over a
  kind some role told of it may not see in full. A seat's problems are
  judged over what it sees.

**And try it.** The test that matters is a world with the hidden record
and the same world without it: everything the seat reads — its snapshot,
its log, its problems, what Find says, an act's answer — must be the same.
`examples/field-sight.md` shows the comparison in full.

## Worked examples

- `packages/core/tests/unit/an-act-runs-under-its-callers-sight.test.ts` —
  a hidden record, the same comparison for an act's answer
- `packages/core/tests/document/fixtures/gift-exchange.gdd.json` — sights
  via a relation that bind the owner

## What the check cannot see

- Whether a TypeScript act's `describe` reads a hidden field directly: the
  store withholds such an op from the seat as it runs, but the author is
  the one who knows it was meant.
- Whether what a seat may not see is what the people involved expect. That
  is a conversation, not a declaration.
