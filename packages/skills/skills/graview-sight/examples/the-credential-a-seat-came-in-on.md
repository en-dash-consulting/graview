# A sight read by the credential a seat came in on

A chat is let into a person's apps by a grant. Its seat is its person's
account, so a sight that reads "a live grant" would count any of that
person's grants, and one chat would see what another was granted. The
host says which grant this request came in on, and the sights read that
one alone.

The host hands the principal the record it authenticated the request with:

```ts
const chat: Principal = { kind: "agent", id: account.id, roles: grant.allApps ? ["chat", "chat-all"] : ["chat"], credential: grant.id };
```

Which principal a request is stays the host's; the store only reads the id.
The kind says it is one a request is let in by, and the sights ask of it:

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

- **`credential: true`** shows only the record the seat came in on — its
  own grant, never another grant of the person.
- **`reachedFrom.credential`** counts only that record as what reaches
  one: an app is seen while the chat's own grant names it.
- **`whileCredential: { kind, seenBy? }`** holds a sight only while the
  credential is a record of `kind` the seat sees. A role given for one
  grant (`chat-all`) loses its sight the moment the grant is revoked or
  runs out, on every surface, an open socket too, though no app changed.
- **Fails closed.** A seat that names no credential, names a record of a
  kind that says no `credential`, or one set aside, is shown nothing by
  any of these.
- **The check.** Asking of a kind that is no credential is
  `sight-credential-not-a-credential` (fix: `set-credential`); a policy in
  code naming a kind the app lacks in `credentials` is
  `credential-kind-unknown`; a role such a sight is for that may make or
  change a grant is warned, `credential-self-granted`; so is a
  `whileCredential` held by a sight of the grant that tests none of its
  fields, `credential-sight-never-ends` — with no `seenBy` any sight of
  the kind holds it, so name the live one.
- **Two seats.** Two chats of one person on different grants are cached
  and served apart (`seatKeyOf` says the credential); an op a chat
  writes keeps no credential.

Prove it: two chats of one person, each on its own grant; read both, revoke
one grant, read again — each seat's graph, `logSeenBy` and an open page hold
only what its own grant reaches
(`packages/tools/tests/unit/a-sight-read-through-a-credential-serves-alike-on-every-surface.test.ts`).
