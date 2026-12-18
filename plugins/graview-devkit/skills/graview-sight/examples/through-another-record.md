# A sight read through another record, by name

A workspace is seen by its members while it is open, and by everybody as
a public page. An app follows its workspace — but only as its members
see it, so a visitor to the public page sees none of its apps. Staff see
an app while a live support grant names it. Said in a document:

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

- **`follows` asks EVERY record it names** to be seen; with `seenBy`, seen
  by one of those sights, each judged in full (its roles, its tests, the
  owner's binding). Bare, any sight counts — `graview check` notes
  `follows-inherits-every-sight` where the same roles see that kind more
  than one way.
- **`reachedFrom` asks SOME record** of `kind` whose `relation` names this
  one to be seen, by one of `seenBy` or by any sight. A record set aside
  (archived) reaches nothing; a kind reached from itself is refused
  (`sight-reached-from-self`). It composes with time: the grant runs out,
  and the app leaves every surface at that instant.
- **Names must be there.** A `seenBy` name no sight has
  (`sight-seen-by-unknown`), or a sight of another kind
  (`sight-seen-by-wrong-kind`), counts nothing; a relation the kind lacks
  is `sight-reached-from-no-relation`.
- **Who may make the record that reaches.** A role that may create a
  grant, or link one, may show itself what it names:
  `reached-from-self-granted` warns. Grant those acts to someone else.

Prove it: read the app as staff, revoke the grant (an op on the grant
alone), and read again — the seat's graph, `logSeenBy` and an open page
say it is gone
(`packages/core/tests/unit/support-sees-an-app-only-while-its-grant-is-live.test.ts`).
