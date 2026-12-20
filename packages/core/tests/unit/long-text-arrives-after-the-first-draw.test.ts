import { describe, expect, it } from "vitest";
import {
  bindSchema,
  createSchema,
  deferLongText,
  defineNode,
  DEFERRED_PREVIEW_CHARS,
  holdsBack,
  setDeferredFiller,
  Store,
  textPreview,
  TYPE_TEXT,
  whenFilled,
  z,
  type AnyGraphNode,
  type AnySchema,
  type GraviewApp,
  type Operation,
} from "../../src/index.js";
import { compileDocument } from "../../src/check.js";
import { computedValues } from "../../src/blocks.js";

/*
 * LONG TEXT ARRIVES AFTER THE FIRST DRAW (Graview HQ
 * feature:f-page-keeps-its-copy, part 2): the store's half. A page opens on
 * previews of its long text, reads them as they are, says which they are,
 * fills them as no op, and never acts on a preview as if it were the value.
 */
const words = (n: number, word = "word") => Array.from({ length: n }, (_, at) => `${word}${at}`).join(" ");
const LONG = `${words(200)} the end`;
const OTHER = `${words(150, "other")} done`;

const note = defineNode("note", {
  fields: z.object({ title: z.string(), body: z.string().max(20000).optional(), summary: z.string().max(20000).optional() }),
  plural: "Notes",
});
const schema = createSchema([note]);
const { defineMutation } = bindSchema(schema);
const setBody = defineMutation("set-body", {
  title: "Set the body",
  subject: { kinds: ["note"], arg: "id" },
  writes: ["body"],
  input: z.object({ id: z.string(), body: z.string().max(20000) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { body: args.body });
  },
});
const setTitle = defineMutation("set-title", {
  title: "Rename",
  subject: { kinds: ["note"], arg: "id" },
  writes: ["title"],
  input: z.object({ id: z.string(), title: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { title: args.title });
  },
});

const full = { nodes: [{ id: "n1", kind: "note", title: "One", body: LONG, summary: OTHER }, { id: "n2", kind: "note", title: "Two", body: "short" }], edges: [] };

function opened(): Store<AnySchema> {
  const sent = deferLongText(full as never, 280);
  return new Store<AnySchema>({ schema: schema as unknown as AnySchema, mutations: [setBody, setTitle] as never, snapshot: sent.snapshot as never, ...(sent.deferred ? { deferred: sent.deferred } : {}) });
}
const body = (s: Store<AnySchema>, id = "n1", field = "body") => (s.graph.getNode(id) as Record<string, unknown> | undefined)?.[field];
const server = (seq: number, primitives: Operation["primitives"]): Operation =>
  ({ id: `srv-${seq}`, seq, batch: `served:batch:x:${seq}`, author: { kind: "human", id: "ben" }, intent: "Something", mutation: null, primitives, reads: [], writes: [], at: "2026-12-20T00:00:00.000Z" }) as Operation;

