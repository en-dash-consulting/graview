# graview-permissions

`graview-permissions` is one of Graview's 34 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Declare who may do what in a Graview app once, and who its people are (the people kind, users and invitations, a shared screen), so the store enforces it, the actions strip narrows and an agent seat narrows with it — verified by graview check and by trying it.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Declare who may do what

Permission is another input to a derivation the framework already does. What can be done is already DERIVED from the schema and the invariants, so adding a principal and some grants narrows the interface and the agent surface at the same time, from one declaration.

Two things must not be got wrong, and they are the reason to follow this rather than improvise.

**Enforcement belongs at the STORE.** The tool runtime calls the same mutations a person does, so a check inside a React component is not a permission system, it is a suggestion — and the agent seat is the bypass.

**An action you may not take should SAY SO rather than vanish.** Hiding it teaches people the software is broken: they watched a colleague do this yesterday and now the button is gone.

### Do this

1. **Write the policy where the checker can read it.** In your domain layer, not your UI:

```ts export const policy: Policy = { roles: ["coach", "analyst", "player"], grants: [ { roles: ["coach"], mutations: "*" }, // Every act but these: the head coach alone picks and drops players. { roles: ["assistant"], mutations: "*", except: ["pick-player", "drop-player"] }, { roles: ["head"], mutations: ["pick-player", "drop-player"] }, { roles: ["analyst"], mutations: ["plan-drill", "cut-drill", "design-drill"] }, // The line can be drawn by SUBJECT KIND on the same mutation: an // analyst may rename a drill and not a position, because a position's // name is part of the formation and the formation is selection. { roles: ["analyst"], mutations: ["rename"], kinds: ["drill", "session"] }, { roles: ["player"], mutations: ["end-unavailability", "explain"] }, ], }; ```

1. **Hand it to both `defineApp` and the `Store`.** `defineApp` is what `graview check` reads; the `Store` is what enforces.

The derived acts ride your grants rather than needing their own line: `edit-<kind>` is permitted to whoever may change or make the kind, and `remove-<kind>`, `archive-<kind>`, `unarchive-<kind>` and `merge-<kind>` to whoever may make it — but only over the records that seat made. To take out anybody's, name the act in the grant or say `*`. A grant to every role (`roles: "*"`) is a door, not a key: riding only it, even the edit reaches just the seat's own records, so "anybody may join" lets each person change or remove their own record, never everybody's. It reaches the app's members; people who came by its link, signed in or not, run its acts only where it says `visitors: true` — a visitor signed out as the one visitor the host names, owning only what they made (`graview check`: `everyone-grant-visitors-unsaid`). An app with no policy lets its members do everything and its link visitors only read; `{ roles: "*", mutations: "*", visitors: true }` lets them act (`no-policy-visitors-read`). A relation's derived `connect-<kind>-<relation>` and `disconnect-<kind>-<relation>` ride the edit's reading, on the kind the relation leaves. A refusal names who could, so a seat told no learns what it lacks rather than concluding the capability is missing. A grant's `except` keeps the acts it names from that grant alone — the role still runs one another grant gives it — and a derived act it names (`remove-player`) does not ride the acts the grant still gives; name each one (`edit-player` is not `add-player`). The checker refuses an act it does not declare (`grant-except-unknown-act`).

1. **Give the provider a principal.** `<GraviewProvider principal={{ kind: "human", id: me.id, roles: me.roles }}>`. The interface reads it to decide what to OFFER; the store decides what to allow; the log attributes to it. Three readings of one object, which is why they cannot drift.

1. **Do not filter anything yourself.** The narrowing happens once, in `deriveAffordances`. A provider written tomorrow inherits it.

1. **Remember the absence of a policy lets members do everything** (link visitors only read). That keeps permission opt-in rather than a tax every app pays before it has decided it has users.

