# graview-people

`graview-people` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Say who the people of a Graview app are — the kind whose records are the people, a person's own links ($me, via, ownEnd), the installation's users and invitations, several people at one shared screen, and a joining account bound to the person entered for them — verified by graview check and by acting as each person.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Say who the people are

A role says what a seat may do (`graview-permissions`); a sight what it may see (`graview-sight`). Neither says WHICH record is the person at the screen. Once the app says that, "my match", "my vote", "assign it to me" and "what I made" are declarations, not code — and the store, every face and an agent's tools read them from one place.

### Do this

1. **Say which kind is the people.** `people: true` on one kind (a document's `"people": true`; the installation's `user` says it): a record of it whose id is a principal's id IS that person. Then: - `{ roles: ["participant"], kinds: ["match"], via: "givenBy" }` shows a seat a match only where `givenBy` joins it to their own record — each Secret Santa giver sees their match, not the one they receive in (`own` would show both). - `{ mutations: ["take-back"], ownEnd: true }` holds a connect or sever to the seat's own end of the link: a voter takes back their own vote. Every link the act touches is held, so a connect on a relation of one that would replace somebody else's is refused. - A document act's `"to": "$me"` (or `"set": { "champion": "$me" }`) is the acting person's record — the tool stops asking who, a seat with no record is refused with a sentence, and only that person can undo it. - A document says each by a named edit, previewed in words: `set-people` (`kind`, `people`), `add-grant` / `remove-grant`, `add-sight` / `remove-sight` (a removal names it by roles and acts or kinds).

1. **Put the installation in the graph.** Who may use the app, who has been asked to, and what each holds are nodes and acts, not a second app:

```ts const installation = declareInstallation({ roles: ["coach", "analyst", "player"], admin: "coach" }); createSchema([...yours, ...installation.kinds]); // user, invitation — typed, so // an edge may say to: ["user"] mutations: [...yours, ...installation.mutations]; // invite, welcome, remove-user, grant, revoke, revoke-invitation modules: installation.modules; // drawn only for those who administer it policy: installation.withPolicy(policy); // the admin's grants, and "you, on yours" for a profile ```

The coach sees "Show the installation" in the person's menu on the app bar and the people and invitations rise as ordinary districts; nobody else ever sees them. A person's record page is their profile, and the derived `edit-user` is theirs alone through a `self: true` grant. Register `reachLens` over the people with a title and the policy is a picture: roles down the side, acts across the top, a mark where the store would say yes. Chapter 14 of `apps/seedbed` is the worked example.

**Pointing at a person?** `declareInstallation({ …, required: true })`. An edge into a module the app can turn off earns a `module-edge-leak` warning, and for people the only answer is "it is never off" — an installation without people is a household of one, not a disabled module. Say it once and the checker stops asking.

1. **Several people at one sign-in.** A host says who is at a shared screen on the seat: `principal: { ..., profile: { id: "prf_mia", name: "Mia" } }` (an id of letters, digits, `_` and `-`). `$me`, a sight `via` the people or `own`, and a view's `props.me` then read Mia's person, a record of the people kind made on her first act, its id `<account>~prf_mia`, so it can only ever be that account's. It is a name, not a seat: the roles, grants and `seatOf` stay the account's, and everything the account could reach it still reaches. History says "Mia (Nick)". Without a profile, nothing changes. A person removed stays removed, and a kind that requires more than a name has none for a profile (`people-unmakeable`): `$me` then refuses, and the act is not offered. The seat headers carry it only where a host trusts them; otherwise it is the host's `seatOf`.

1. **Bind a joining account to the person entered for them.** An organizer enters Bud before he joins; when his account accepts, the host binds it rather than making a second Bud: `bindPerson(store, joining, "person:bud", { author })` (`@graview/core/binding`, on no page); `$me`, `own` and `self` then read that record. `unbindPerson` ends one; `rebindPerson` moves it, acts and links, to the right one; `mergePerson` folds a joiner's own record into it. Only the host's own seat binds: `hostSeat()` makes it, and its mark is lost in JSON or RPC, so a host calls `hostSeat()` on its own side of the wire, never on what a caller sent. No grant binds (`grant-gives-binding`). A seat sees its own binding, the host all; others read its acts, ended or not, as the record's. A host always reads through `seenBy` and forwards a change through `answerSeenBy`, never what a listener is handed.

### Worked examples

- `packages/core/tests/document/fixtures/secret-santa.gdd.json` and `idea-board.gdd.json` — a sight via a relation, `$me` and an own-end grant
- `packages/core/tests/unit/a-member-is-bound-to-their-person.test.ts` — binding, moving and merging a person
- Chapter 14 of `apps/seedbed` — the installation and its reach lens

### Then find out whether it worked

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

### What the check cannot see

- Whether the record a host binds is the right person. That is the host's judgment, made once, and `rebindPerson` is how it is put right.
- Whether a shared screen's profiles are who they say they are. A profile is a name the host trusts, not a sign-in.

---

Say who the people of a Graview app are — the kind whose records are the people, a person's own links ($me, via, ownEnd), the installation's users and invitations, several people at one shared screen, and a joining account bound to the person entered for them — verified by graview check and by acting as each person.

The page: https://graview.dev/docs/skills/graview-people.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
