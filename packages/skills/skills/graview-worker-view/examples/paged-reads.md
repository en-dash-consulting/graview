# Reading a kind a page at a time

A worker view (`graview-worker-view`) is handed every record of the kinds
its manifest reads in `props.nodes`. On a large app that is too many to
walk on every push, and an app served through its storage port hands a
page a window at a time: at most **200 records a page**. Read a kind in
pages, and a view draws the same on both.

```js
let asked = 0;
graview.onProps(async () => {
  const mine = ++asked;
  const building = await graview.kind("feature", { where: { stage: "building" }, order: "-updatedAt", page: 50 });
  const shipped = await graview.count("feature", { where: { stage: "shipped" } });
  if (mine !== asked) return; // a later push asked again: draw what it read
  graview.render(graview.html`<main>
    <h2>Building (${building.total.count})</h2>
    <ol>${building.nodes.map((one) => graview.html`<li data-key=${one.id}><a data-record=${one.id}>${one.label}</a></li>`)}</ol>
    ${building.cut ? graview.html`<p>The first ${building.nodes.length} of ${building.total.count}.</p>` : ""}
    <p>${shipped.exact ? "" : "At least "}${shipped.count} shipped</p>
  </main>`);
});
```

- **`graview.kind(kind, { where, order, page, after })`** answers a page:
  `nodes`, the `edges` of `reads.edges` from or to them, `total` (how many
  the ask reaches; `exact: false` is "at least"), `cut` (more are left),
  `asOf`, and `more`, the cursor for the next page. Ask for it with the
  same kind, `where`, `order` and `page`, and `after: page.more`. No
  record is handed twice along one chain of cursors, and one that did not
  change is never skipped; `moved` says the app changed since the cursor
  was handed. `where` takes at most 200 values a key.
- **`graview.count(kind, { where })`** answers `{ count, exact, asOf }`.
- **`where`** narrows by a field's value (`{ stage: "building" }`), any
  of several (`{ stage: ["idea", "building"] }`), or a relation by the id
  of the record it links to (`{ release: "release:0-4" }`). Every key holds
  at once. **`order`** is a field's name, `-name` the other way, or a list
  of them; unsaid, the order the records were added in. **`page`** is at most 200, and 200
  when unsaid.
- **Only what the seat sees.** Every page and every count is read as the
  person looking is served the app: a record their sight hides is never
  handed or counted, a field kept from them matches nothing, and a kind
  kept from them is answered as none, the same as a kind the app does not
  have.
- **Only what the manifest reads.** The kind must be the view's own or one
  in `reads.kinds`; anything else rejects with the sentence saying why, as
  does a field or relation the kind does not have, or a cursor handed for
  another ask or another person.
- **Only the fields it lists.** `reads: { kinds: ["offer"], fields: {
  offer: ["label", "stage"] } }` hands each offer with its id, its kind,
  its name and those two fields, here and in the props, its name worked
  out from the fields it lists alone (list what the kind's label reads to
  be handed the name its pages say): a computed value
  or who made it (`createdAt`, `updatedBy`) is a field to list too, and a
  computed value is handed only with the fields it is worked out from
  listed as well; where an act's sentence read a record it lists some
  fields of, the view is told the act's title. A
  `where` or an `order` on any other field is refused, as is a field the
  host would fill (`data-prefill`) or a file it would hand. A kind it
  lists nothing for is handed as before. The manifest's check names a
  kind it lists and is not handed, and a field the kind does not have.
- **Read again on each push.** A change to a kind the view reads pushes it
  again; read in `onProps`, and what it draws stays current.
- A headless run (`graview check`) answers from what the props hold, a
  page at a time, and refuses nothing.

A React view reads the same with `useKind`, `useCount` and `useRecord`
from `@graview/react/windowed`: `useKind` answers `{ records, count, more,
loading, next() }`.
