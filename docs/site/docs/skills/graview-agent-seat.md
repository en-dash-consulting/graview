# graview-agent-seat

`graview-agent-seat` is one of Graview's 34 authoring skills: instructions an AI coding assistant such as Claude Code or Codex reads before it changes a Graview app. What it teaches: Wire an agent seat into a Graview app that shares the interface's own actions rather than shadowing them, let people ask the app's AI where they are, and verify the diffs are identical rather than assuming they are.

Installed into a project by `graview skills install .`, and read by whichever assistant is working beside you.

## The skill

## Wire an agent seat

There is no agent API to build. The tools generate from the same mutation declarations a person's buttons come from, which is why an agent's edit produces literally the same diff, lands in the same op log with an author, and is undone by the same control. If you find yourself writing a second code path for the agent, stop: that path is the one that will drift.

### Do this

1. **Create the runtime with a principal.**

```ts const runtime = createToolRuntime(store, { author: { kind: "agent", id: "claude", session: "ui", roles: ["analyst"] }, }); ```

The author is a `Principal` — an author with roles — so what the log blames and what the policy judged are one object. A seat's tools narrow to what that principal may run, with no second list to keep in step. See `graview-permissions`.

1. **Pick a transport.** `createInAppAdapter(runtime)` for a seat inside the interface; `createMcpAdapter(runtime)` for an external client. Both are thin wrappers over the same runtime — that is the whole design.

1. **Show the calls.** `runtime.onCall(listener)` announces every call as it starts and as it settles. Hand the face the seat (`seat` on `PagesApp`'s context, or `Shell`'s): the bar's inbox holds it in Activity, with its calls. A diff says what changed and never what was *considered*, so an agent turn without this is a spinner and a toast.

1. **Report what it READ.** `useAttention(runtime)` pipes a settled read-only call's node ids into the picture, so a kind lights faintly where the agent looked. That is the half a diff cannot show, and the half that says whether to trust what it then did.

1. **Find by name with `search_graph`, before `get_graph`.** It is the Find box's matcher: hits with why they matched, `key:value` conditions (`done:false`, `is:any` for the past, `kind:task`), and the records it names counted as reads; a `near: true` hit is a near word, not the name. Reading the whole graph to scan it is the move a person with a search box never makes.

