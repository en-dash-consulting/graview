import { describe, expect, it } from "vitest";
import { bindKindHost, readHostWindow } from "../../src/host.js";
import { compileDocument } from "../../src/check.js";
import { ada, bo, claude, compiledYours, FakeHost, record, storeOf, yours } from "../support/host-kinds.js";
import type { GraviewApp, AnySchema } from "../../src/index.js";

/*
 * A HOST'S RECORD IS SERVED ONLY WHERE THE HOST AND THE SIGHT BOTH ALLOW IT
 * (Graview HQ feature:f-host-backed-kinds). The host is asked as the seat,
 * and what it answers is judged by the declaration's sight as any record
 * is: a field the sight keeps is cleared, a field the kind does not declare
 * is never served, and two seats on one store are each served their own.
 */

describe("a host's records, read as each seat", () => {
  it("serves each seat what the host answered for it, its fields as its sight serves them", async () => {
    const app = compiledYours();
    const store = storeOf(app);
    const host = new FakeHost();
    host.apps.set("ada", [record("a1", { name: "Ledger", secret: "s1", undeclared: "never" }), record("a2", { name: "Garden" })]);
    host.apps.set("bo", [record("b1", { name: "Bo's", secret: "s2" })]);
    const binding = bindKindHost(app, host, { name: "Graview Cloud" });

    const [forAda] = await readHostWindow(binding, store, ada);
    expect(forAda).toMatchObject({ kind: "app", whole: true });
    expect(forAda!.records).toEqual([record("a1", { name: "Ledger", secret: "s1" }), record("a2", { name: "Garden" })]);

    // A guest's sight hides the secret: the host's answer is cleared of it.
    const [forBo] = await readHostWindow(binding, store, bo);
    expect(forBo!.records).toEqual([record("b1", { name: "Bo's" })]);
    // Each was asked as itself, and neither answer is the other's.
    expect(host.asked.map((one) => one.seat)).toEqual(["ada", "bo"]);
    expect(JSON.stringify(forBo)).not.toContain("Ledger");
  });

  it("serves a seat no sight names none of them, though the host answered", async () => {
    const app = compiledYours();
    const host = new FakeHost();
    host.apps.set("cy", [record("c1", { name: "Cy's" })]);
    const [part] = await readHostWindow(bindKindHost(app, host), storeOf(app), { kind: "human", id: "cy", roles: [] });
    expect(part!.records).toEqual([]);
  });

  it("reads an agent as the agent the host is asked for", async () => {
    const app = compiledYours();
    const host = new FakeHost();
    host.apps.set("claude", [record("a1", { name: "Ledger" })]);
    const [part] = await readHostWindow(bindKindHost(app, host), storeOf(app), claude);
    expect(part!.records.map((one) => one.id)).toEqual(["a1"]);
    expect(host.asked).toEqual([{ call: "find", seat: "claude" }]);
  });

  it("names a kind the host could not be read for, and reads the records named again, saying which are gone", async () => {
    const app = compiledYours();
    const store = storeOf(app);
    const host = new FakeHost();
    host.apps.set("ada", [record("a1", { name: "Ledger" }, "2")]);
    const binding = bindKindHost(app, host, { name: "Graview Cloud" });
    expect(await readHostWindow(binding, store, ada, { kind: "app", ids: ["a1", "a9"] })).toEqual([{ kind: "app", records: [record("a1", { name: "Ledger" }, "2")], gone: ["a9"] }]);
    host.slow = true;
    expect(await readHostWindow(binding, store, ada)).toEqual([{ kind: "app", records: [], unreached: "Couldn't reach Graview Cloud for your apps." }]);
  });
});

describe("a host handed to an app", () => {
  it("is refused for an app compiled without its host's mark for it, and asked nothing", () => {
    const host = new FakeHost();
    const compiled = compileDocument({ ...(yours as object), kinds: { pin: { fields: { note: { type: "string" } } } }, acts: {}, policy: undefined });
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
    expect(() => bindKindHost(compiled.app as GraviewApp<AnySchema>, host)).toThrow(/mark/);
    // Rebuilt from the compiled app's own data, the mark does not travel.
    expect(() => bindKindHost({ ...compiledYours() }, host)).toThrow(/mark/);
    expect(host.asked).toEqual([]);
  });
});
