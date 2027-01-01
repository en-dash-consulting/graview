# graview-linked-records

`graview-linked-records` is one of Graview's 34 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Link a record in one Graview app to a record in another app — a relation whose target is another app's kind or any record in any app, read there as whoever is looking, walked by computed fields and rules, its far changes kept in this app's history — and verify it with graview check and by opening it as a viewer who may not see the other app.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Link a record in another app

A relation usually goes to a kind of the same app. When the thing lives in an app of its own — a purchase scenario that buys a house kept in the house app — the relation goes THERE: its target is `@` + the other app's address + `/` + its kind. Linking picks a record in that app; the other app is never changed. What the far record is, and whether this viewer may see it, is the host's to say, every time, as the viewer.

### Do this

1. **Declare the relation to the other app's kind.** In a document:

```json "scenario": { "fields": { "name": { "type": "string", "required": true }, "budget": { "type": "number", "format": "money" } }, "edges": { "forHouse": { "to": ["@nick/house/house"], "cardinality": "one", "description": "the house this scenario buys" } } } ```

The address is the one an `app-link` field would hold: `@owner/app`, the id the host knows the app by (`@app_kf5eydr9z58jzf/house`), or its https address (`@https://example.com/a/house/house`). Every target names ONE app; mix in a kind of this app, a second app, an `inverse` or `appendOnly`, and the check refuses it in a sentence; one that names this app's own declared `address` is a warning (`address-self`): name the local kind. In TypeScript the link is a field it is kept in: `forHouse: linkedRecordField("@nick/house/house").optional()` (`{ cardinality: "many" }` for several). A host that changes a document by edits sends `{"op": "add-relation", "kind": "scenario", "relation": "forHouse", "to": ["@nick/house/house"], "cardinality": "one"}`, refused by the same finding codes; the studio makes one with its act for linking another app's records.

1. **Let the record's own edit link one.** The link is kept on the record that links, as the far kind and its id — `"house:h1"`, or a list — so the derived `edit-scenario` sets it, undoes it, logs it and hides it from a seat a sight keeps it from, like any field. The faces draw a picker that lists what the host finds there for this viewer; an agent finds the value with `find_linked` and passes it to the edit. A declared act may not `connects` it or set it (`act-linked`).

1. **Walk it by name.** `forHouse.listPrice` reads the far record's field, in a computed field, a view's block or a rule:

```json "computed": { "price": { "expr": "forHouse.listPrice", "label": "Asking price" } }, "rules": { "within-budget": { "over": "scenario", "when": "budget != null", "require": "forHouse.listPrice <= budget" } } ```

It is read AS THE VIEWER: a field they may not see there reads as nothing. A link they may not open, or not read yet, is said, never thrown — the computed value says why it has none, and a rule that would fail without it is "could not be judged" rather than broken. `out('forHouse')` does not walk it (`rule-linked`).

**Walk on inside the other app** with the two-argument walk from the link: `in(person, 'owner')` is what that person owns THERE, `count(in(person, 'owner') | in(person, 'second'))` what they hand over. The relation is the far app's, so the check does not judge its name; the host walks it as the viewer, so a record they may not see there is not reached, and one they may not open reads as nothing. Inside a `where` over linked records the one-argument walk is the member's: `count(people where count(in('owner')) > 0)`. Computed values, rules, view specs and a job's `where` all walk it; a workflow's `where` does not, since no viewer reads it. A walk that cannot be read is said as the link it went through (`people`).

1. **Show it.** A record's page and the scene's record panel draw the far record with its own card — label, describe line, a glance at its fields, its app's name — and `{ "field": "forHouse" }` in a card names it. Pressing it opens it in its own app through the host. A viewer who may not open that app sees "linked record (no access)" and nothing of it.

1. **Read it in a worker view.** Name the relation in the manifest's `reads.edges` as you would one of this app's — `"reads": { "edges": ["person"] }` — and the host hands each linked record beside the view's records: an edge `{ kind: "person", from: <record id>, to: "@nick/org/person:p1" }` and `props.linked[to]`, the record as its app told this viewer (`label`, `describe`, `fields`, `href`, `app`) or `{ denied: true }` / `{ unread: true }` in its place. Read it from a record with `graview.linked(node, "person")` (a list, in the link's order), and say the marker rather than drawing nothing. To be handed only some of its fields, list them under `reads.fields["@nick/org/person"]` (`examples/far-fields-in-a-view.md`). Computed values the view is handed walk the link too (`who = person.name`). A frame view (`registerFrameView`) reads it the same way: its manifest names the relation in `reads.edges`, and its client reads it with `guest.linked(props.node, "person")`.

```js graview.onProps((p) => { const [person] = graview.linked(p.node, "person"); const who = !person ? "no one" : person.denied ? "linked record (no access)" : person.unread ? "…" : person.label; graview.render(graview.html`<p>Leaving: ${who}</p>`); }); ```

