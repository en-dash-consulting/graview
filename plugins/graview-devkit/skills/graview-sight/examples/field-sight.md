# Hide a field, not only a record

A sight says which records a role sees (`graview-sight`). Often the record
is fine to show and one of its fields is not: a roster everybody reads,
with phone numbers only the coach may. Say it on the same sight, and the
store keeps the field out of everything the seat is served.

## Do this

1. **Say which fields.** A roster where parents see every player's name
   and not their phone number:

   ```ts
   sees: [
     { roles: ["coach"], kinds: ["player"] },
     { roles: ["parent"], kinds: ["player"], hide: ["phone", "medical"] },
     { roles: ["parent"], kinds: ["player"], own: true }, // their own child, whole
   ]
   ```

   `hide` keeps those fields; `fields: ["name"]` is an allow list, so a
   field added tomorrow is kept until a sight shows it.

2. **Remember sights add up.** A field is shown when any sight that shows
   the seat the record shows it, so the `own` sight gives a parent their
   own child's phone back, and a person with two roles sees what either
   shows.

3. **Know what "kept" covers.** A kept field is not in anything the seat
   is served — the record, the log (an op that wrote it, or whose sentence
   read it, is withheld), a search, a name, a form, an import — and the
   seat may not write it: the act is refused as one given an argument it
   does not take, whatever the field held. A computed field and a rule are
   worked out over what the seat is served, so to a parent a phone it may
   not see reads as none. An agent's tool for an act lists no argument
   writing a field the seat never sees.

   A field every record needs may be kept too: a public directory that
   shows visitors a workspace's name and slug and never its billing
   contact (`fields: ["name", "slug"]`). The record is served without it,
   and a page holds it so. An act that cannot run without that field is
   offered to that seat nowhere — no form, no action, no agent's tool.

4. **Load the judge where the store is.** Field sight is
   `@graview/core/field-sight`: `@graview/ship`'s server entry loads it. A
   page that holds the whole store (`openStore` from
   `@graview/ship/browser`, or a `Store` of its own) imports it once —
   `import "@graview/core/field-sight";`, as `apps/gauntlet/src/main.tsx`
   does — and so does a host that serves seats without `@graview/ship`.
   Without it a sight with `hide` or `fields` shows nothing: the store
   keeps the record rather than serve a field it cannot judge — a maker's
   own record too, so `{ roles: "*", kinds: ["ticket"], own: true, hide:
   ["triage"] }` that shows a sender nothing means the import is missing;
   loaded, it shows them their ticket without `triage`. A page
   `openRemote` opened needs nothing: its host judged what it was sent,
   and that store alone is trusted — a whole store on the same page still
   needs the import.

5. **Edit it as a document.** `add-sight` and `remove-sight` take `hide`
   and `fields` like any other key; a field none of the sight's kinds has
   is refused (`sight-field`).

6. **Mind what is read beside the record.** An id minted from a kept
   field, a suggestion quoting one, a worker view's press on a kind shown
   in part: each keeps to the sight too (`graview-sight`).

## Worked examples

- `packages/core/tests/unit/a-sight-can-hide-a-field.test.ts` and
  `packages/core/tests/support/hidden-phones.ts` — the roster, world with
  and without a phone number, every read compared

## Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js
```

- `sight-names-an-unknown-field` (an error): a `hide` or `fields` naming a
  field none of the sight's kinds has — it keeps or shows nothing.
- `sight-hides-a-required-field-an-act-needs` (an error): a role may run
  an act that must set a field every record needs and no sight shows that
  role — it makes such a record, or cannot run without writing the field —
  so the act is refused every time. Show the field, take the act from the
  role, or make the field optional. A kept required field by itself is
  fine: the record is served without it.
- `sight-hides-a-labeled-field` (a warning): a kind's label or description
  reads a field some role may not see; that role is told the name worked
  out without it.

**And try it.** The test that matters is a world with the hidden value and
the same world with another, or none — everything the seat reads must be
the same:

```ts
const told = (store: Store<AnySchema>) => JSON.stringify({
  snapshot: store.seenBy(parent).snapshot(),
  log: store.seenBy(parent).log.all(),
  problems: store.seenBy(parent).violations(),
  found: search(store, "555", { principal: parent }).hits,
});
expect(told(world("555 0101"))).toBe(told(world(undefined)));
```

If the two differ, the field leaked somewhere the seat reads; the key that
differs says where.

## What the check cannot see

- Whether a TypeScript act's `describe` reads a hidden field directly: the
  store withholds such an op from the seat as it runs, but the author is
  the one who knows it was meant.
- Whether the fields kept are the ones the people involved expect kept.
  Ask them, then open the app as each role and look.
