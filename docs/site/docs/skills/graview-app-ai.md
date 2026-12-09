# graview-app-ai

`graview-app-ai` is one of Graview's 69 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Let people ask a Graview app's AI where they are — the quick ask beside a record, the app's own conversation, a change to the app itself proposed in words and accepted as one undoable change — with the host lending the model once, and verify with graview check and by asking it as a seat that may and one that may not.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## The app's AI, where the person is

A model reaches a Graview app through the same contract as everything else: validated proposed calls to declared acts, under the asking seat's policy. So the AI a person meets is not a second path to the store; it is another way of choosing an act. The agent seat beside the product is `graview-agent-seat`; a model inside it reading photographs is `graview-desk`.

### Do this

1. **The host decides the AI, once.** `ai` on `GraviewProvider` (or `mount`/`<Embed>`); with no `ai`, none of what follows is drawn. No reader picks a model. `ai.answer` answers the quick ask (`{ said, targetLabel, state, catalog, follows }` in, `{ text, pick }` out), else `ai.thinking`, else `ai.fast`.

1. **Let providers whisper.** Providers suggest into the acts every surface derives: `insightProvider` ships in the defaults; `intelligenceProvider(...)` wraps any `Intelligence`. What may run where is the app's `intelligence` declaration (`graview-agent-seat`).

1. **The quick ask.** Where the host's `ai` gives a model, ⌘K opens a bar beside the selection (a page's route on Pages) completing its acts, "Show …", places and records; words that complete nothing are answered on a card beside it, a change proposed there a ghost the person accepts as one batch. A follow-up on the card replaces the answer: no thread. `quickAsk: false` on `Shell`, a routed face's context or the embed draws none; `quickAskOf` reads a kept `"field" | "hidden"`.

1. **The conversation belongs to the app** (the provider's `seatTalk`); no face draws it, and `ChatPanel` is there for a product that places one. Keyless it answers from the graph (`graphResponder`); `ai.turn` hands the model the seat's read tools as the person (FR-160), at most twelve calls, `turnThroughMessages(post)` the loop over Messages requests; `complete` answers from the prompt alone (`{ prompt, system?, images?, signal? }` in, `{ text, usage? }` out). Call `seatResponder` or `llmResponder` with `principal` in the context: the prompt is what that seat sees. Proposals are logged `via: "ai:<name>"`. "Why do I still have mosquitoes?" is a walk through THIS graph, not a paragraph about gardens.

1. **A change to the app itself** ("we also need to track who's driving") is a card, not a chat. Hand the host's `onProposeChange(proposal)` to `GraviewProvider`, `mount` or the pages' context, and the conversation reads such words through `ai.decide` as the starter's questions (`@graview/tools/reshape`). The person toggles added, kept and dropped as chips and presses Accept, and the host composes the edits from the proposal's `add` and `drop` (`composeReshape`, `@graview/core/compose`, on the server — never on a page), previews them and applies them as the person, as one undoable change — or answers `"declined"`. `ai.turn` is offered `propose_change` for it.

1. **Only a seat that may change the app is offered it.** A seat whose role may change the declaration (`mayChangeDeclaration`, the studio's own gate) is offered the change card; a viewer never is, and without the hook the tool does not exist. An app declared in code remembers itself as a document first (`rememberDocument(app, toDocument(app).document)`) or is offered none.

### Worked examples

- `apps/todo/src/ui/app.tsx` — the seat, the runtime and the face the quick ask stands on
- `packages/tools/src/reshape.ts` — a seat's words read as a change to the app

### Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js
```

The checker judges what the AI may run, not what it says: an `intelligence` allowlist naming a mutation nobody registered, and a `"decision"` provider given an act whose required arguments want text. `mutation-untitled` and `mutation-undescribed` matter more here than anywhere: the model reads those strings to choose.

**And ask it.** With `ai` lent (`ANTHROPIC_API_KEY=… pnpm dev` lends one in development), select a record and press ⌘K: the bar completes its acts, and a question gets a card. Ask for a change and accept it: one batch, one undo, logged `via: "ai:<name>"`. Then, as a viewer, say "we also need to track who's driving": no change card is offered. Without `ai`, nothing is drawn.

### What the check cannot see

- Whether the answers are any good. A model can choose a legal act that is the wrong one; read its proposals before you trust its turns.
- Whether the prompt says too much. It is built from what the seat sees; whether that seat should see it is `graview-sight`'s question.
- Whether a person understands a ghost is not yet a change. Watch somebody meet one.

---

Let people ask a Graview app's AI where they are — the quick ask beside a record, the app's own conversation, a change to the app itself proposed in words and accepted as one undoable change — with the host lending the model once, and verify with graview check and by asking it as a seat that may and one that may not.

The page: https://graview.dev/docs/skills/graview-app-ai.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