describe("long text arrives after the first draw", () => {
  it("a host sends each long string as its first words, cut at a word, and names the fields it shortened", () => {
    const sent = deferLongText(full as never, 280);
    expect(sent.deferred).toEqual({ n1: ["body", "summary"] });
    const n1 = sent.snapshot.nodes.find((one) => one.id === "n1") as Record<string, unknown>;
    expect((n1.body as string).length).toBeLessThanOrEqual(DEFERRED_PREVIEW_CHARS + 1);
    expect(n1.body).toBe(textPreview(LONG));
    expect((n1.body as string).endsWith("…")).toBe(true);
    // Cut where a word ends: the preview without its "…" is the start of the text, and the next character is a space.
    const kept = (n1.body as string).slice(0, -1);
    expect(LONG.startsWith(kept)).toBe(true);
    expect(LONG[kept.length]).toBe(" ");
    expect(n1.title).toBe("One");
    // Unset, or a short text, nothing changes.
    expect(deferLongText(full as never, undefined)).toEqual({ snapshot: full });
    expect(deferLongText(full as never, 100_000)).toEqual({ snapshot: full });
  });

  it("sends whole what does not read as words: an address, a data URL, a token", () => {
    const address = `https://example.com/${"a".repeat(600)}`;
    const picture = `data:image/png;base64,${"QUFB".repeat(200)}`;
    const sent = deferLongText({ nodes: [{ id: "x", kind: "note", title: address, body: picture }], edges: [] } as never, 280);
    expect(sent.deferred).toBeUndefined();
  });

  it("a read gives the preview, isDeferred says so, and fill puts the whole value in as no op", () => {
    const s = opened();
    expect(body(s)).toBe(textPreview(LONG));
    expect(s.isDeferred("n1", "body")).toBe(true);
    expect(s.isDeferred("n1", "title")).toBe(false);
    expect(s.isDeferred("n2", "body")).toBe(false);
    expect(s.deferredIds()).toEqual(["n1"]);
    expect(holdsBack(s, ["n2"])).toBe(false);
    expect(holdsBack(s, ["n1"])).toBe(true);
    const heard: { ops: number; changed: string[] }[] = [];
    s.subscribe((diff, ops) => heard.push({ ops: ops.length, changed: diff.changedNodes.map((one) => one.after.id) }));
    expect(s.fill({ n1: { body: LONG, summary: OTHER } }, { seq: 0 })).toEqual(["n1"]);
    expect(body(s)).toBe(LONG);
    expect(body(s, "n1", "summary")).toBe(OTHER);
    expect(s.isDeferred("n1", "body")).toBe(false);
    expect(s.deferredIds()).toEqual([]);
    // No op, no undo entry: subscribers hear the record changed, and nothing to take back.
    expect(s.log.length).toBe(0);
    expect(s.batches()).toEqual([]);
    expect(heard).toEqual([{ ops: 0, changed: ["n1"] }]);
    // A field filled is not filled again.
    expect(s.fill({ n1: { body: "something else" } })).toEqual([]);
    expect(body(s)).toBe(LONG);
  });

  it("a write over text not here yet waits for it, whatever it writes, and a write of another field lands", () => {
    const s = opened();
    // What a write was made from may have been the preview, so even a wholly new value waits.
    expect(() => s.apply({ name: "set-body", args: { id: "n1", body: "A new body" } })).toThrow(/not finished loading/);
    expect(s.log.length).toBe(0);
    expect(s.isDeferred("n1", "body")).toBe(true);
    // Another field of the same record is no preview: it lands, and an undo of it leaves the text held back.
    const renamed = s.apply({ name: "set-title", args: { id: "n1", title: "Renamed" } });
    s.undo(renamed.batch);
    expect(s.isDeferred("n1", "body")).toBe(true);
    s.fill({ n1: { body: LONG, summary: OTHER } });
    expect(body(s)).toBe(LONG);
    expect(body(s, "n1", "summary")).toBe(OTHER);
  });

  it("undo of a write made once the text was here puts the whole text back, never the preview", () => {
    const s = opened();
    s.fill({ n1: { body: LONG } });
    const made = s.apply({ name: "set-body", args: { id: "n1", body: "A new body" } });
    s.undo(made.batch);
    expect(body(s)).toBe(LONG);
    expect(s.isDeferred("n1", "body")).toBe(false);
  });

  it("an edit form saved on a preview is refused, never written back as the value, and lands once filled", () => {
    const s = opened();
    const preview = body(s) as string;
    // Saved as it stood, and with words typed after the preview.
    expect(() => s.apply({ name: "set-body", args: { id: "n1", body: preview } })).toThrow(/not finished loading/);
    expect(() => s.apply({ name: "set-body", args: { id: "n1", body: `${preview} and more` } })).toThrow(/not finished loading/);
    // And with a word of the preview changed, so it no longer reads as the preview.
    expect(() => s.apply({ name: "set-body", args: { id: "n1", body: `Changed ${preview.slice(10, 120)}` } })).toThrow(/not finished loading/);
    // Nor copied into another record.
    expect(() => s.apply({ name: "set-body", args: { id: "n2", body: preview } })).toThrow(/not finished loading/);
    expect(s.log.length).toBe(0);
    expect(body(s, "n2")).toBe("short");
    s.fill({ n1: { body: LONG } });
    s.apply({ name: "set-body", args: { id: "n1", body: `${LONG} and more` } });
    expect(body(s)).toBe(`${LONG} and more`);
  });

  it("a preview read before the text arrived and saved after it is refused, never written as the whole text", () => {
    const s = opened();
    const preview = body(s) as string;
    s.fill({ n1: { body: LONG } }, { seq: 0 });
    expect(s.isDeferred("n1", "body")).toBe(false);
    // Saved as captured, with words added after it, and with a word of its start changed.
    expect(() => s.apply({ name: "set-body", args: { id: "n1", body: preview } })).toThrow(/not finished loading/);
    expect(() => s.apply({ name: "set-body", args: { id: "n1", body: `${preview} edited` } })).toThrow(/not finished loading/);
    expect(() => s.apply({ name: "set-body", args: { id: "n1", body: `Changed ${preview.slice(10)}` } })).toThrow(/not finished loading/);
    expect(s.log.length).toBe(0);
    expect(body(s)).toBe(LONG);
    // The whole text, edited, lands, wherever the edit is.
    s.apply({ name: "set-body", args: { id: "n1", body: `Changed ${LONG.slice(10)} and more` } });
    expect(body(s)).toBe(`Changed ${LONG.slice(10)} and more`);
  });

  it("a whole text that itself runs on past the cut with a \"…\" is never mistaken for its preview", () => {
    // One long word through the cut, and a "…" right after it in the text itself: the preview is cut mid-word, and its end is in the whole text.
    const text = `A few words then ${"x".repeat(300)}…y and more words after it`;
    const sent = deferLongText({ nodes: [{ id: "n1", kind: "note", title: "One", body: text }], edges: [] } as never, 280);
    expect(sent.deferred).toEqual({ n1: ["body"] });
    const s = new Store<AnySchema>({ schema: schema as unknown as AnySchema, mutations: [setBody, setTitle] as never, snapshot: sent.snapshot as never, deferred: sent.deferred! });
    const preview = body(s) as string;
    s.fill({ n1: { body: text } });
    s.apply({ name: "set-body", args: { id: "n1", body: `${text} edited` } });
    expect(body(s)).toBe(`${text} edited`);
    // The preview's end and a "…" are in the whole text too: the two cannot be told apart by their words, so the whole text is not refused for it (what draws an editor never shows a preview).
    expect(text).toContain(preview.slice(-41));
  });

  it("a merge of the server's ops over a pending write never leaves a preview standing as the value", () => {
    const s = opened();
    // Pending here: a rename. The server's op writes the body whole, with the whole text before it.
    const mine = s.apply({ name: "set-title", args: { id: "n1", title: "Renamed" } });
    s.rebase({ confirmed: [server(0, [{ op: "patch-node", id: "n1", before: { body: LONG }, after: { body: `${LONG}!` } }])], pending: [mine.batch] });
    expect(body(s)).toBe(`${LONG}!`);
    expect(body(s, "n1", "title")).toBe("Renamed");
    expect(s.isDeferred("n1", "body")).toBe(false);
    // The op's own inverse is the whole text: what an undo of it would put back.
    expect(s.log.all().find((op) => op.id === "srv-0")!.primitives[0]).toMatchObject({ before: { body: LONG } });
  });

  it("typing into a field still held back is refused here, and somebody else's keystroke leaves the preview and makes an earlier fetch stale", () => {
    const s = opened();
    expect(() => s.apply({ name: TYPE_TEXT, args: { node: "n1", field: "body", at: 0, remove: 0, insert: "X" } })).toThrow(/not finished loading/);
    // Typed elsewhere, at the far end of the whole text: the preview stands, held back.
    s.receive([server(0, [{ op: "splice-text", id: "n1", field: "body", at: LONG.length, removed: "", inserted: "!" }])]);
    expect(body(s)).toBe(textPreview(LONG));
    expect(s.isDeferred("n1", "body")).toBe(true);
    // A fetch read before that keystroke is stale and ignored; one read after it fills.
    expect(s.fill({ n1: { body: LONG } }, { seq: -1 })).toEqual([]);
    expect(s.isDeferred("n1", "body")).toBe(true);
    expect(s.fill({ n1: { body: `${LONG}!` } }, { seq: 0 })).toEqual(["n1"]);
    expect(body(s)).toBe(`${LONG}!`);
  });

  it("a whole state adopted again (a seat whose sight changed) holds back what it names, and nothing it filled before is kept as a preview", () => {
    const s = opened();
    s.fill({ n1: { body: LONG, summary: OTHER } });
    const again = deferLongText({ nodes: [{ id: "n1", kind: "note", title: "One", body: `${LONG} more` }], edges: [] } as never, 280);
    s.adopt({ snapshot: again.snapshot as never, log: [], ...(again.deferred ? { deferred: again.deferred } : {}) });
    expect(s.isDeferred("n1", "body")).toBe(true);
    expect(s.graph.getNode("n2")).toBeUndefined();
    expect(() => s.apply({ name: "set-body", args: { id: "n1", body: body(s) as string } })).toThrow(/not finished loading/);
    s.fill({ n1: { body: `${LONG} more` } });
    expect(body(s)).toBe(`${LONG} more`);
  });

  it("whenFilled asks the store's filler for the records named that are held back, and only those", async () => {
    const s = opened();
    const asked: (readonly string[] | undefined)[] = [];
    setDeferredFiller(s, async (ids) => {
      asked.push(ids);
      s.fill({ n1: { body: LONG, summary: OTHER } });
    });
    await whenFilled(s, ["n2"]);
    expect(asked).toEqual([]);
    await whenFilled(s, ["n1", "n2"]);
    expect(asked).toEqual([["n1"]]);
    await whenFilled(s);
    expect(asked).toHaveLength(1);
    expect(body(s)).toBe(LONG);
  });
});

