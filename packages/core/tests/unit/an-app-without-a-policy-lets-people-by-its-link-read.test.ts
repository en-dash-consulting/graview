import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { checkApp } from "../../src/check.js";
import { bindSchema, createSchema, defineApp, defineNode, nodeRef, Store, z, type AnySchema, type Policy, type Principal } from "../../src/index.js";
import { messagesIn, withRooms } from "../../src/rooms.js";
import { importRows } from "../../src/import/rows.js";

/*
 * AN APP THAT DECLARES NO PERMISSIONS LETS PEOPLE WHO CAME BY ITS LINK READ.
 * Its members may do everything, as before; somebody who reached it only by
 * its link, signed out or signed in without joining, reads it and runs no
 * act, unless a policy lets them in with `visitors: true`. Talk keeps its
 * own door.
 */
const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" });
const schema = createSchema([note]);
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

const member: Principal = { kind: "human", id: "ann", roles: [] };
const seat: Principal = { kind: "human", id: "anonymous", roles: [], shared: true, visitorKey: "one" };
const linkVisitor: Principal = { kind: "human", id: "bo", roles: [], linkVisitor: true };
const agentFor = (one: Principal): Principal => ({ kind: "agent", id: "helper", onBehalfOf: one });
const system: Principal = { kind: "system", id: "host" };
const snapshot = { nodes: [{ id: "note:open", kind: "note", label: "Open on Sunday" }] as never, edges: [] };

const storeOf = (policy?: Policy) =>
  new Store<AnySchema>({ schema, mutations: mutations as never, ...(policy ? { policy } : {}), now: () => "2026-12-23T12:00:00.000Z", snapshot });
const jotCall = (id: string) => ({ name: "jot", args: { id, label: id } });
const renameCall = { name: "rename-note", args: { id: "note:open", label: "Closed" } };

describe("an app that declares no permissions", () => {
  it("lets its members and the host do everything, as before", () => {
    const store = storeOf();
    for (const one of [member, agentFor(member), system]) {
      expect(store.permits(jotCall("note:m"), one).ok).toBe(true);
      expect(store.permits(renameCall, one).ok).toBe(true);
    }
    store.apply(jotCall("note:m"), { author: member });
    expect(store.graph.getNode("note:m")).toBeDefined();
    expect(store.permittedMutations(member).map((one) => one.name)).toEqual(expect.arrayContaining(["jot", "rename-note"]));
  });

  it("refuses the shared seat every act, and says to sign in", () => {
    const store = storeOf();
    for (const one of [seat, agentFor(seat)]) {
      for (const call of [jotCall("note:s"), renameCall, { name: "remove-note", args: { id: "note:open" } }]) {
        const verdict = store.permits(call, one);
        expect(verdict.ok).toBe(false);
        if (!verdict.ok) expect(verdict.refusal.message).toMatch(/sign in/i);
      }
    }
    expect(() => store.apply(jotCall("note:s"), { author: seat })).toThrow(/sign in/i);
    expect(store.graph.has("note:s")).toBe(false);
  });

  it("refuses a person on the link who is not a member every act, and says only members may", () => {
    const store = storeOf();
    for (const one of [linkVisitor, agentFor(linkVisitor)]) {
      for (const call of [jotCall("note:l"), renameCall]) {
        const verdict = store.permits(call, one);
        expect(verdict.ok).toBe(false);
        if (!verdict.ok) expect(verdict.refusal.message).toMatch(/only the app's members may/);
      }
    }
    expect(() => store.apply(renameCall, { author: linkVisitor })).toThrow(/members/);
    expect((store.graph.getNode("note:open") as unknown as { label: string }).label).toBe("Open on Sunday");
  });

  it("lets people who came by its link take back nothing a member did", () => {
    const store = storeOf();
    const done = store.apply(jotCall("note:m"), { author: member });
    for (const one of [seat, linkVisitor, agentFor(linkVisitor)]) expect(() => store.undo(done.batch, { author: one })).toThrow(/Not permitted to undo|You can take back only a change you made yourself/);
    expect(store.graph.getNode("note:m")).toBeDefined();
    store.undo(done.batch, { author: member });
    expect(store.graph.has("note:m")).toBe(false);
  });

  it("offers people who came by its link no act of the app's", () => {
    const store = storeOf();
    const declared = new Set(["jot", "rename-note", "remove-note", "edit-note", "add-note", "archive-note"]);
    for (const one of [seat, linkVisitor, agentFor(seat), agentFor(linkVisitor)]) {
      expect(store.permittedMutations(one).map((act) => act.name).filter((name) => declared.has(name))).toEqual([]);
    }
  });

  it("still lets people who came by its link read it", () => {
    const store = storeOf();
    for (const one of [seat, linkVisitor]) expect(store.seenBy(one).graph.getNode("note:open")).toBeDefined();
  });

  it("judges the same with its rooms folded in", () => {
    const app = withRooms(defineApp({ name: "Notes", schema, mutations: mutations as never }));
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, snapshot });
    expect(store.permits(jotCall("note:m"), member).ok).toBe(true);
    expect(store.permits(jotCall("note:s"), seat).ok).toBe(false);
    expect(store.permits(jotCall("note:l"), linkVisitor).ok).toBe(false);
  });
});

