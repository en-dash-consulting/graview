import { describe, expect, it } from "vitest";
import "../../src/field-sight.js";
import "../../src/publishing.js";
import { bindSchema, createSchema, defineNode, nodeRef, PUBLISH, Store, z, type AnySchema, type Operation, type Principal, type Publishing } from "../../src/index.js";
import { declineSuggestion, suggest, suggestions } from "../../src/tidying.js";

/*
 * Security and reliability fixes (0.4.18): what a seat is answered when it
 * suggests a change, in an app that publishes.
 */
const note = defineNode("note", { fields: z.object({ label: z.string(), detail: z.string().optional(), stamped: z.string().optional() }), plural: "Notes" });
const schema = createSchema([note]);
const { defineMutation } = bindSchema(schema);
const rename = defineMutation("rename-note", {
  title: "Rename the note",
  subject: { kinds: ["note"], arg: "id" },
  input: z.object({ id: nodeRef(["note"]), label: z.string().min(1) }),
  describe: (args, graph) => {
    const node = graph.getNode(args.id) as { readonly label?: string; readonly detail?: string } | undefined;
    return `Rename ${node?.label ?? "a note"} (${node?.detail ?? "-"})`;
  },
  apply(ctx, args) {
    ctx.patchNode(args.id, { label: args.label });
  },
});
const add = defineMutation("add-note", {
  title: "Add a note",
  creates: ["note"],
  input: z.object({ id: z.string(), label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "note", label: args.label } as never);
  },
});
/** Reads a record by a plain string. */
const copy = defineMutation("copy-label", {
  title: "Copy a label",
  subject: { kinds: ["note"], arg: "id" },
  input: z.object({ id: nodeRef(["note"]), from: z.string() }),
  describe: (args, graph) => `Copy ${(graph.getNode(args.from) as { readonly label?: string } | undefined)?.label ?? "nothing"}`,
  apply(ctx, args) {
    const from = ctx.graph.getNode(args.from) as { readonly label?: string } | undefined;
    ctx.patchNode(args.id, { stamped: from?.label ?? "none" });
  },
});
const MUTATIONS = [rename, add, copy];
const editor: Principal = { kind: "human", id: "pat", name: "Pat", roles: ["editor"] };
const reader: Principal = { kind: "human", id: "rae", name: "Rae", roles: ["reader"] };
const agent: Principal = { kind: "agent", id: "bot", name: "Bot", roles: ["reader"] };
const helper: Principal = { kind: "agent", id: "aid", name: "Aid", roles: ["editor"] };
const publishing: Publishing = { mode: "on-publish", working: ["editor"], publishers: ["editor"] };
const grants = [
  { roles: ["editor"], mutations: "*" as const },
  { roles: ["reader"], mutations: ["rename-note", "add-note", "copy-label"] },
];
const POLICIES = {
  "one": { grants },
  "two": { grants, sees: [{ roles: "*" as const, kinds: ["note"] }] },
};

/** "One" published; then an editor adds "Two", and changes "One". */
function drafted(policy: object) {
  const store = new Store<AnySchema>({
    schema: schema as never,
    mutations: MUTATIONS as never,
    policy: policy as never,
    publishing,
    seatMarks: () => "m",
    snapshot: { nodes: [{ id: "note:one", kind: "note", label: "One", detail: "first" }], edges: [] } as never,
  });
  store.apply({ name: PUBLISH, args: {} }, { author: editor });
  store.apply({ name: "add-note", args: { id: "note:two", label: "Two draft" } }, { author: editor });
  store.append([{ primitives: [{ op: "patch-node", id: "note:one", before: { label: "One", detail: "first" }, after: { label: "One draft", detail: "first draft" } }], author: editor, intent: "Edit" }] as never);
  return store;
}

const unpublished = /draft/;
/** What a suggestion is answered, the times and batches it was made at left out. */
const said = (run: () => unknown): string => {
  try {
    return `answered ${JSON.stringify(run() ?? null, (key, value) => (/^(at|id|seq|batch)$/.test(key) ? "-" : value))}`;
  } catch (error) {
    return `refused ${(error as Error).message}`;
  }
};
const renameOf = (id: string) => ({ name: "rename-note", args: { id, label: "Mine" } });
const copyFrom = (from: string) => ({ name: "copy-label", args: { id: "note:one", from } });
const lineage = { basis: "Seen twice" };

