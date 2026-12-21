import { describe, expect, it } from "vitest";
import { holdHostRecords, hostWindowStateOf } from "../../src/index.js";
import { ada, compiledYours, record, storeOf } from "../support/host-kinds.js";

/*
 * A PAGE READS THE HOST'S RECORDS IT WAS SERVED, AND KEEPS NONE (Graview HQ
 * feature:f-host-backed-kinds). Each kind's window the server sends is held
 * beside the page's graph: every read of the kind answers from it — a list,
 * a count, a record by its id — and the graph's revision moves with it, so
 * what is kept by it is worked out again. Nothing is written to the graph's
 * snapshot or the log; a window cut at the most, read before the socket
 * dropped, or not reached is said so.
 */

describe("the host's records on a page", () => {
  it("are read beside the app's own records, and never written with them", () => {
    const store = storeOf(compiledYours());
    store.applyAll([{ name: "add-pin", args: { note: "hello" } }], { author: ada });
    const held = holdHostRecords(store.graph, ["app"]);
    const before = store.graph.revision;
    held.fold({ kind: "app", whole: true, records: [record("a1", { name: "Ledger" }), record("a2", { name: "Garden" })] });
    expect(store.graph.revision).toBeGreaterThan(before);

    expect(store.graph.nodesOfKind("app" as never).map((node: { readonly id: string }) => node.id)).toEqual(["a1", "a2"]);
    expect(store.graph.count("app")).toBe(2);
    expect(store.graph.getNode("a1")).toEqual({ id: "a1", kind: "app", name: "Ledger" });
    expect(store.graph.has("a2")).toBe(true);
    expect(store.graph.allNodes().map((node) => node.kind).sort()).toEqual(["app", "app", "pin"]);
    // As the seat's view reads them too.
    expect(store.seenBy(ada).graph.nodesOfKind("app" as never).map((node: { readonly id: string }) => node.id)).toEqual(["a1", "a2"]);
    // Archived, nothing of the host's: the host keeps no archive here.
    expect(store.graph.nodesOfKind("app", { archived: true })).toEqual([]);

    expect(store.graph.snapshot().nodes.map((node) => node.kind)).toEqual(["pin"]);
    expect(JSON.stringify(store.log.all())).not.toContain("Ledger");

    // Read again: one changed, one gone.
    held.fold({ kind: "app", records: [record("a1", { name: "Books" }, "2")], gone: ["a2"] });
    expect(store.graph.nodesOfKind("app")).toEqual([{ id: "a1", kind: "app", name: "Books" }]);
    // A kind the app keeps itself is never the host's, whatever a part says.
    held.fold({ kind: "pin", whole: true, records: [record("p9", { note: "forged" })] });
    expect(store.graph.nodesOfKind("pin" as never).map((node: { readonly id: string }) => node.id)).not.toContain("p9");
  });

  it("says a window cut at the most, read before the socket dropped, or not reached", () => {
    const store = storeOf(compiledYours());
    const held = holdHostRecords(store.graph, ["app"]);
    expect(hostWindowStateOf(store.graph, "app")).toBeUndefined();
    // Cut, it says how many its window holds: as wide as the host's tier makes it (Graview HQ feature:f-limits-as-data).
    held.fold({ kind: "app", whole: true, cut: true, records: [record("a1", { name: "Ledger" })] });
    expect(hostWindowStateOf(store.graph, "app")).toEqual({ cut: true, shown: 1 });
    held.staleAll();
    expect(hostWindowStateOf(store.graph, "app")).toEqual({ cut: true, shown: 1, stale: true });
    held.fold({ kind: "app", records: [], unreached: "Couldn't reach Graview Cloud for your apps." });
    // What was held stays, said to be from before.
    expect(store.graph.count("app")).toBe(1);
    expect(hostWindowStateOf(store.graph, "app")).toEqual({ cut: true, shown: 1, stale: true, unreached: "Couldn't reach Graview Cloud for your apps." });
    held.fold({ kind: "app", whole: true, records: [record("a1", { name: "Ledger" })] });
    expect(hostWindowStateOf(store.graph, "app")).toBeUndefined();
  });

  it("lists no record of the host's under an id a record kept here holds", () => {
    const store = storeOf(compiledYours());
    store.applyAll([{ name: "add-pin", args: { id: "pin:p1", note: "kept here" } }], { author: ada });
    const held = holdHostRecords(store.graph, ["app"]);
    held.fold({ kind: "app", whole: true, records: [record("pin:p1", { name: "Same id" }), record("a1", { name: "Ledger" })] });
    expect(store.graph.getNode("pin:p1")?.kind).toBe("pin");
    expect(store.graph.nodesOfKind("app" as never).map((node: { readonly id: string }) => node.id)).toEqual(["a1"]);
    expect(store.graph.count("app")).toBe(1);
  });
});
