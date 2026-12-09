# An exit interview: seen once it is submitted

A leaver writes about twelve answers, one `answer` record each, saved as
they type, each linked to their `interview`. The owner and the editors see
none of it until the leaver presses Submit once on the interview.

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

- `where: { field, is }` shows a record only while its field holds one of
  the values; `unless: { field, is }` keeps back the ones that do. The
  field is one every kind the sight shows has, and the values are ones it
  can hold: `is: ["true"]` on a boolean is refused.
- `follows` names a relation of the kinds the sight shows: a record is
  seen only while the seat sees the record it links to, archived or not.
  An answer linked to no interview, or taken back, is not shown by it.
  Renaming the relation (or the `where` field) carries the sight with it;
  removing one is refused until the sight changes.
- `mine` names a relation to the people kind: a record is seen only by
  the person it links to.
- `own` keeps the leaver's own interview and answers theirs throughout.
  `owner: "bound"` holds the owner to these sights, though a host shows
  its owners every record.

`graview check` and `add-sight` refuse a `where` or `unless` field the
kinds lack (`sight-field`), a `follows` that is no relation of them to
another kind of this app (`sight-follows-no-relation`), and a `mine` that
is no relation to the people (`sight-mine-misses-people`); each says the
edit that fixes it. A change says each one in words: "An owner or an
editor sees interviews, only those whose submitted is true".

Prove it as the editor before and after Submit, on every surface:
`packages/tools/tests/unit/an-exit-interview-is-seen-once-it-is-submitted.test.ts`.