1. **The derived edits ride your grants.** `edit-<kind>` — the act the framework derives for fields nobody writes — is permitted to whoever may already run an act that writes a field of that kind or creates one, on that kind. An analyst who may `resize-drill` may change a drill's other fields; a player who may not, may not. Nothing to add to the policy; a grant may still name `edit-drill` outright, and `*` reaches it. When no role may write or create a kind at all, `graview check` says so per field (`field-without-writer`): grant an act, or mark the field `fixed`.

1. **Put the people in the graph.** Which kind is the people, `$me`, a sight `via` a person's own links, an own-end grant, the installation's users and invitations, and binding a joining account are `examples/people.md`. A role held in one record — an owner of this workspace, a member of that one — is a membership kind and `heldIn`: `examples/team-membership.md`.

1. **Say who sees what, for every kind — and which fields.** `sees` keeps records (and, with `hide` or `fields`, some of their fields) from seats the way grants keep acts. It is a job of its own: the `graview-sight` skill. A place or a view says `roles` to be drawn for those alone. A policy edit handed the host's views names each view that loses an act or a kind, and is refused while a lens or view names a role it drops; the checker handed them names a view refused.

1. **Open one act to people with no account.** An RSVP or a sign-up is a grant to a `visitor` role the host mints per answer, a sight that never names it, and `forms.<name>` saying the act: the `graview-visitor-forms` skill.

1. **Let a role propose what it may not run.** `{ roles: ["helper"], mutations: [], propose: ["close-task"] }`: the act's form reads "Propose", an agent acting for them gets `propose_changes`, and the change waits in the Suggested tray as "Proposed by Ada" until a seat that may run it accepts it, as themselves (lineage `proposedBy`), or declines it. Reviewing is running: no grant of its own.

1. **Say when an act may run.** A grant says who; a document act's `allowedWhen` says when, and its `refusal` why not, in the rule language: `graview-node-kind/examples/acts.md`.

### Worked examples

- `packages/core/tests/unit/permissions.test.ts` — grants by role, by mutation and by subject kind, and the refusal that names who could
- `packages/tools/tests/unit/affordances.test.ts` — a guarded store: what a principal is offered, what is withheld and said, and how the agent seat narrows with it

### Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js
```

The checker reports `mutation-unreachable-by-any-role` (declared and unreachable), `role-may-do-nothing` (a role that can neither run a mutation nor see a kind; a viewer that only reads is not reported, since reading is the point of it), `grant-unknown-mutation` and `grant-unknown-kind`. All four are silent at runtime and obvious at build time, and the person who finds them otherwise is the person standing in front of a button they cannot press. Report the output. The people have theirs (`people-ambiguous`, `people-unsaid`, …): `examples/people.md`.

What a sight keeps, and the checks that say so (`act-reads-hidden-kind`, `rule-says-hidden-fact`, the `sight-*` codes), are `graview-sight`'s.

**And try it.** Two tests that matter more than the check:

```ts
it("refuses at the store, where nothing can go around it", () => {
  expect(() => store.apply(call, { author: player })).toThrow(PermissionDeniedError);
  expect(store.log.length).toBe(0);
});

