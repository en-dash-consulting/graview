import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { Store, type AnySchema, type GraviewApp } from "../../src/index.js";
import { composeAppChange } from "../../src/composer.js";
import { compileDocumentWithoutCheck, type GraviewDocument } from "../../src/document/index.js";
import { planEdits } from "../../src/plan-edits.js";

/**
 * AN APP COMPILED ONCE SERVES EVERY STORE MADE FROM IT. A host's shell is
 * handed an app another bundle compiled, with its own copy of the
 * framework (the composer a page fetches), and makes its stores from it:
 * several of them from the one app, read-only, while the composer goes on
 * composing changes over the same document. A store holds the declaration
 * it is handed as it was, and that holds for the next store, for the copy
 * that compiled it, and for a host that replaces a store's own methods.
 */
const tasks = JSON.parse(readFileSync(new URL("../document/fixtures/tasks.gdd.json", import.meta.url), "utf8"));
const lean: GraviewDocument = { ...tasks, kinds: { task: { ...tasks.kinds.task, edges: {} } }, acts: { "add-task": tasks.acts["add-task"], "set-status": tasks.acts["set-status"] }, policy: { grants: [{ roles: ["owner"], mutations: ["add-task", "set-status"] }], sees: [{ roles: ["owner"], kinds: ["task"] }] } };
const SEED = { nodes: [{ id: "t1", kind: "task", label: "Write the brief", status: "todo" }], edges: [] };
const owner = { kind: "human" as const, id: "p1", roles: ["owner"] };
type Made = new (options: never) => Store<AnySchema>;
const storeOf = (Made: Made, app: GraviewApp<AnySchema>) => new Made({ schema: app.schema, mutations: app.mutations ?? [], invariants: app.invariants ?? [], ...(app.policy ? { policy: app.policy } : {}), snapshot: SEED } as never);

function assigning() {
  const planned = planEdits(lean, { link: { on: "task", called: "assigned to", to: "person" } });
  if ("refused" in planned) throw new Error(planned.refused);
  return planned;
}

/** Another copy of the framework, as a bundle built apart carries it. */
async function anotherCopy() {
  vi.resetModules();
  const core = await import("../../src/index.js");
  const composer = await import("../../src/composer.js");
  const document = await import("../../src/document/index.js");
  expect(core.Store).not.toBe(Store);
  return { Store: core.Store as unknown as Made, composeAppChange: composer.composeAppChange, compile: document.compileDocumentWithoutCheck };
}

describe("an app compiled once serves every store made from it", () => {
  it("serves two stores made here from an app another copy composed, and that copy composes and compiles over it after", async () => {
    const other = await anotherCopy();
    const { edits } = assigning();
    const composed = other.composeAppChange({ document: lean, edits });
    if (!composed.ok) throw new Error(composed.refused);
    const app = composed.app;
    const said = JSON.stringify(composed.document);

    const one = storeOf(Store as unknown as Made, app);
    const two = storeOf(Store as unknown as Made, app);
    // Held as it was handed: the first store froze what it took, and the second takes it so.
    expect(Object.isFrozen(app.schema)).toBe(true);
    one.apply({ name: "set-status", args: { id: "t1", status: "doing" } }, { author: owner });
    two.apply({ name: "add-task", args: { label: "Book the hall" } } as never, { author: owner });
    expect(one.graph.getNode("t1")).toMatchObject({ status: "doing" });
    expect(two.graph.getNode("t1")).toMatchObject({ status: "todo" });
    expect(two.graph.nodesOfKind("task" as never)).toHaveLength(2);

    // The copy that composed it goes on: another change over the same document, and the document compiled again.
    const again = other.composeAppChange({ document: composed.document, edits: [] });
    expect(again.ok).toBe(true);
    expect(other.compile(composed.document).ok).toBe(true);
    expect(composeAppChange({ document: composed.document, edits: [] }).ok).toBe(true);
    expect(compileDocumentWithoutCheck(composed.document).ok).toBe(true);
    // A store of that copy, from the app stores here have held.
    const theirs = storeOf(other.Store, app);
    theirs.apply({ name: "set-status", args: { id: "t1", status: "done" } }, { author: owner });
    expect(theirs.graph.getNode("t1")).toMatchObject({ status: "done" });
    // A third store here, after all of it, and the document as it was composed.
    const three = storeOf(Store as unknown as Made, app);
    three.apply({ name: "set-status", args: { id: "t1", status: "done" } }, { author: owner });
    expect(three.graph.getNode("t1")).toMatchObject({ status: "done" });
    expect(JSON.stringify(composed.document)).toBe(said);
  });

  it("lets a host replace a live store's apply, applyAll, undo and redo with its own", () => {
    const compiled = compileDocumentWithoutCheck(lean);
    if (!compiled.ok) throw new Error("the lean document does not compile");
    const store = storeOf(Store as unknown as Made, compiled.app);
    const calls: string[] = [];
    for (const name of ["apply", "applyAll", "undo", "redo"] as const) {
      const own = (store[name] as (...args: unknown[]) => unknown).bind(store);
      (store as unknown as Record<string, unknown>)[name] = (...args: unknown[]) => {
        calls.push(name);
        return own(...args);
      };
    }
    store.apply({ name: "set-status", args: { id: "t1", status: "doing" } }, { author: owner });
    store.applyAll([{ name: "set-status", args: { id: "t1", status: "done" } }], { author: owner });
    store.undo([store.batches().at(-1)!.id], { author: owner });
    expect(store.graph.getNode("t1")).toMatchObject({ status: "doing" });
    store.redo(store.log.all().at(-1)!.batch, { author: owner });
    expect(store.graph.getNode("t1")).toMatchObject({ status: "done" });
    for (const name of ["apply", "applyAll", "undo", "redo"]) expect(calls).toContain(name);
  });
});
