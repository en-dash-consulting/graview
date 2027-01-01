---
name: graview-sync
description: Keep a Graview app in step with another system — a graph projected from it as a snapshot, a SyncEngine that sends this app's acts back and holds a field both sides changed, a remote that speaks MCP behind a door on the dev server, and a Google calendar or a Notion database declared as a connection — and verify the first run sends nothing and a conflict is held rather than assuming the two agree.
---

# Keep an app in step with another system

Often the records already live somewhere: a tracker, an analysis, a
calendar. The app is then a projection of them that people act on, and
every act has to reach the system that owns the record — or be refused, in
a sentence, where that system owns it. Storing and serving the app is
`graview-ship`; Todoist, `graview-todoist`.

## Do this

1. **Project the other system as a snapshot.** Write the projection with
   `writeSnapshot(graph)` from `@graview/core/snapshot`: a header line
   (`generatedAt`, records per kind, links per kind, where each kind's
   lines are), then a record per line. `readSnapshot(text, { kinds })`
   parses only those kinds, and `fetchSnapshot(url, { kinds })` fetches only
   their bytes; an old `{ nodes, edges }` file still reads, and `--seed`
   takes either. Open it with `openStore({ seed, storeOptions: { principal:
   rememberedPrincipal() } })` so the page's acts are its reader's.

2. **Sync back with `SyncEngine`** from `@graview/core/sync`:

   ```ts
   const sync = new SyncEngine({ store, remote, applyInbound, conflicts: "report", mapping: { system: "n-dx", resources: [
     { kind: "task", resource: "task", fields: { status: "status" }, version: "lastModified" },
     { kind: "zone", resource: "zone", fields: {}, readonly: true, because: "Sourcevision owns the zones." },
   ] } });
   sync.guard();   // an act on a zone is not offered, and refused, with that sentence
   ```

   `version` links every projected record at the version it was made from,
   so the first run sends nothing. `report` holds a field both sides changed
   and sends neither until `resolve`; `theirs` lands theirs through
   `applyInbound`; `ours` sends ours — `report.resolved` says which it took.
   A refused delete is said once; one made there goes through
   `removeInbound`, or, without it, stays here unsynced (`report.gone`).

3. **A remote that speaks MCP** is `mcpRemote({ call, pull, push })`:
   `call` is `mcpClient({ url, allow })` in Node, or `doorClient()` in a
   page behind `mcpDoor({ call, allow, admit: fromThisApp })` on the dev
   server (`fromThisApp`, `openDoors` from `@graview/ship/dev`) — the door
   holds the token, takes only JSON from its own origin on this machine
   (`hosts` names others), from the page opened at the address the dev
   server printed, and only the allowed tools. It knows no seat: never put it
   where sight is a boundary.

4. **Declare a connection when the other system is one Graview knows.**
   A document's `connections.<name>` names its `system`, the `kind` it
   keeps, how fields map, `direction` (`"read"` refuses acts on the kind;
   `"both"`), `conflicts`, `every` and `paused`. `serve` and `preview` run
   it, the cursor in `connections.json` beside the data; `--no-sync` leaves
   it off. A host calls `runConnections({ app, store, state, token,
   onReport })`: each pass's reports, whole; `firstPass`. `stop()` keeps
   what was kept as Busy held; `dispose()` lets go, once the store closes or
   after `stop()` a new `runConnections` over it has started. Each system has its
   own page: a Google calendar is `examples/google-calendar.md`, a Notion
   database `examples/notion.md`, a Todoist project the `graview-todoist` skill.

   What a change there lands through, credited to the system: a page or
   event made there becomes a record through `add-<kind>`, or else the
   first act that creates the kind with no `on` and requires only mapped
   fields — never one that logs it on another record. When none fits,
   `connection-creates` says so in the person's words ("Blocks need a
   Type, and Google events don't have one.") with `fixes` a host offers as
   buttons — a default, the field left blank, an event part mapped, another
   kind, a kind made for events — each with its edits (`set-default`,
   `set-required`, `set-connection`, `add-kind`) where one can be written,
   and the framework's sentence as `details`. A change lands through the
   derived `edit-<kind>`, which writes every mapped field even where a named
   step (a status moved along) writes it too, so declare no `edit-<kind>` of
   your own unless it writes them all (`connection-edit`). One this store
   refuses (a blank row) is said once, kept as `skipped`, and tried again
   when it changes there.

5. **A kind your own server keeps** — records in your Postgres, Stripe or
   GitHub, never copied in: say `"host": "<collection>"` on the kind, and
   `"host": "<act>"` with `"by": ["person"]` (or `"agent"`) on each act that
   changes one; nothing else does. Only a declaration your server marks may
   say it: in its code, `export const system = systemDeclaration({ manifest,
   hashes: [declarationHash(appJson)], app: "<your id for the app>" })` from
   `@graview/core/host`, the manifest naming each collection's fields,
   relations and acts; compile with `compileDocument(raw, { system, app })`
   (another `app` is `system-declaration-for-another-app`). Check it
   with `npx graview check --document app.json --system server/mark.ts`:
   without the mark every `host` is `host-kind-not-system`, and a file
   changed since it was marked is `system-declaration-changed`. A rule, a
   computed value, a workflow, a connection, a visitor's form or a sight
   that follows a link into it is refused (`host-kind-*`). Serve it with
   `createStoreHandler({ ..., kindHost })`, your `KindHost` answering
   `read`, `find` and `act` as the seat it is handed; call
   `handler.hostChanged({ kind, ids? })` when your records change.
   A kind the app keeps may link one of yours, `"edges": { "app": { "to":
   ["app"] } }`: the record keeps only the far id (`app:a1`), linked only
   where your `read` answers it for the seat linking it (one sentence
   refuses another seat's record and one that never was), and a page reads
   it from that seat's own records, past its first 500 too. An agent on
   your server reads one with `find_linked` once its runtime is handed
   `hostLinks: (seat) => hostLinksAsSeat(binding, store, seat)`. Your kind linking the app's
   (`host-kind-points-at-stored`), a relation to both (`host-kind-mixed`),
   and a rule or a sight that reads the link stay refused.

## Then find out whether it worked

```sh
npx graview check --document app.json
```

`graview check` judges a connection before anything is sent: a kind or a
field it does not have (`connection-kind`, `connection-field`), an act an
inbound record cannot land through (`connection-creates`), and an
`edit-<kind>` of your own that leaves a mapped field unwritten
(`connection-edit`); each system's skill names the rest. Report what it
said; a host's line says why it could not reach the other side
(`report.problem`).

Then run the engine against a scripted remote in a test: the first run
after a projection sends nothing; a field changed on both sides is in the
report and sent by neither until `resolve`; an act on a read-only kind is
not offered and is refused with its `because`. A declared connection is
proven against its system's scripted remote (`scriptedNotion()`,
`scriptedTodoist()`), as its skill says.

## What the check cannot see

- Whether the mapping is the right one: a field mapped to the wrong field
  on the far side syncs faithfully and wrongly. Change one record on each
  side by hand and read both.
- Whether `theirs` or `ours` is the policy the people on both sides would
  choose. `report` is the one that asks them.
- Whether the door's `allow` is narrow enough. It is the token's reach on
  this machine; name the tools the sync calls and no others.