it("narrows the agent seat from the same policy", () => {
  const seat = createToolRuntime(store, { author: { kind: "agent", roles: ["player"] } });
  expect(seat.definitions.map((t) => t.name)).not.toContain("select-player");
});
```

Undo is a change and is judged like one: what you may undo is what you may have done. If you have a custom undo path, check it goes through `store.undo`.

### What the check cannot see

- Whether the roles match how the organization actually works. That is a conversation, not a declaration.
- Whether a withheld action's message helps. It names the roles that could; whether that is useful depends on whether a person knows who holds them.
- Whether the principal is who they say they are. Graview authorizes; it does not authenticate. Wire that to your own identity provider and pass the result in as the principal.

### Say who the people are

A role says what a seat may do (`graview-permissions`); a sight what it may see (`graview-sight`). Neither says WHICH record is the person at the screen. Once the app says that, "my match", "my vote", "assign it to me" and "what I made" are declarations, not code — and the store, every face and an agent's tools read them from one place.

#### Do this

1. **Say which kind is the people.** `people: true` on one kind (a document's `"people": true`; the installation's `user` says it): a record of it whose id is a principal's id IS that person. Then: - `{ roles: ["participant"], kinds: ["match"], via: "givenBy" }` shows a seat a match only where `givenBy` joins it to their own record — each Secret Santa giver sees their match, not the one they receive in (`own` would show both). - `{ mutations: ["take-back"], ownEnd: true }` holds a connect or sever to the seat's own end of the link: a voter takes back their own vote. Every link the act touches is held, so a connect on a relation of one that would replace somebody else's is refused. - A document act's `"to": "$me"` (or `"set": { "champion": "$me" }`) is the acting person's record — the tool stops asking who, a seat with no record is refused with a sentence, and only that person can undo it. - A document says each by a named edit, previewed in words: `set-people` (`kind`, `people`), `add-grant` / `remove-grant`, `add-sight` / `remove-sight` (a removal names it by roles and acts or kinds).

1. **Put the installation in the graph.** Who may use the app, who has been asked to, and what each holds are nodes and acts, not a second app:

```ts const installation = declareInstallation({ roles: ["coach", "analyst", "player"], admin: "coach" }); createSchema([...yours, ...installation.kinds]); // user, invitation — typed, so // an edge may say to: ["user"] mutations: [...yours, ...installation.mutations]; // invite, welcome, remove-user, grant, revoke, revoke-invitation modules: installation.modules; // drawn only for those who administer it policy: installation.withPolicy(policy); // the admin's grants, and "you, on yours" for a profile ```

The coach sees "Show the installation" in the one menu on the app bar and the people and invitations rise as ordinary districts; nobody else ever sees them. A person's record page is their profile, and the derived `edit-user` is theirs alone through a `self: true` grant. Register `reachLens` over the people with a title and the policy is a picture: roles down the side, acts across the top, a mark where the store would say yes. Chapter 14 of `apps/seedbed` is the worked example.

**Pointing at a person?** `declareInstallation({ …, required: true })`. An edge into a module the app can turn off earns a `module-edge-leak` warning, and for people the only answer is "it is never off" — an installation without people is a household of one, not a disabled module. Say it once and the checker stops asking.

1. **Several people at one sign-in.** A host says who is at a shared screen on the seat: `principal: { ..., profile: { id: "prf_mia", name: "Mia" } }` (an id of letters, digits, `_` and `-`). `$me`, a sight `via` the people or `own`, and a view's `props.me` then read Mia's person, a record of the people kind made on her first act, its id `<account>~prf_mia`, so it can only ever be that account's. It is a name, not a seat: the roles, grants and `seatOf` stay the account's, and everything the account could reach it still reaches. History says "Mia (Nick)". Without a profile, nothing changes. A person removed stays removed, and a kind that requires more than a name has none for a profile (`people-unmakeable`): `$me` then refuses, and the act is not offered. The seat headers carry it only where a host trusts them; otherwise it is the host's `seatOf`.

1. **Bind a joining account to the person entered for them.** An organizer enters Bud before he joins; when his account accepts, the host binds it rather than making a second Bud: `bindPerson(store, joining, "person:bud", { author })` (`@graview/core/binding`, on no page); `$me`, `own` and `self` then read that record. `unbindPerson` ends one; `rebindPerson` moves it, acts and links, to the right one; `mergePerson` folds a joiner's own record into it. Only the host's own seat binds: `hostSeat()` makes it, and its mark is lost in JSON or RPC, so a host calls `hostSeat()` on its own side of the wire, never on what a caller sent. No grant binds (`grant-gives-binding`). A seat sees its own binding, the host all; others read its acts, ended or not, as the record's. A host always reads through `seenBy` and forwards a change through `answerSeenBy`, never what a listener is handed.

#### Worked examples

