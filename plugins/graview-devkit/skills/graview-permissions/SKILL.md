---
name: graview-permissions
description: Declare who may do what in a Graview app once, and who its people are (the people kind, users and invitations, a shared screen), so the store enforces it, the actions strip narrows and an agent seat narrows with it — verified by graview check and by trying it.
---

# Declare who may do what

Permission is another input to a derivation the framework already does. What
can be done is already DERIVED from the schema and the invariants, so adding a
principal and some grants narrows the interface and the agent surface at the
same time, from one declaration.

Two things must not be got wrong, and they are the reason to follow this rather
than improvise.

**Enforcement belongs at the STORE.** The tool runtime calls the same mutations
a person does, so a check inside a React component is not a permission system,
it is a suggestion — and the agent seat is the bypass.

**An action you may not take should SAY SO rather than vanish.** Hiding it
teaches people the software is broken: they watched a colleague do this
yesterday and now the button is gone.

## Do this

1. **Write the policy where the checker can read it.** In your domain layer,
   not your UI:

   ```ts
   export const policy: Policy = {
     roles: ["coach", "analyst", "player"],
     grants: [
       { roles: ["coach"], mutations: "*" },
       // Every act but these: the head coach alone picks and drops players.
       { roles: ["assistant"], mutations: "*", except: ["pick-player", "drop-player"] },
       { roles: ["head"], mutations: ["pick-player", "drop-player"] },
       { roles: ["analyst"], mutations: ["plan-drill", "cut-drill", "design-drill"] },
       // The line can be drawn by SUBJECT KIND on the same mutation: an
       // analyst may rename a drill and not a position, because a position's
       // name is part of the formation and the formation is selection.
       { roles: ["analyst"], mutations: ["rename"], kinds: ["drill", "session"] },
       { roles: ["player"], mutations: ["end-unavailability", "explain"] },
     ],
   };
   ```

2. **Hand it to both `defineApp` and the `Store`.** `defineApp` is what
   `graview check` reads; the `Store` is what enforces.

   The derived acts ride your grants rather than needing their own line:
   `edit-<kind>` is permitted to whoever may change or make the kind, and
   `remove-<kind>`, `archive-<kind>`, `unarchive-<kind>` and `merge-<kind>`
   to whoever may make it — but only over the records that seat made. To
   take out anybody's, name the act in the grant or say `*`. A grant to
   every role (`roles: "*"`) is a door, not a key: riding only it, even
   the edit reaches just the seat's own records, so "anybody may join"
   lets each person change or remove their own record, never everybody's.
   It reaches the app's members; people who came by its link, signed in
   or not, run its acts only where it says `visitors: true` — a visitor
   signed out as the one visitor the host names, owning only what they
   made (`graview check`: `everyone-grant-visitors-unsaid`). An app with no
   policy lets its members do everything and its link visitors only read;
   `{ roles: "*", mutations: "*", visitors: true }` lets them act
   (`no-policy-visitors-read`). A relation's derived `connect-<kind>-<relation>` and
   `disconnect-<kind>-<relation>` ride the edit's reading, on the kind the
   relation leaves. A refusal names who could, so a seat told no learns what
   it lacks rather than concluding the capability is missing. A grant's
   `except` keeps the acts it names from that grant alone — the role still
   runs one another grant gives it — and a derived act it names
   (`remove-player`) does not ride the acts the grant still gives; name
   each one (`edit-player` is not `add-player`). The checker refuses an
   act it does not declare (`grant-except-unknown-act`).

3. **Give the provider a principal.** `<GraviewProvider principal={{ kind:
   "human", id: me.id, roles: me.roles }}>`. The interface reads it to decide
   what to OFFER; the store decides what to allow; the log attributes to it.
   Three readings of one object, which is why they cannot drift.

4. **Do not filter anything yourself.** The narrowing happens once, in
   `deriveAffordances`. A provider written tomorrow inherits it.

5. **Remember the absence of a policy lets members do everything** (link
   visitors only read). That keeps
   permission opt-in rather than a tax every app pays before it has decided it
   has users.

6. **The derived edits ride your grants.** `edit-<kind>` — the act the
   framework derives for fields nobody writes — is permitted to whoever may
   already run an act that writes a field of that kind or creates one, on
   that kind. An analyst who may `resize-drill` may change a drill's other
   fields; a player who may not, may not. Nothing to add to the policy; a
   grant may still name `edit-drill` outright, and `*` reaches it. When no
   role may write or create a kind at all, `graview check` says so per
   field (`field-without-writer`): grant an act, or mark the field `fixed`.

7. **Put the people in the graph.** Which kind is the people, `$me`, a
   sight `via` a person's own links, an own-end grant, the installation's
   users and invitations, and binding a joining account are
   `examples/people.md`. A role held in one record — an owner of this
   workspace, a member of that one — is a membership kind and `heldIn`:
   `examples/team-membership.md`.

8. **Say who sees what, for every kind — and which fields.** `sees` keeps
   records (and, with `hide` or `fields`, some of their fields) from seats
   the way grants keep acts. It is a job of its own: the `graview-sight`
   skill. A place or a view says `roles` to be drawn for those alone. A
   policy edit handed the host's views names each view that loses an act
   or a kind, and is refused while a lens or view names a role it drops;
   the checker handed them names a view refused.

9. **Open one act to people with no account.** An RSVP or a sign-up is
    a grant to a `visitor` role the host mints per answer, a sight that
    never names it, and `forms.<name>` saying the act: the
    `graview-visitor-forms` skill.

10. **Let a role propose what it may not run.** `{ roles: ["helper"],
    mutations: [], propose: ["close-task"] }`: the act's form reads
    "Propose", an agent acting for them gets `propose_changes`, and the
    change waits in the Suggested tray as "Proposed by Ada" until a seat
    that may run it accepts it, as themselves (lineage `proposedBy`), or
    declines it.
    Reviewing is running: no grant of its own.

11. **Say when an act may run.** A grant says who; a document act's
    `allowedWhen` says when, and its `refusal` why not, in the rule
    language: `graview-node-kind/examples/acts.md`.

## Worked examples

- `packages/core/tests/unit/permissions.test.ts` — grants by role, by mutation
  and by subject kind, and the refusal that names who could
- `packages/tools/tests/unit/affordances.test.ts` — a guarded store: what a
  principal is offered, what is withheld and said, and how the agent seat
  narrows with it

## Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js
```

The checker reports `mutation-unreachable-by-any-role` (declared and
unreachable), `role-may-do-nothing` (a role that can neither run a mutation
nor see a kind; a viewer that only reads is not reported, since reading is
the point of it), `grant-unknown-mutation` and
`grant-unknown-kind`. All four are silent at runtime and obvious at build time,
and the person who finds them otherwise is the person standing in front of a
button they cannot press. Report the output. The people have theirs
(`people-ambiguous`, `people-unsaid`, …): `examples/people.md`.

What a sight keeps, and the checks that say so (`act-reads-hidden-kind`,
`rule-says-hidden-fact`, the `sight-*` codes), are `graview-sight`'s.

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

Undo is a change and is judged like one: what you may undo is what you may have
done. If you have a custom undo path, check it goes through `store.undo`.

## What the check cannot see

- Whether the roles match how the organization actually works. That is a
  conversation, not a declaration.
- Whether a withheld action's message helps. It names the roles that could;
  whether that is useful depends on whether a person knows who holds them.
- Whether the principal is who they say they are. Graview authorizes; it does
  not authenticate. Wire that to your own identity provider and pass the result
  in as the principal.
