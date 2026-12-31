import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { checkApp } from "../../src/check.js";
import { bindSchema, createSchema, defineApp, defineNode, nodeRef, Store, z, type AnySchema, type Policy, type Principal } from "../../src/index.js";
import { memoryPort } from "../../src/storage/memory.js";
import { openPortStore } from "../../src/storage/port-store.js";

/**
 * A GRANT TO EVERYONE NAMES WHO IT REACHES: `roles: "*"` is everybody
 * signed in, and with `visitors: true` the host's signed-out visitor seat
 * too. That seat is a seat, not a person: it reads what a sight gives it,
 * and what is somebody's own is a signed-in person's.
 */
const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" });
const notice = defineNode("notice", { fields: z.object({ label: z.string() }), plural: "Notices" });
const schema = createSchema([note, notice]);
const { defineMutation } = bindSchema(schema);
const jot = defineMutation("jot", {
  title: "Jot a note",
  creates: ["note"],
  input: z.object({ id: z.string(), label: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "note", label: args.label } as never);
  },
});
const rename = defineMutation("rename-note", {
  title: "Rename the note",
  subject: { kinds: ["note"], arg: "id" },
  writes: ["label"],
  input: z.object({ id: nodeRef(["note"]), label: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { label: args.label } as never);
  },
});
const mutations = [jot, rename];

const ann: Principal = { kind: "human", id: "ann", roles: [] };
const seat: Principal = { kind: "human", id: "anonymous", roles: [], shared: true };
const keyed = (key: string): Principal => ({ ...seat, visitorKey: key });
const agentFor = (one: Principal): Principal => ({ kind: "agent", id: "helper", onBehalfOf: one });
const formVisitor: Principal = { kind: "visitor", id: "form-answer-1", roles: [] };

const toEveryone = (extra: Partial<Policy["grants"][number]> = {}): Policy => ({
  grants: [{ roles: "*", mutations: ["jot", "rename-note"], ...extra }],
  sees: [
    { roles: "*", kinds: ["note"], own: true },
    { roles: "*", kinds: ["notice"] },
  ],
});
const storeOf = (policy: Policy) =>
  new Store<AnySchema>({
    schema,
    mutations: mutations as never,
    policy,
    now: () => "2026-12-22T12:00:00.000Z",
    // Every seat marks the ids it may ask for ".m": a seat that sees only its own notes makes one only under an id of its own.
    seatMarks: () => "m",
    snapshot: { nodes: [{ id: "notice:open", kind: "notice", label: "Open on Sunday" }] as never, edges: [] },
  });
const jotCall = (id: string) => ({ name: "jot", args: { id, label: id } });

describe("a grant to everyone", () => {
  it("reaches people signed in and a form's visitor", () => {
    const store = storeOf(toEveryone());
    expect(store.permits(jotCall("note:a"), ann).ok).toBe(true);
    expect(store.permits(jotCall("note:f"), formVisitor).ok).toBe(true);
    expect(store.permittedMutations(ann).map((one) => one.name)).toContain("jot");
  });

  it("reaches the visitor seat only where it says visitors: true", () => {
    const store = storeOf(toEveryone());
    for (const one of [seat, keyed("one"), agentFor(seat)]) expect(store.permits(jotCall("note:v"), one).ok).toBe(false);
    expect(store.permittedMutations(seat).map((one) => one.name)).not.toContain("jot");
    expect(() => store.apply(jotCall("note:v"), { author: keyed("one") })).toThrow(/Not permitted/);
    const said = storeOf(toEveryone({ visitors: true }));
    said.apply(jotCall("note:v.m"), { author: keyed("one") });
    expect(said.graph.getNode("note:v.m")).toBeDefined();
  });

  it("of every act is every act for people signed in", () => {
    const store = storeOf({ grants: [{ roles: "*", mutations: "*" }], sees: [{ roles: "*", kinds: ["note", "notice"] }] });
    expect(store.grantsEveryAct(ann)).toBe(true);
    expect(store.grantsEveryAct(seat)).toBe(false);
  });
});

