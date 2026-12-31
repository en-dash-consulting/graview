# Only the far fields a view reads

A worker or frame view that lists fields in its manifest's `reads.fields`
can list a far kind's fields too, under the kind as the relation names it:

```json
"reads": {
  "edges": ["person"],
  "fields": {
    "departure": ["lastDay", "person"],
    "@nick/org/person": ["name", "label"]
  }
}
```

- Each linked record of that kind is handed in `props.linked` with only the
  fields listed, whatever else its app would tell this viewer.
- Its `label` is its app's name for it only where the list says `label`,
  and `describe` only where it says `describe`; otherwise the record is
  named by its id there (`p1`).
- A computed value that names the record (`leaver = person`) names it the
  same way, and one that reads its fields (`who = person.name`) is handed
  only where the list holds each field it reads, judged by the relation it
  reads through, whatever this kind's own fields are called.
- A record the app's host keeps is listed under its own kind here
  (`"app": ["name"]`, with `describe` for its line), and named by that
  kind's own label where that label reads only fields listed; else by its id.
- A far kind listed by no relation in `reads.edges` is refused by the
  check. Once a view lists any fields, a far kind it lists nothing of is
  handed by its id alone, and a computed value that reads its fields is
  left out. A view that lists no fields is handed far records whole.

The relation itself is a field of the record that links: list it
(`"departure": ["person"]`) or nothing of it is handed.