describe.each(Object.entries(POLICIES))("security and reliability fixes 0.4.18, suggestions, policy %s", (_, policy) => {
  it.each([reader, agent])("answers a seat's suggestion of a record as of one not there (%s)", (seat) => {
    const answer = (id: string) => said(() => suggest(drafted(policy), [renameOf(id)], { author: seat, lineage })).replaceAll(id, "X");
    expect(answer("note:two")).toBe(answer("note:zed"));
    expect(answer("note:two")).toMatch(/^refused/);
    const copied = (from: string) => said(() => suggest(drafted(policy), [copyFrom(from)], { author: seat, lineage })).replaceAll(from, "X");
    expect(copied("note:two")).toBe(copied("note:zed"));
    expect(copied("note:two")).not.toMatch(unpublished);
  });

  it.each([reader, agent])("answers a seat's suggestion where another waits, or was declined, as of one not there (%s)", (seat) => {
    const waiting = (id: string) => {
      const store = drafted(policy);
      suggest(store, [renameOf(id)], { author: helper, lineage });
      return said(() => suggest(store, [renameOf(id)], { author: seat, lineage })).replaceAll(id, "X");
    };
    expect(waiting("note:two")).toBe(said(() => suggest(drafted(policy), [renameOf("note:zed")], { author: seat, lineage })).replaceAll("note:zed", "X"));
    const declinedOf = (id: string) => {
      const store = drafted(policy);
      const op = suggest(store, [renameOf(id)], { author: helper, lineage })!;
      declineSuggestion(store, op.id, { author: editor });
      return said(() => suggest(store, [renameOf(id)], { author: seat, lineage })).replaceAll(id, "X");
    };
    expect(declinedOf("note:two")).toBe(said(() => suggest(drafted(policy), [renameOf("note:zed")], { author: seat, lineage })).replaceAll("note:zed", "X"));
    // Of one it is served, another's waiting is none of its words.
    expect(waiting("note:one")).not.toMatch(unpublished);
  });

  it.each([reader, agent])("tells a seat's suggestion as what was published, everywhere it is told (%s)", (seat) => {
    const store = drafted(policy);
    const heard: string[] = [];
    store.seenBy(seat).subscribe(((diff: unknown, ops: readonly Operation[]) => void heard.push(JSON.stringify([diff, ops]))) as never);
    const op = suggest(store, [renameOf("note:one"), copyFrom("note:one")], { author: seat, lineage });
    expect(op).toBeDefined();
    expect(op!.intent).toBe("Rename One (first); Copy Mine");
    expect(JSON.stringify(op)).not.toMatch(unpublished);
    expect(JSON.stringify(store.seenBy(seat).log.all())).not.toMatch(unpublished);
    // Nothing is told to it live until it is published.
    expect(heard).toEqual([]);
    // It waits at the head, for a person who decides, as it was said; asked again, it is the one that waits.
    expect(suggestions(store, editor).map((one) => [one.id, one.intent])).toEqual([[op!.id, "Rename One (first); Copy Mine"]]);
    expect(suggest(store, [renameOf("note:one"), copyFrom("note:one")], { author: seat, lineage })).toEqual(op);
  });

  it.each([reader, agent])("answers a seat's suggestion the same however much waits to be published (%s)", (seat) => {
    const answer = (more: number) => {
      const store = drafted(policy);
      for (let n = 0; n < more; n++) store.apply({ name: "add-note", args: { id: `note:more-${n}`, label: "More draft" } }, { author: editor });
      const op = suggest(store, [renameOf("note:one")], { author: seat, lineage })!;
      return { seq: op.seq, id: op.id.startsWith(op.batch), batch: op.batch.replace(/^batch:[0-9a-f-]{36}$/, "batch:-") };
    };
    expect(answer(0)).toEqual(answer(7));
    expect(answer(0)).toEqual({ seq: 1, id: true, batch: "batch:-" });
  });

  it.each([reader, agent])("answers a seat's suggestion of an id only the head holds as of one it does not, where a like one was declined (%s)", (seat) => {
    const answer = (id: string) => {
      const store = drafted(policy);
      store.apply({ name: "add-note", args: { id: "note:held.m", label: "Held draft" } }, { author: editor });
      const op = suggest(store, [{ name: "add-note", args: { id: "note:fresh.m", label: "Same" } }], { author: helper, lineage })!;
      declineSuggestion(store, op.id, { author: editor });
      return said(() => suggest(store, [{ name: "add-note", args: { id, label: "Same" } }], { author: seat, lineage })).replaceAll(id, "X");
    };
    expect(answer("note:held.m")).toBe(answer("note:zed.m"));
  });

  it("keeps what an editor suggests as the head says it", () => {
    const store = drafted(policy);
    const op = suggest(store, [renameOf("note:two")], { author: helper, lineage });
    expect(op?.intent).toBe("Rename Two draft (-)");
    expect(suggest(store, [renameOf("note:one")], { author: helper, lineage })?.intent).toBe("Rename One draft (first draft)");
    expect(suggest(store, [renameOf("note:two")], { author: helper, lineage })?.id).toBe(op!.id);
    expect(suggestions(store, editor)).toHaveLength(2);
  });
});