describe("what is somebody's own", () => {
  const filled = () => {
    const store = storeOf(toEveryone({ visitors: true }));
    store.apply(jotCall("note:one.m"), { author: keyed("one") });
    store.apply(jotCall("note:two.m"), { author: keyed("two") });
    store.apply(jotCall("note:ann.m"), { author: ann });
    return store;
  };

  it("is a signed-in person's, by an own sight", () => {
    const store = filled();
    for (const one of [seat, keyed("one"), keyed("two"), agentFor(keyed("one"))]) {
      expect(store.sees(one, "note:one.m")).toBe(false);
      expect(store.sees(one, "note:two.m")).toBe(false);
      expect(store.seenBy(one).graph.nodesOfKind("note")).toEqual([]);
    }
    expect(store.sees(ann, "note:ann.m")).toBe(true);
    expect(store.sees(ann, "note:one.m")).toBe(false);
    expect(store.sees(seat, "notice:open")).toBe(true);
  });

  it("is a signed-in person's, by a self grant", () => {
    const store = storeOf({ grants: [{ roles: "*", visitors: true, mutations: ["rename-note"], self: true }, { roles: "*", mutations: ["jot"] }], sees: [{ roles: "*", kinds: ["note", "notice"] }] });
    store.apply(jotCall("anonymous"), { author: ann });
    expect(store.permits({ name: "rename-note", args: { id: "anonymous", label: "Mine" } }, keyed("one")).ok).toBe(false);
  });

  it("is read alike in a store served through a port", () => {
    const port = openPortStore({ port: memoryPort(), app: { schema, mutations: mutations as never, policy: toEveryone({ visitors: true }) }, now: () => "2026-12-22T12:00:00.000Z", seatMarks: () => "m" });
    port.apply(jotCall("note:one.m"), { author: keyed("one") });
    port.apply(jotCall("note:two.m"), { author: keyed("two") });
    port.apply(jotCall("note:ann.m"), { author: ann });
    expect(port.listPage(keyed("one"), { kind: "note", limit: 10 }).items).toEqual([]);
    expect(port.seesRecord(keyed("two"), port.node("note:two.m")!)).toBe(false);
    expect(port.listPage(ann, { kind: "note", limit: 10 }).items.map((one) => one.id)).toEqual(["note:ann.m"]);
  });
});

describe("taking a change back from the visitor seat", () => {
  const made = () => {
    const store = storeOf({ grants: [{ roles: "*", visitors: true, mutations: ["jot", "rename-note"] }], sees: [{ roles: "*", kinds: ["note", "notice"] }] });
    const one = store.apply(jotCall("note:one"), { author: keyed("one") }).batch;
    const theirs = store.apply(jotCall("note:ann"), { author: ann }).batch;
    return { store, one, theirs };
  };

  it("is open to the visitor the host names as its maker", () => {
    const { store, one } = made();
    expect(store.mayUndo(one, keyed("one")).ok).toBe(true);
    store.undo(one, { author: keyed("one") });
    expect(store.graph.getNode("note:one")).toBeUndefined();
  });

  it("is closed to anybody else on that seat", () => {
    const { store, one, theirs } = made();
    expect(store.mayUndo(one, keyed("two")).ok).toBe(false);
    expect(store.mayUndo(one, seat).ok).toBe(false);
    expect(store.mayUndo(theirs, keyed("one")).ok).toBe(false);
    expect(() => store.undo(one, { author: keyed("two") })).toThrow(/Not permitted|Cannot undo a change you cannot see|You can take back only a change you made yourself/);
    expect(store.graph.getNode("note:one")).toBeDefined();
  });
});

