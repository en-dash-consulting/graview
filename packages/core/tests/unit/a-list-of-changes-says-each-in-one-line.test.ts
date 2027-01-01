import { describe, expect, it } from "vitest";
import { createSchema, defineNode, Store, z, type Operation } from "../../src/index.js";
import { changeInOneLine } from "../../src/words.js";

/**
 * A LIST OF CHANGES SAYS EACH IN ONE LINE (a home's Recently, a record's
 * history): an op's own sentence where it is short, else what it did
 * counted by kind — never the per-step listing an old sync or migration
 * kept, every record's id and every field's key.
 */
const task = defineNode("task", { fields: z.object({ label: z.string(), due: z.string().optional() }), plural: "Tasks" });
const list = defineNode("list", { fields: z.object({ label: z.string() }) });
const store = new Store({ schema: createSchema([task, list]), snapshot: { nodes: [{ id: "t-1", kind: "task", label: "Milk" }, { id: "t-2", kind: "task", label: "follow-up-2" }, { id: "l-1", kind: "list", label: "Today" }], edges: [] } as never });
const op = (intent: string, primitives: Operation["primitives"]) => ({ intent, primitives }) as unknown as Operation;
const patch = (id: string) => ({ op: "patch-node" as const, id, before: {}, after: { due: "2026-09-30" } });

describe("a change in one line, as a page's list draws it", () => {
  it("keeps a gesture's own short sentence", () => {
    expect(changeInOneLine(store, "Marked “Milk” done", [op("Marked “Milk” done", [patch("t-1")])])).toBe("Marked “Milk” done");
  });

  it("counts by kind the per-step listing an old sync kept, however short", () => {
    const old = "seed sync: t-1 is patched: due; l-1 is patched: due";
    expect(changeInOneLine(store, old, [op(old, [patch("t-1"), patch("t-2"), patch("l-1"), { op: "add-edge", edge: { kind: "holds", from: "l-1", to: "t-1" } }])])).toBe("Changed 2 tasks and 1 list; added 1 link");
  });

  it("counts records across kinds where there are more than three, and a record added is not also changed", () => {
    const add = (kind: string) => ({ op: "add-node" as const, node: { id: `${kind}:x`, kind, label: "x" } as never });
    const primitives = [add("a-kind"), add("b-kind"), add("c-kind"), add("d-kind"), patch("a-kind:x")];
    expect(changeInOneLine(store, "x".repeat(200), [op("x", primitives)])).toBe("Added 4 records across 4 kinds");
  });

  it("keeps a migration's own title, and an op with nothing to count", () => {
    expect(changeInOneLine(store, "migration 1→2: Tasks gain a due date", [op("x", [patch("t-1")])])).toBe("migration 1→2: Tasks gain a due date");
    const long = `Read ${"everything ".repeat(20)}`;
    expect(changeInOneLine(store, long, [op(long, [])])).toMatch(/^Read everything .*…$/);
  });

  it("says each verb once, its kinds listed, and a short sentence naming a record by id is counted", () => {
    const add = (id: string, kind: string) => ({ op: "add-node" as const, node: { id, kind, label: "x" } as never });
    const remove = (id: string, kind: string) => ({ op: "remove-node" as const, node: { id, kind, label: "x" } as never });
    expect(changeInOneLine(store, "Moved t-1 to l-1", [op("x", [add("t-9", "task"), add("l-9", "list"), patch("t-1"), patch("l-1"), remove("t-2", "task")])])).toBe("Added 1 task and 1 list; changed 1 task and 1 list; removed 1 task");
    // A record patched and taken away in one change is said as taken away, and one no longer known comes last.
    expect(changeInOneLine(store, "x".repeat(130), [op("x", [patch("t-2"), remove("t-2", "task"), patch("gone-1"), patch("t-1")])])).toBe("Changed 1 task and 1 record; removed 1 task");
  });
});