describe("a rule or a computed value that reads long text not here yet is pending", () => {
  const doc = {
    format: "graview-document",
    formatVersion: 1,
    name: "Briefs",
    kinds: { brief: { fields: { title: { type: "string", required: true }, body: { type: "text" } }, computed: { size: { expr: "len(body)" }, named: { expr: "title" } } } },
    rules: { short: { title: "Short enough", over: "brief", require: "len(body) < 300", says: "{title} is long" } },
  };
  function storeOf() {
    const compiled = compileDocument(doc);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings.filter((f) => f.severity === "error")));
    const app = compiled.app as GraviewApp<AnySchema>;
    const sent = deferLongText({ nodes: [{ id: "b1", kind: "brief", title: "A brief", body: LONG }], edges: [] } as never, 280);
    return new Store<AnySchema>({ schema: app.schema, mutations: (app.mutations ?? []) as never, invariants: (app.invariants ?? []) as never, snapshot: sent.snapshot as never, deferred: sent.deferred! });
  }

  it("is pending, not violated, until filled; then judged on the whole text", () => {
    const s = storeOf();
    expect(s.violations().filter((one) => one.invariant.includes("short"))).toEqual([]);
    const values = () => computedValues(s.schema, s.graph, s.graph.getNode("b1") as AnyGraphNode);
    expect(values().values).toEqual({ named: "A brief" });
    expect(values().refused).toEqual({ size: "Still loading." });
    s.fill({ b1: { body: LONG } });
    expect(s.violations().filter((one) => one.invariant.includes("short"))).toHaveLength(1);
    expect(values().values).toEqual({ named: "A brief", size: LONG.length });
  });
});