describe("graview check", () => {
  const appWith = (grant: Policy["grants"][number], extra: Record<string, unknown> = {}) =>
    defineApp({ name: "Notes", schema, mutations: mutations as never, policy: { grants: [grant], sees: [{ roles: "*", kinds: ["note", "notice"] }] }, ...extra } as never);
  const found = (app: ReturnType<typeof appWith>, visitors?: boolean) => checkApp(app, visitors === undefined ? {} : { visitors }).findings.filter((one) => one.code === "everyone-grant-visitors-unsaid");

  it("asks who a grant to everyone reaches, where the app's link lets visitors in", () => {
    const said = found(appWith({ roles: "*", mutations: ["jot"] }), true);
    expect(said).toHaveLength(1);
    expect(said[0]).toMatchObject({ severity: "warning" });
    expect(said[0]!.fix).toMatch(/visitors: true/);
    expect(found(appWith({ roles: "*", mutations: ["jot"] }, { pages: { site: {} } }))).toHaveLength(1);
  });

  it("and not where the grant says, or nobody comes in signed out", () => {
    expect(found(appWith({ roles: "*", mutations: ["jot"], visitors: true }), true)).toHaveLength(0);
    expect(found(appWith({ roles: "*", mutations: ["jot"], visitors: false }), true)).toHaveLength(0);
    expect(found(appWith({ roles: "*", mutations: ["jot"] }), false)).toHaveLength(0);
    expect(found(appWith({ roles: "*", mutations: ["jot"] }))).toHaveLength(0);
  });
});

describe("the visitor seat elsewhere", () => {
  it("reads another app's records as the visitor seat there too", async () => {
    const { readLinkedRecord } = await import("../../src/linked.js");
    const store = storeOf(toEveryone({ visitors: true }));
    store.apply(jotCall("note:one.m"), { author: keyed("one") });
    const ref = { address: "notes", kind: "note", id: "note:one.m" };
    expect(readLinkedRecord(store, ref, keyed("two"))).toBeNull();
    expect(readLinkedRecord(store, ref, { kind: "human", id: "anonymous", roles: [], shared: true })).toBeNull();
  });

  it("keeps nothing of what it told the app or could not do", async () => {
    const { tellingOf } = await import("../../src/told.js");
    const { frictionEvent } = await import("../../src/friction.js");
    const draft = { words: "hello", target: { on: "place", place: "home" }, decided: { type: "answer" }, outcome: "previewed" } as const;
    expect(tellingOf(draft as never, keyed("one"))).toBeUndefined();
    expect(tellingOf(draft as never, ann)).toBeDefined();
    expect(frictionEvent({ type: "search-miss", words: "supplier" }, keyed("one"))).toBeUndefined();
    expect(frictionEvent({ type: "search-miss", words: "supplier" }, ann)).toBeDefined();
  });

  it("is told what was refused, in words that ask it to sign in", () => {
    const store = storeOf(toEveryone());
    const verdict = store.permits(jotCall("note:v"), keyed("one"));
    expect(verdict.ok).toBe(false);
    expect(!verdict.ok && verdict.refusal.message).toMatch(/sign in to do it/);
  });
});

describe("a vote taken back from the visitor seat", () => {
  it("is the same visitor's alone, though a grant to everyone, visitors too, gives every act", async () => {
    const { suggest, voteSuggestion } = await import("../../src/tidying.js");
    const store = new Store<AnySchema>({
      schema,
      mutations: mutations as never,
      policy: { grants: [{ roles: ["keeper"], mutations: "*" }, { roles: "*", visitors: true, mutations: "*" }], sees: [{ roles: "*", kinds: ["note", "notice"] }] },
      votes: { advisory: "visitors" },
      now: () => "2026-12-22T12:00:00.000Z",
      snapshot: { nodes: [{ id: "note:a", kind: "note", label: "A" }] as never, edges: [] },
    });
    const op = suggest(store, [{ name: "rename-note", args: { id: "note:a", label: "B" } }], { author: { kind: "system", id: "tidying", automated: true }, lineage: { basis: "tidy", confidence: 0.4 } })!;
    const voted = voteSuggestion(store, op.id, "for", { author: keyed("one") });
    const batch = (voted as { readonly batch?: string }).batch ?? store.log.all().at(-1)!.batch;
    expect(store.mayUndo(batch, keyed("two")).ok).toBe(false);
    expect(store.mayUndo(batch, keyed("one")).ok).toBe(true);
  });
});
