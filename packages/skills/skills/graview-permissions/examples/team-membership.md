# A role held in one record: workspaces and their members

A person is an owner of one workspace and a plain member of the next. An
app-wide role (`owner`, `editor`) cannot say that: it is one answer for
the whole app. A **membership** can. A joining kind says it is one, and a
sight or a grant asks for it with `heldIn`.

```json
"kinds": {
  "account": { "people": true, "fields": { "name": { "type": "string", "required": true } } },
  "workspace": { "fields": { "name": { "type": "string", "required": true } } },
  "workspace-member": {
    "membership": { "of": "memberWorkspace", "person": "memberAccount", "role": "role" },
    "fields": { "role": { "type": "enum", "options": ["owner", "admin", "member"], "required": true } },
    "edges": {
      "memberWorkspace": { "to": ["workspace"], "cardinality": "one" },
      "memberAccount": { "to": ["account"], "cardinality": "one" }
    }
  },
  "workspace-invitation": {
    "fields": { "email": { "type": "string", "required": true } },
    "edges": { "invitedToWorkspace": { "to": ["workspace"], "cardinality": "one" } }
  }
},
"roles": ["person", "staff"],
"policy": {
  "grants": [
    { "roles": ["staff"], "mutations": "*" },
    { "roles": ["person"], "mutations": ["remove-workspace-invitation"], "kinds": ["workspace-invitation"],
      "heldIn": { "through": "invitedToWorkspace", "as": ["owner", "admin"] } }
  ],
  "sees": [
    { "roles": ["staff"], "kinds": ["account", "workspace", "workspace-member", "workspace-invitation"] },
    { "roles": ["person"], "kinds": ["account"], "own": true },
    { "roles": ["person"], "kinds": ["workspace"], "heldIn": {} },
    { "roles": ["person"], "kinds": ["workspace-member"], "heldIn": { "through": "memberWorkspace" } },
    { "roles": ["person"], "kinds": ["workspace-invitation"], "heldIn": { "through": "invitedToWorkspace", "as": ["owner", "admin"] } }
  ]
}
```

- `membership: { of, person, role }`: `of` is a relation of one to the
  record a role is held in, `person` a relation of one to the people, and
  `role` the field holding the role (left out, every membership is a
  plain member).
- `heldIn: {}` judges the record itself; `through` judges the one record
  its relation names (one hop, never two); `as` names the roles that
  count, all of them when left out; `by` names the membership kind where
  two could judge the same record.
- A membership counts while it and its person are live: archived or
  removed, it gives nothing, and every surface (the graph, Find, counts, the served log, an
  open page, an agent's tools) narrows at the commit that took it away.
- A grant with `heldIn` is judged on the record the act is on, on a
  merge's `into`, and on a record it would move the subject to through
  `through`, so the actions strip offers it only there. TypeScript apps say the same with
  `policy.memberships: [{ kind, of, person, role }]`.
- A page store judges by what it is served: serve the seat its own
  memberships (here, `workspace-member` through `memberWorkspace`) or it
  draws less than the server allows, never more.

A host reads the roles a seat holds in a record with `rolesHeld(store,
principal, recordId)` from `@graview/core/seat` (`["owner"]`, and nothing
for a record the seat does not see), to label a seat or compare with its
own control plane. A page served no memberships still judges by them: the
host says the roles held (`heldServedTo`) and the page reads them.

**Who keeps the members.** Give the act that makes, edits, brings back,
merges or reconnects a membership — from either end — to a role the sight
is not for (here `staff`), or anyone could name themselves:
`membership-self-granted` (a warning) names the act. Keep the membership
kind in the app: one the host keeps holds nothing (`membership-kept-by-host`). `graview check` also says `membership-of-not-one`,
`membership-person-misses-people`, `membership-role-not-a-field`,
`membership-ambiguous`, and for a sight or a grant
`sight-held-in-no-membership`, `sight-held-in-unknown-role`,
`sight-held-in-two-hops` and their `grant-held-in-*` twins, each with the
edit that fixes it (`set-membership`, `add-sight`, `add-grant`).

Worked: `packages/core/tests/support/workspaces.ts` and the tests that
import it.
