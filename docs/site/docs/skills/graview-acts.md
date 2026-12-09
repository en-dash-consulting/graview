# graview-acts

`graview-acts` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Give a Graview kind the acts that change it — what an act creates, writes, connects and sets, how it reads from the other end of a link, when it may run and why not, and the edit, remove and connect acts the framework derives — verified by graview check and by running each act.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Give a kind its acts

A kind is declared in `graview-node-kind`; an act is what can be DONE to it. Every surface offers the same acts — a record's page, the strip, a form, an agent's tools — because each is derived from the one declaration, so an act said well here is said well everywhere at once. Who may run one is `graview-permissions`; a rule that names an act as its repair is `graview-invariant`.

### Do this

1. **Say what an act makes.** `creates: ["fixture"]` on the mutation that adds the kind: the empty kind card then offers "Add a fixture" by derivation — the blank graph onboards itself, FROM THE ROOT OF THE CHAIN. An act that also takes a `nodeRef` has no candidates on an empty graph, so it is withheld (a picker with nothing in it is worse than no button) and the district says what it is waiting for instead: *"Place a feature" cannot begin until there is a zone.* Expect exactly one way in on a blank installation, and check that it is the one you meant — this only ever shows up on the graph nobody tests against.

1. **Let the caller name what it makes.** Every act that declares `creates: ["fixture"]` takes an optional `id` argument the framework adds, so a seed being synced or an agent that will refer to the node next call gets exactly the id it asked for, or a refusal by name. Never hardcode a bootstrap id — `"today"`, `"u-nick"` — in a mutation body or an invariant; bind a role, a flag or an edge, so a store seeded differently still works.

1. **Count on what is derived.** Every kind gets `remove-<kind>`, permitted through the acts that create it; every relation `connect-<kind>-<relation>` and `disconnect-<kind>-<relation>` unless your acts do. A field you could set at creation, you can change: every settable field no mutation writes is covered by a derived act per kind (`edit-<kind>`, "Change the drill"), editable where it is shown and logged like any other.

1. **Say what an act writes, and what never changes.** `writes: ["done"]` on a mutation says which fields it sets when its arguments do not (`finish()` writing `done`) — and a mutation whose argument merely shares a field's name should say `writes: []` (a document's act is read, not guessed); the edit refuses an argument it does not take. A number's bounds (`.int().min(1).max(5)`; a document's `min`, `max`, `step`) bound every form, tool and apply. `fixed: { text: "the client's words, as sent" }` on the kind says a field never changes, and why; the sentence is the documentation.

1. **Word it from the other end.** An act declaring `connects` or `severs` is offered from BOTH ends of the tie, and `title` is written from the subject's side: "Name a caretaker", offered on the gardener, reads as naming hers. Say how it reads standing there (`fromTheOtherEnd: "Take on a plot"`).

1. **Let one act do all of it.** The rule language (`graview-rule-language`) works out what a document's act sets, so one declared act can make the whole change: org's `assign-ownership` is `on: "component"`, `connects: "owns"` (from the person given, as the relation is declared), `replaces: ["owns", "proposedOwner"]` (the links it supersedes), and `sets: { ownership: { expr: "if(to == 'person-nick', 'nick_owns', 'owned_elsewhere')" } }`; `setsOther` sets the record at the link's other end; `"setsLinked": { "event": { "title": { "expr": "name" } } }` carries a change to the records the subject is already linked to, in the same change, judged by each far record's own edit. Each previews and undoes as one act.

1. **Say when it may run, and why not.** A grant says who; a document act's `allowedWhen` says when, and its `refusal` why not. There a bare name is the call's argument by that name where it gave one, else the record's field; `$subject.status` is the record's own field and `$arg.status` the argument (`"{name} is already {$subject.status}"`). Inside `where` or `every`, a member's own field comes first. Where a bare name is both a field and an argument, say which with either. `mayRun` says `unchanged` where what an act sets already holds. `losesNothing` (no remove, sever or typed value written over) is what a host offers in one tap.

### Worked examples

- `apps/todo/src/domain/mutations.ts` — acts that create, finish and move a task, with `writes` where an argument shares a field's name
- `packages/core/tests/document/fixtures/vendor-steps.gdd.json` — document acts with `connects`, `fromTheOtherEnd`, `allowedWhen` and a refusal

### Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js
npx graview check --document app.json   # a document
```

Report **the actual output**, including warnings. What it catches here:

- `act-without-far-end-reading` — an act offered on an end it has no words for; it names the end
- `field-without-writer` — a field still out of everyone's reach: grant an act, or mark it `fixed`
- `writes-unknown-field`, `fixed-unknown-field`, and a `fixed-but-written` contradiction — refused
- `act-name-means-both` — a bare name in a condition or refusal that is both a field and an argument
- `act-loses-nothing` — a declared `losesNothing: true` the act contradicts
- `act-sets-linked-relation`, `act-sets-linked-field` — a `setsLinked` naming a relation or a field the far kind lacks
- `mutation-untitled` / `mutation-undescribed` — a verb nobody can read

**And run each act.** On a blank store, the one way in is the one you meant; then apply each act once and read the record back, and call it with what its condition refuses and read the sentence.

### What the check cannot see

- Whether a title reads as something a person would press, from each end.
- Whether the refusal's sentence helps the person who meets it.
- Whether an act a person would want is missing altogether. Open the app on a blank store and on a full one, and try to do the job.

---

Give a Graview kind the acts that change it — what an act creates, writes, connects and sets, how it reads from the other end of a link, when it may run and why not, and the edit, remove and connect acts the framework derives — verified by graview check and by running each act.

The page: https://graview.dev/docs/skills/graview-acts.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