describe("a judgment is pending exactly when what it reads includes text not here yet", () => {
  const doc = {
    format: "graview-document",
    formatVersion: 1,
    name: "Work",
    kinds: {
      brief: { fields: { title: { type: "string", required: true }, body: { type: "text" }, flagged: { type: "boolean" }, summary: { type: "string" } } },
      task: {
        fields: { name: { type: "string", required: true } },
        edges: { about: { to: ["brief"], cardinality: "one" } },
        computed: { reading: { expr: "sum(out('about'), len(body))" } },
      },
    },
    rules: {
      // Reads another record's long text: on its preview it would be broken.
      "about-a-long-brief": { title: "About a long brief", over: "task", require: "count(out('about') where len(body) < 300) == 0", says: "{name} is about a short brief" },
      // Reads no long text, on a record that has some: judged as ever.
      "titled-at-length": { title: "Titled at length", over: "brief", require: "len(title) > 20", says: "{title} is a short title" },
    },
    acts: {
      flag: { title: "Flag it", on: "brief", allowedWhen: "len(body) > 300", effects: [{ set: { flagged: true } }] },
      sum: { title: "Sum it up", on: "brief", effects: [{ set: { summary: { expr: "concat(title, ': ', len(body))" } } }] },
    },
  };
  function storeOf() {
    const compiled = compileDocument(doc);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings.filter((f) => f.severity === "error")));
    const app = compiled.app as GraviewApp<AnySchema>;
    const sent = deferLongText({ nodes: [{ id: "b1", kind: "brief", title: "A brief", body: LONG }, { id: "t1", kind: "task", name: "Read it" }], edges: [{ kind: "about", from: "t1", to: "b1" }] } as never, 280);
    return new Store<AnySchema>({ schema: app.schema, mutations: (app.mutations ?? []) as never, invariants: (app.invariants ?? []) as never, snapshot: sent.snapshot as never, deferred: sent.deferred! });
  }
  const broken = (s: Store<AnySchema>, rule: string) => s.violations().filter((one) => one.invariant.includes(rule));

  it("a rule that reads another record's text is pending until it arrives, then judged on the whole", () => {
    const s = storeOf();
    expect(s.isDeferred("b1", "body")).toBe(true);
    expect(broken(s, "about-a-long-brief")).toEqual([]);
    s.fill({ b1: { body: LONG } });
    expect(broken(s, "about-a-long-brief")).toEqual([]);
    s.apply({ name: "edit-brief", args: { id: "b1", body: "Short now" } } as never);
    expect(broken(s, "about-a-long-brief")).toHaveLength(1);
  });

  it("a rule that reads no text still on its way is judged as ever, on a record that has some", () => {
    const s = storeOf();
    expect(broken(s, "titled-at-length")).toHaveLength(1);
  });

  it("a computed value that reads another record's text is still loading, then worked out whole", () => {
    const s = storeOf();
    const values = () => computedValues(s.schema, s.graph, s.graph.getNode("t1") as AnyGraphNode);
    expect(values().refused).toEqual({ reading: "Still loading." });
    s.fill({ b1: { body: LONG } });
    expect(values().values).toEqual({ reading: LONG.length });
  });

  it("an act whose condition, or a value it works out, reads text still on its way waits for it", () => {
    const s = storeOf();
    expect(() => s.apply({ name: "flag", args: { id: "b1" } })).toThrow(/not finished loading/);
    expect(() => s.apply({ name: "sum", args: { id: "b1" } })).toThrow(/not finished loading/);
    expect(s.log.length).toBe(0);
    s.fill({ b1: { body: LONG } });
    s.apply({ name: "flag", args: { id: "b1" } });
    s.apply({ name: "sum", args: { id: "b1" } });
    expect(s.graph.getNode("b1")).toMatchObject({ flagged: true, summary: `A brief: ${LONG.length}` });
  });
});
