import { describe, expect, it } from "vitest";
import { actOnHost, bindKindHost } from "../../src/host.js";
import { logSeenBy } from "../../src/index.js";
import { restoreBatches } from "../../src/history.js";

const SYSTEM: Principal = { kind: "system" };
// An id no minted one can hold: a batch id is `batch:<tag>:<n>`, its tag lowercase base 36, and an op's time has no Q, X or V.
const SECRET_ID = "app-QXV";
import { ada, APP_ID, compiledYours, FakeHost, manifest, record, storeOf, yours } from "../support/host-kinds.js";
import type { AnySchema, GraviewApp, Principal } from "../../src/index.js";
import { compileDocument } from "../../src/check.js";
import { declarationHash, systemDeclaration } from "../../src/host.js";

/*
 * ONE OF THE HOST'S ACTS IS ONE LINE OF HISTORY, ITS MAKER'S ALONE, AND
 * CANNOT BE UNDONE HERE (Graview HQ feature:f-host-backed-kinds). Its op
 * changed nothing in this app; its sentence may name a record the host
 * serves no other seat, so another seat is served it withheld; and an undo,
 * or "Restore to here", leaves it, since the host keeps what it did.
 */

describe("the op one of the host's acts leaves", () => {
  it("is served whole to its maker and the system, and withheld from every other seat", async () => {
    const app = compiledYours();
    const store = storeOf(app);
    const host = new FakeHost();
    host.apps.set("ada", [record(SECRET_ID, { name: "Secret project" })]);
    host.answer = () => ({ ok: true, said: "Left Secret project" });
    await actOnHost(bindKindHost(app, host), store, ada, { name: "leave-app", args: { id: SECRET_ID } }, { requestId: "r1" });
    store.applyAll([{ name: "add-pin", args: { note: "hello" } }], { author: ada });

    expect(logSeenBy(store, ada).map((op) => op.intent)).toEqual(["Left Secret project", expect.any(String)]);
    expect(logSeenBy(store, SYSTEM)[0]!.intent).toBe("Left Secret project");
    const other: Principal = { kind: "human", id: "cy", roles: ["member"] };
    const served = logSeenBy(store, other);
    expect(served[0]).toMatchObject({ withheld: true });
    expect(JSON.stringify(served[0])).not.toContain("Secret");
    expect(JSON.stringify(served[0])).not.toContain(SECRET_ID);
    // The pin, which the other seat sees, is served it as ever.
    expect(served[1]!.withheld).toBeUndefined();
  });

  it("is its maker's alone in an app that says no sight at all, where every seat sees every record", async () => {
    const open = { ...(yours as object), policy: undefined };
    const compiled = compileDocument(open, { system: systemDeclaration({ manifest, hashes: [declarationHash(open)], app: APP_ID }), app: APP_ID });
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    const app = compiled.app as GraviewApp<AnySchema>;
    const store = storeOf(app);
    const host = new FakeHost();
    host.apps.set("ada", [record("a1", { name: "Secret project" })]);
    host.answer = () => ({ ok: true, said: "Left Secret project" });
    await actOnHost(bindKindHost(app, host), store, ada, { name: "leave-app", args: { id: "a1" } }, { requestId: "r1" });
    expect(logSeenBy(store, ada)[0]!.intent).toBe("Left Secret project");
    expect(JSON.stringify(logSeenBy(store, { kind: "human", id: "cy" }))).not.toContain("Secret");
  });

  it("is not taken back by an undo, nor by Restore to here", async () => {
    const app = compiledYours();
    const store = storeOf(app);
    const host = new FakeHost();
    host.apps.set("ada", [record("a1", { name: "Ledger" })]);
    const done = await actOnHost(bindKindHost(app, host), store, ada, { name: "leave-app", args: { id: "a1" } }, { requestId: "r1" });
    const check = store.canUndo(done.batch);
    if (check.ok) throw new Error("undone");
    expect(check.message).toBe("This changed records kept outside this app, which it can't take back here.");
    expect(restoreBatches(store, 0)).toEqual([]);
  });
});