1. **Hand the host's reader in.** The host implements `LinkedRecords` and passes it where it passes `resolveApp` (`mount`, `<Embed>`, `GraviewProvider`, `PagesApp`) as `linkedRecords`: `resolve(ref, viewer)` answers `{ address, kind, id, label, describe?, card?, fields, href?, app? }`, `{ denied: true }` or `null`; `find({ address, kinds, query, limit }, viewer)` the records it may link; `open(ref, viewer)`, optional, opens one in place; `walk({ from, direction, relation }, viewer)` the far records one step on, there (left out, a walk reads as nothing). `linkedRecordsOver({ "@nick/house": { store, name, opens, href } })` from `@graview/core/linked` is that host over stores in memory — tests and a host holding both apps use it as is. When the far record changes there, the host calls `recordLinkedChange(store, { ref, fields, writer, app })`, read as `writer`, who wrote the link (`linkWriterOf`): one op per record whose link they wrote, authored by the far app, naming what changed and none of its values, so Activity and the record's history say it. The page's reader (`linkedReads`) is asked again with `forget(ref)`: that record, and every walk that started at it or reached it; then `store.reread()`. A record that newly joins a walk is not one it reached: forget the record it joined too, or `forget()`. Locally, `graview preview` reads the far app through the local hub as its person (register it: `graview serve --hub`, or `graview hub add`); with `--as` or `--roles` the page is someone else, and the far app is not open to it.

1. **Reference any record in any app** — a bookmark, a pin, a "see also" — with `"to": ["@*"]` (`linkedRecordField("@*")`; alone, or `linked-any-alone`). Its value names the record whole, the app's address, the kind and the id: `"@nick/house/house:h1"`, a well-formed address only. It is read, drawn, walked by name and kept in history like any link above; the picker first asks which app's kind, and `find_linked` takes it as `in`.

**A shared app does not point at a personal one.** An app in a repository travels with it; one outside any (the Graverse app in `~/.graview/graverse/`) is this machine's alone. `graview check` reads the local hub's registry and refuses a relation to a personal app's kind (`linked-personal`); `graview serve`, `preview` and the hub refuse a value that links a record of one. A host of its own hands the store `refusesLinkTo({ ref, writer, record, relation })`, which may answer later (applied through `applyChecked` from `@graview/core/linked`; `personalLinkRefusal` from `@graview/core/check`). `linkedAppsOf` says which apps the values link.

1. **Keep and change across apps through the Graverse app.** The hub makes it on the first keep: bookmarks (in collections), saved searches and links, each an `@*` reference. The Graverse page bookmarks a found record, saves a find and runs it again, and links, merges, edits or moves chosen results; an agent has the same tools beside `find_everywhere` (`graverse_kept`, `bookmark_record`, `plan_move`, `apply_plan`, `undo_plan_part`…). A change to several apps is a plan: applied app by app as each app's own acts, each part marked done, failed or pending, resumed from the part that failed, and one app's part taken back alone. A move keeps each record's id, sets the old one aside and repoints what the Graverse kept; the target must already declare the kind. The local hub changes only apps it opened itself with a store of their own.

### Then find out whether it worked

```sh
pnpm build && npx graview check ./app.gdd.json
npx graview describe ./app.gdd.json   # "Linked from other apps" says each relation and how to link one
```

Report **the actual output**. What it catches here: `linked-target`, `linked-mixed`, `linked-apps`, `linked-inverse`, `linked-append-only`, `act-linked`, `rule-linked`, `linked-any-alone`, and, run where the hub's registry is, `linked-personal`. Then open a record that links one as a viewer the host refuses that app, and confirm the page — and a view reading the relation — says "linked record (no access)" and shows nothing of it: not its name, not a value worked out from it, not what a walk reached.

### What the check cannot see

- Whether the other app exists, has that kind, or lets this viewer in: the host answers that, every time, and nothing in the document can.
- Whether a far field the expression names (`listPrice`), or a relation a walk names (`'owner'`), is one the other app has: one it lacks, or hides from this viewer, reads as nothing.
- Whether linking across apps was the right shape at all. If both kinds change together and the same people keep them, one app with a local relation is simpler.

### Only the far fields a view reads

A worker or frame view that lists fields in its manifest's `reads.fields` can list a far kind's fields too, under the kind as the relation names it:

```json
"reads": {
  "edges": ["person"],
  "fields": {
    "departure": ["lastDay", "person"],
    "@nick/org/person": ["name", "label"]
  }
}
```

- Each linked record of that kind is handed in `props.linked` with only the fields listed, whatever else its app would tell this viewer.
- Its `label` is its app's name for it only where the list says `label`, and `describe` only where it says `describe`; otherwise the record is named by its id there (`p1`).
- A computed value that names the record (`leaver = person`) names it the same way, and one that reads its fields (`who = person.name`) is handed only where the list holds each field it reads, judged by the relation it reads through, whatever this kind's own fields are called.
- A record the app's host keeps is listed under its own kind here (`"app": ["name"]`, with `describe` for its line), and named by that kind's own label where that label reads only fields listed; else by its id.
- A far kind listed by no relation in `reads.edges` is refused by the check. Once a view lists any fields, a far kind it lists nothing of is handed by its id alone, and a computed value that reads its fields is left out. A view that lists no fields is handed far records whole.

The relation itself is a field of the record that links: list it (`"departure": ["person"]`) or nothing of it is handed.

*From `examples/far-fields-in-a-view.md`.*

---

Link a record in one Graview app to a record in another app — a relation whose target is another app's kind or any record in any app, read there as whoever is looking, walked by computed fields and rules, its far changes kept in this app's history — and verify it with graview check and by opening it as a viewer who may not see the other app.

The page: https://graview.dev/docs/skills/graview-linked-records.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
