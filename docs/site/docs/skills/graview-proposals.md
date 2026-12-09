# graview-proposals

`graview-proposals` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Let the people who may not make a change in a Graview app still have a say in it — a reader's Accept on a suggestion counted as a vote, a suggestion made once enough people voted for it, a visitor's vote kept apart, and a person proposing an act they may not run for someone who may to accept — verified with graview check and by voting as a seat the policy grants nothing.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Votes on suggestions, and proposals

A suggestion waits under Needs you until somebody who may make its change accepts or declines it (`graview-tidying`). Everyone else who sees it still has a say: their Accept and Decline count, and a person can put forward a change they may not make themselves. Who may make what is `graview-permissions`.

### Do this

1. **A reader's answer is a vote.** Someone who may see a suggestion and may not make its change — a reader, a visitor by link — is not refused: their Accept and Decline are a vote, for or against (`acceptSuggestion` and `declineSuggestion` answer `voted`; `voteSuggestion(store, id, "for" | "against" | null)` casts, changes or withdraws one), one standing vote each; whoever may decide (`mayDecide`) reads each suggestion's `tally: { for, against, mine }` beside Accept. Say `"tidying": { "autoAcceptAt": 4 }` at the top of the document (the edit `{"op": "set-app-tidying", "autoAcceptAt": 4}`, `null` to take it away) to have the actor make a suggestion at four votes for, the voters in its `lineage.voters`; `graview check` warns when the app has no policy, since then nobody votes (`tidying-votes-unreachable`). A seat no one person holds — the host's one signed-out seat (`shared: true` on its principal) or a `visitor` — is refused a vote ("Sign in to vote on this suggestion"), and the tray offers the host's `signIn` instead; `votes: { advisory: "visitors" }` on the store keeps such a vote under the seat's `visitorKey`, in `tally.advisory`, never toward `autoAcceptAt`.

1. **A person proposes too.** `propose(store, principal, calls, intent)` keeps the same suggestion op with the person as author and `lineage.proposedBy`, where a grant's `propose` lets them ask for an act they may not run (`graview-permissions`). The tray lists it apart, "Proposed by Ada"; whoever may run it accepts it as themselves, declines it ("Declined Ada's proposal: …"), or its proposer withdraws it. Accepted, it is in the working state, and reaches readers on the next publish where the app publishes.

### Then find out whether it worked

```sh
graview check src/domain/app.ts
npx graview check --document app.json   # a document
```

Report what it said: it warns `tidying-votes-unreachable` when the app counts votes toward `autoAcceptAt` and has no policy. Then try it:

- Accept a suggestion as a seat the policy grants nothing: the answer says `voted: "for"`, the graph is unchanged, and `suggestions(store, seat)[0].tally` is `{ for: 1, against: 0, mine: "for" }`.
- Vote as the host's signed-out seat: it is refused, "Sign in to vote on this suggestion".
- Propose an act as a seat with `propose` on its grant, accept it as one who may run it, and read that the change is authored by the accepter with `lineage.proposedBy`.

### What the check cannot see

- Whether `autoAcceptAt` is the right number for the app's people: four votes in a family of five is everyone; in a club of a hundred it is a few friends.
- Whether the people voting are who they say they are. A vote is one per seat; a host that hands several people one seat counts them once.

---

Let the people who may not make a change in a Graview app still have a say in it — a reader's Accept on a suggestion counted as a vote, a suggestion made once enough people voted for it, a visitor's vote kept apart, and a person proposing an act they may not run for someone who may to accept — verified with graview check and by voting as a seat the policy grants nothing.

The page: https://graview.dev/docs/skills/graview-proposals.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