describe("an import, in an app that declares no permissions", () => {
  it("brings rows in for a member and nothing for people who came by its link", () => {
    const tag = defineNode("tag", { fields: z.object({ label: z.string() }), plural: "Tags" });
    const tags = createSchema([tag]);
    const rows = [["label"], ["Urgent"]];
    for (const [one, words] of [[seat, /sign in/i], [linkVisitor, /members/], [agentFor(linkVisitor), /members/]] as const) {
      const store = new Store<AnySchema>({ schema: tags, mutations: [] });
      const done = importRows(store, "tag", rows, { label: "label" }, { by: one });
      expect(done.made).toBe(0);
      expect(JSON.stringify(done.rows)).toMatch(words);
      expect(store.graph.nodesOfKind("tag")).toHaveLength(0);
    }
    const store = new Store<AnySchema>({ schema: tags, mutations: [] });
    expect(importRows(store, "tag", rows, { label: "label" }, { by: member }).made).toBe(1);
  });
});

describe("Talk, in a store handed no policy", () => {
  it("still lets a visitor post where it lets visitors in", () => {
    const app = defineApp({ name: "Notes", schema, mutations: mutations as never });
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, talk: { visitors: "limited" }, now: () => "2026-12-23T12:00:00.000Z", snapshot });
    store.apply({ name: "post-message", args: { room: "owners", body: "Hello" } }, { author: seat });
    expect(messagesIn(store.graph as never, "owners").map((one) => one.body)).toEqual(["Hello"]);
    expect(() => store.apply(jotCall("note:t"), { author: seat })).toThrow(/sign in/i);
    store.apply(jotCall("note:t"), { author: member });
    expect(store.graph.getNode("note:t")).toBeDefined();
  });
});

describe("an app that lets people by its link act", () => {
  it("does so by a policy whose grant says visitors: true", () => {
    const store = storeOf({ grants: [{ roles: "*", mutations: "*", visitors: true }] });
    for (const one of [member, seat, linkVisitor]) expect(store.permits(renameCall, one).ok).toBe(true);
    store.apply(jotCall("note:s"), { author: seat });
    store.apply(jotCall("note:l"), { author: linkVisitor });
    expect(store.graph.getNode("note:s")).toBeDefined();
    expect(store.graph.getNode("note:l")).toBeDefined();
  });
});

describe("Talk, in an app that declares no permissions", () => {
  it("still lets a visitor post where it lets visitors in", () => {
    const app = defineApp({ name: "Notes", schema, mutations: mutations as never });
    const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, talk: { visitors: "limited" }, now: () => "2026-12-23T12:00:00.000Z", snapshot });
    store.apply({ name: "post-message", args: { room: "owners", body: "Please add a map" } }, { author: seat });
    expect(messagesIn(store.graph as never, "owners").map((one) => one.body)).toEqual(["Please add a map"]);
    expect(() => store.apply(jotCall("note:t"), { author: seat })).toThrow(/sign in/i);
  });
});

describe("graview check, on an app served by its link that declares no permissions", () => {
  const app = defineApp({ name: "Notes", schema, mutations: mutations as never });

  it("notes that people by its link can only read, and how to let them act", () => {
    const found = checkApp(app as never, { visitors: true }).findings.filter((one) => one.code === "no-policy-visitors-read");
    expect(found).toHaveLength(1);
    expect(found[0]!.severity).toBe("note");
    expect(found[0]!.message).toMatch(/read/);
    expect(found[0]!.fix).toMatch(/visitors: true/);
  });

  it("says nothing where the host does not serve it by its link", () => {
    expect(checkApp(app as never, { visitors: false }).findings.some((one) => one.code === "no-policy-visitors-read")).toBe(false);
  });
});