**Ask what a place shows with `describe_place`, before you say done.** `{ place: "home" | "<slug>" | "<record id>", width: 390 }` returns the headings, figures, lists (each record's title and what its card or row says), group headings, empty words and problems this seat would see, as data and text. It reads what the faces draw from (`describePlace`, from `@graview/core/describe`), so it is not a guess. Hand the runtime the app (`createToolRuntime(store, { app })`, `createMcpHttpHandler({ app })`) or it says only kinds and records. On a checkout: `graview describe <entry> --place home --seed seed.json --as partner --width 390`.

1. **Prefer `get_affordances` over composing calls by hand.** The tool descriptions say so, and it matters: derived affordances cannot name an action that does not exist or is not legal on this selection.

1. **Host the seat where the data is, for an agent outside the page.** An editor's assistant or a scheduled worker does not need glue of its own:

```sh graview mcp ./dist/domain/app.js --data ./data --as cursor --roles keeper graview mcp ./dist/domain/app.js --remote-url "http://localhost:5196/?graview_key=…" --roles keeper # the address serve printed graview apply ./dist/domain/app.js --data ./data --roles keeper \ --call add-task --args '{"listId":"today","label":"Book the van","id":"t-van"}' ```

`mcp` is MCP over stdio around this same runtime; `apply` is one act, a plan of many as one batch, or an undo, from a shell. Both open the store `graview serve` opens — a folder, SQLite, or a running server — and act under the seat you name, so the policy refuses there what it refuses here. Put `serve` and `mcp` in the app's scripts so the door is always there, and tell the agent the seed is a first-install snapshot: it changes the live graph through these, never by editing `example.json` and wiping. `graview mcp <entry> --list --roles …` prints the seat's tools as `tools/list` JSON — the catalog a host registers without writing one.

1. **Say what a guess was based on.** A host applying an agent's inference passes `lineage: { basis, confidence, model }` with the author; a link made under 1 by anyone but a person is provisional until a person keeps it (`keep-link`, permitted per relation; `@graview/core/provenance`).

### Worked examples

- `apps/todo/src/ui/app.tsx` — the seat, the runtime, and an agent that finds what it will change with `search_graph` before it moves
- `packages/tools/src/agent/tools.ts` — how the tools generate, and what a read-only call reports about what it looked at

### Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js
```

The checker verifies the mutations behind the tools: `mutation-untitled`, `mutation-undescribed`, `mutation-title-ambiguous`. A tool description that falls back to a title is a LABEL where an instruction belongs, and an agent reads that string to decide whether to reach for it.

**And prove the paths are one path**, which is the claim this design exists to support:

```ts
it("produces the same diff whether a human or an agent acts", async () => {
  const byHand = human.apply({ name: "reassign", args });
  const byAgent = await seat.call("reassign", args);
  // A refusal is a RESULT, so `ToolResult` is a union: establish there was a
  // diff before claiming anything about it, or this does not compile.
  if (!byAgent.ok) throw new Error(byAgent.error);
  expect(byAgent.diff).toEqual(byHand.diff);
});
```

**And prove the seat is bounded**, if it holds a restricted principal: call a mutation it was not given a tool for and check it is refused by the STORE rather than merely absent from the schema.

**Branch on the reason, never the words.** A refused call says `reason` beside its sentence (MCP's `structuredContent` too): `forbidden`, `missing`, `invalid` for the call as sent, `refused` when the act's own rule said no. A TypeScript mutation says its rule's no with `throw new ActRefusal(sentence)`; a bare `Error` is `invalid`, since nothing can tell it from a slip. Every act refuses an argument it does not take, naming those it does (a creating act takes `id` too), and its tool says `additionalProperties: false`; write `z.looseObject` only for an act that means to keep the rest.

### What the check cannot see

- Whether the agent's turn is legible while it is happening. Open the app and watch one; `pnpm watching` measures the marks but not whether they read.
- Whether the tool descriptions are good instructions. They are prose an agent reasons from, and "get the graph" is worse than "read the whole graph: start here when you need the shape of the domain rather than one thing in it".
- Whether the agent should be doing this at all.

### The seat is one of several surfaces on one seam

Everything intelligent travels the same contract — validated proposed calls to declared mutations — so adding AI is choosing a provider, never a second path to the store. External agents arrive over the derived tool surface with a scoped principal; this skill is the seat beside the product. The quick ask, the app's conversation and a change to the app proposed in words, with the host lending the model once, are `examples/app-ai.md`; a model INSIDE the product, taking photographs or words and proposing a plan, is `graview-desk`.

Declare what runs where on the app: `intelligence: [{ name, kind: "graph" | "llm" | "external" | "decision", may: [...mutations] }]` — `graview check` refuses an allowlist naming a mutation nobody registered, refuses a `"decision"` provider (one that answers typed questions — a choice, a truth, a score — and never prose) any act whose required arguments want text, and the STORE enforces it: hand the store `intelligence` and an author `{ kind: "agent", id: "<provider name>" }` is refused anything outside its `may`, on `apply` as on a tool call. `openStore` and the embed pass it through for you.

### The app's AI, where the person is

A model reaches a Graview app through the same contract as everything else: validated proposed calls to declared acts, under the asking seat's policy. So the AI a person meets is not a second path to the store; it is another way of choosing an act. The agent seat beside the product is `graview-agent-seat`; a model inside it reading photographs is `graview-desk`.

#### Do this

1. **The host decides the AI, once.** `ai` on `GraviewProvider` (or `mount`/`<Embed>`); with no `ai`, none of what follows is drawn. No reader picks a model. `ai.answer` answers the quick ask (`{ said, targetLabel, state, catalog, follows }` in, `{ text, pick }` out), else `ai.thinking`, else `ai.fast`.

1. **Let providers whisper.** Providers suggest into the acts every surface derives: `insightProvider` ships in the defaults; `intelligenceProvider(...)` wraps any `Intelligence`. What may run where is the app's `intelligence` declaration (`graview-agent-seat`).

1. **The quick ask.** Where the host's `ai` gives a model, ⌘K opens a bar beside the selection (a page's route on Pages) completing its acts, "Show …", places and records; words that complete nothing are answered on a card beside it, a change proposed there a ghost the person accepts as one batch. A follow-up on the card replaces the answer: no thread. `quickAsk: false` on `Shell`, a routed face's context or the embed draws none; `quickAskOf` reads a kept `"field" | "hidden"`.

1. **The conversation belongs to the app** (the provider's `seatTalk`); no face draws it, and `ChatPanel` is there for a product that places one. Keyless it answers from the graph (`graphResponder`); `ai.turn` hands the model the seat's read tools as the person (FR-160), at most twelve calls, `turnThroughMessages(post)` the loop over Messages requests; `complete` answers from the prompt alone (`{ prompt, system?, images?, signal? }` in, `{ text, usage? }` out). Call `seatResponder` or `llmResponder` with `principal` in the context: the prompt is what that seat sees. Proposals are logged `via: "ai:<name>"`. "Why do I still have mosquitoes?" is a walk through THIS graph, not a paragraph about gardens.

1. **A change to the app itself** ("we also need to track who's driving") is a card, not a chat. Hand the host's `onProposeChange(proposal)` to `GraviewProvider`, `mount` or the pages' context, and the conversation reads such words through `ai.decide` as the starter's questions (`@graview/tools/reshape`). The person toggles added, kept and dropped as chips and presses Accept, and the host composes the edits from the proposal's `add` and `drop` (`composeReshape`, `@graview/core/compose`, on the server — never on a page), previews them and applies them as the person, as one undoable change — or answers `"declined"`. `ai.turn` is offered `propose_change` for it.

1. **Only a seat that may change the app is offered it.** A seat whose role may change the declaration (`mayChangeDeclaration`, the studio's own gate) is offered the change card; a viewer never is, and without the hook the tool does not exist. An app declared in code remembers itself as a document first (`rememberDocument(app, toDocument(app).document)`) or is offered none.

#### Worked examples

- `apps/todo/src/ui/app.tsx` — the seat, the runtime and the face the quick ask stands on
- `packages/tools/src/reshape.ts` — a seat's words read as a change to the app

#### Then find out whether it worked

```sh
pnpm build && npx graview check ./dist/domain/app.js
```

The checker judges what the AI may run, not what it says: an `intelligence` allowlist naming a mutation nobody registered, and a `"decision"` provider given an act whose required arguments want text. `mutation-untitled` and `mutation-undescribed` matter more here than anywhere: the model reads those strings to choose.

**And ask it.** With `ai` lent (`ANTHROPIC_API_KEY=… pnpm dev` lends one in development), select a record and press ⌘K: the bar completes its acts, and a question gets a card. Ask for a change and accept it: one batch, one undo, logged `via: "ai:<name>"`. Then, as a viewer, say "we also need to track who's driving": no change card is offered. Without `ai`, nothing is drawn.

#### What the check cannot see

- Whether the answers are any good. A model can choose a legal act that is the wrong one; read its proposals before you trust its turns.
- Whether the prompt says too much. It is built from what the seat sees; whether that seat should see it is `graview-sight`'s question.
- Whether a person understands a ghost is not yet a change. Watch somebody meet one.

*From `examples/app-ai.md`.*

---

Wire an agent seat into a Graview app that shares the interface's own actions rather than shadowing them, let people ask the app's AI where they are, and verify the diffs are identical rather than assuming they are.

The page: https://graview.dev/docs/skills/graview-agent-seat.html · Every Graview docs page, for a model: https://graview.dev/llms.txt