- `packages/core/tests/document/fixtures/secret-santa.gdd.json` and `idea-board.gdd.json` — a sight via a relation, `$me` and an own-end grant
- `packages/core/tests/unit/a-member-is-bound-to-their-person.test.ts` — binding, moving and merging a person
- Chapter 14 of `apps/seedbed` — the installation and its reach lens

#### Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js
npx graview check --document app.json   # a document
```

Report the output. What it catches here:

- `people-ambiguous` — two kinds say they are the people
- `people-unsaid` — a `via`, an `ownEnd` or a `$me` and no people kind
- `people-unmakeable` — a people kind that requires more than a name, so a profile has no record
- `sight-via-misses-people` — a relation that never reaches them
- `grant-own-end-without-link` — an own-end grant on an act that links nothing
- `grant-gives-binding` — a grant that tries to bind
- `module-edge-leak` — an edge into the installation while it may be off

**And act as each person.** Two seats with records of their own: each is shown their own match and not the other's, each takes back only their own vote, and an act with `$me` run by a seat with no record is refused with a sentence. Bind, then move, a person, and read the record's acts back.

#### What the check cannot see

- Whether the record a host binds is the right person. That is the host's judgment, made once, and `rebindPerson` is how it is put right.
- Whether a shared screen's profiles are who they say they are. A profile is a name the host trusts, not a sign-in.

*From `examples/people.md`.*

### A role held in one record: workspaces and their members

A person is an owner of one workspace and a plain member of the next. An app-wide role (`owner`, `editor`) cannot say that: it is one answer for the whole app. A **membership** can. A joining kind says it is one, and a sight or a grant asks for it with `heldIn`.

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

- `membership: { of, person, role }`: `of` is a relation of one to the record a role is held in, `person` a relation of one to the people, and `role` the field holding the role (left out, every membership is a plain member).
- `heldIn: {}` judges the record itself; `through` judges the one record its relation names (one hop, never two); `as` names the roles that count, all of them when left out; `by` names the membership kind where two could judge the same record.
- A membership counts while it and its person are live: archived or removed, it gives nothing, and every surface (the graph, Find, counts, the served log, an open page, an agent's tools) narrows at the commit that took it away.
- A grant with `heldIn` is judged on the record the act is on, on a merge's `into`, and on a record it would move the subject to through `through`, so the actions strip offers it only there. TypeScript apps say the same with `policy.memberships: [{ kind, of, person, role }]`.
- A page store judges by what it is served: serve the seat its own memberships (here, `workspace-member` through `memberWorkspace`) or it draws less than the server allows, never more.

A host reads the roles a seat holds in a record with `rolesHeld(store, principal, recordId)` from `@graview/core/seat` (`["owner"]`, and nothing for a record the seat does not see), to label a seat or compare with its own control plane. A page served no memberships still judges by them: the host says the roles held (`heldServedTo`) and the page reads them.

**Who keeps the members.** Give the act that makes, edits, brings back, merges or reconnects a membership — from either end — to a role the sight is not for (here `staff`), or anyone could name themselves: `membership-self-granted` (a warning) names the act. Keep the membership kind in the app: one the host keeps holds nothing (`membership-kept-by-host`). `graview check` also says `membership-of-not-one`, `membership-person-misses-people`, `membership-role-not-a-field`, `membership-ambiguous`, and for a sight or a grant `sight-held-in-no-membership`, `sight-held-in-unknown-role`, `sight-held-in-two-hops` and their `grant-held-in-*` twins, each with the edit that fixes it (`set-membership`, `add-sight`, `add-grant`).

Worked: `packages/core/tests/support/workspaces.ts` and the tests that import it.

*From `examples/team-membership.md`.*

---

Declare who may do what in a Graview app once, and who its people are (the people kind, users and invitations, a shared screen), so the store enforces it, the actions strip narrows and an agent seat narrows with it — verified by graview check and by trying it.

The page: https://graview.dev/docs/skills/graview-permissions.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
