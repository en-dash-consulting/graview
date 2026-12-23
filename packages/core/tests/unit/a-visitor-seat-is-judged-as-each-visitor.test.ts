import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkApp, compileDocument } from "../../src/check.js";
import { bindSchema, createSchema, declareInstallation, defineApp, defineNode, meIn, meOf, nodeRef, Store, z, type AnySchema, type Policy, type Principal } from "../../src/index.js";
import { ActRefusal } from "../../src/refused.js";
import { messagesIn } from "../../src/rooms.js";
import { makerOf } from "../../src/history.js";
import { compileDocumentWithoutCheck, editDocument } from "../../src/document/index.js";
import { viewsRefusedByPolicy } from "../../src/revisions.js";

/*
 * A VISITOR SEAT IS JUDGED AS EACH VISITOR. A host serves every signed-out
 * visitor as one seat and names the visitor behind it (`visitorKey`): an
 * act's `ctx.me` is that one visitor, so what one visitor did is not
 * another's; a seat that names no visitor is asked to sign in; and an act
 * done as its author's own record is not offered to it at all.
 */

const rsvp = defineNode("rsvp", { fields: z.object({ label: z.string(), by: z.string().optional() }), plural: "RSVPs" });
const schema = createSchema([rsvp]);
const { defineMutation } = bindSchema(schema);
const reply = defineMutation("reply", {
  title: "RSVP",
  creates: ["rsvp"],
  input: z.object({ id: z.string(), label: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "rsvp", label: args.label, by: ctx.me } as never);
  },
});
const withdraw = defineMutation("withdraw", {
  title: "Withdraw my RSVP",
  subject: { kinds: ["rsvp"], arg: "id" },
  writes: ["label"],
  input: z.object({ id: nodeRef(["rsvp"]) }),
  apply(ctx, args) {
    const node = ctx.graph.getNode(args.id) as unknown as { by?: string };
    if (node.by !== ctx.me) throw new ActRefusal("Only whoever replied withdraws it.", "forbidden");
    ctx.patchNode(args.id, { label: "withdrawn" } as never);
  },
});
const policy: Policy = { grants: [{ roles: "*", visitors: true, mutations: ["reply", "withdraw"] }], sees: [{ roles: "*", kinds: ["rsvp"] }] };
const seat: Principal = { kind: "human", id: "anonymous", roles: [], shared: true };
const keyed = (key: string): Principal => ({ ...seat, visitorKey: key });
const storeOf = () => new Store<AnySchema>({ schema, mutations: [reply, withdraw] as never, policy, now: () => "2026-12-22T12:00:00.000Z" });
const label = (store: Store<AnySchema>, id: string) => (store.graph.getNode(id) as unknown as { label: string }).label;

describe("who an act is done as, on the visitor seat", () => {
  it("is the one visitor the host names", () => {
    expect(meIn(schema, keyed("A"))).toBe(meOf(keyed("A")));
    expect(meOf(keyed("A"))).toMatch(/^visitor~[0-9a-f]{24}$/);
    expect(meOf(keyed("A"))).toBe(meOf(keyed("A")));
    // Never the host's key itself, which a value an act writes would serve to every reader.
    expect(meOf(keyed("secret-of-a"))).not.toContain("secret-of-a");
    expect(meIn(schema, keyed("A"))).not.toBe(meIn(schema, keyed("B")));
    expect(meIn(schema, seat)).toBeUndefined();
  });

  it("keeps one visitor's reply theirs: another visitor may not withdraw it, the same one may", () => {
    const store = storeOf();
    store.apply({ name: "reply", args: { id: "r:a", label: "A" } }, { author: keyed("A") });
    expect(() => store.apply({ name: "withdraw", args: { id: "r:a" } }, { author: keyed("B") })).toThrow(/Only whoever replied/);
    expect(label(store, "r:a")).toBe("A");
    store.apply({ name: "withdraw", args: { id: "r:a" } }, { author: keyed("A") });
    expect(label(store, "r:a")).toBe("withdrawn");
  });

  it("asks a seat that names no visitor to sign in", () => {
    const store = storeOf();
    expect(() => store.apply({ name: "reply", args: { id: "r:x", label: "X" } }, { author: seat })).toThrow(/sign in/i);
    expect(store.graph.has("r:x")).toBe(false);
  });

  it("leaves a person signed in as they were", () => {
    const store = storeOf();
    const ann: Principal = { kind: "human", id: "ann", roles: [] };
    store.apply({ name: "reply", args: { id: "r:ann", label: "Ann" } }, { author: ann });
    expect((store.graph.getNode("r:ann") as unknown as { by?: string }).by).toBe("ann");
    expect(() => store.apply({ name: "withdraw", args: { id: "r:ann" } }, { author: keyed("A") })).toThrow(/Only whoever replied/);
  });
});

describe("an act done as its author's own record", () => {
  const board = JSON.parse(readFileSync(new URL("../document/fixtures/idea-board.gdd.json", import.meta.url), "utf8"));
  board.policy.grants[0].visitors = true;
  const compiled = compileDocument(board);
  if (!compiled.ok) throw new Error("the idea board does not compile");
  const store = new Store<AnySchema>({ schema: compiled.app.schema, mutations: compiled.app.mutations as never, policy: compiled.app.policy!, snapshot: { nodes: [{ id: "idea:picnic", kind: "idea", title: "A picnic" }], edges: [] } as never });

  it("is not offered to the visitor seat, and is refused with a way in", () => {
    const offered = store.permittedMutations(keyed("A")).map((one) => one.name);
    expect(offered).not.toContain("vote-for");
    expect(store.permits({ name: "vote-for", args: { id: "idea:picnic" } }, keyed("A")).ok).toBe(false);
    expect(() => store.apply({ name: "vote-for", args: { id: "idea:picnic" } }, { author: keyed("A") })).toThrow(/sign in/i);
  });

  it("is still offered what is not done as anybody", () => {
    expect(store.permittedMutations(keyed("A")).map((one) => one.name)).toContain("add-idea");
  });
});

describe("Talk, on the visitor seat, in an app whose people are a kind", () => {
  const installation = declareInstallation({ roles: ["keeper", "member"], admin: "keeper" });
  const task = defineNode("task", { fields: z.object({ label: z.string().min(1) }), plural: "Tasks" });
  const app = defineApp({ name: "household", schema: createSchema([task, ...installation.kinds]), mutations: [...installation.mutations] as never, policy: installation.withPolicy({ grants: [{ roles: ["keeper"], mutations: "*" }] }) });
  const open = () =>
    new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, talk: { visitors: "limited" }, now: () => "2026-12-02T10:00:00.000Z", snapshot: { nodes: [], edges: [] } as never });

  it("posts a request the one visitor then changes, and another visitor may not", () => {
    const store = open();
    store.apply({ name: "post-message", args: { room: "owners", body: "Please add a map" } }, { author: keyed("A") });
    const [message] = messagesIn(store.graph as never, "owners");
    expect(message!.body).toBe("Please add a map");
    expect(() => store.apply({ name: "edit-message", args: { id: message!.id, body: "Changed" } }, { author: keyed("B") })).toThrow();
    store.apply({ name: "edit-message", args: { id: message!.id, body: "Please add a garden map" } }, { author: keyed("A") });
    expect(messagesIn(store.graph as never, "owners")[0]!.body).toBe("Please add a garden map");
  });
});

describe("who made a change, said to the visitor seat", () => {
  it("is you only for the same visitor, and a person for another", () => {
    expect(makerOf(keyed("A"), keyed("A"))).toBe("you");
    expect(makerOf(keyed("B"), keyed("A"))).toBe("person");
    expect(makerOf(seat, keyed("A"))).toBe("person");
    expect(makerOf(keyed("A"), seat)).toBe("person");
    expect(makerOf(keyed("A"), { kind: "human", id: "anonymous", roles: [] })).toBe("person");
  });
});

describe("a view drawn for visitors, judged by the policy alone", () => {
  const tasks = JSON.parse(readFileSync(new URL("../document/fixtures/tasks.gdd.json", import.meta.url), "utf8"));
  const VISITORS_DESK = { name: "desk", title: "The desk", attach: "task", cardinality: "many", acts: ["set-status"], roles: ["visitor"] } as const;
  const appWith = (grant: Record<string, unknown>) => {
    const compiled = compileDocumentWithoutCheck({ ...tasks, policy: { grants: [grant], sees: [{ roles: "*", kinds: ["task", "person"] }] } });
    if (!compiled.ok) throw new Error("the tasks document does not compile");
    return compiled.app as never;
  };

  it("is refused an act granted to everyone signed in", () => {
    expect(viewsRefusedByPolicy(appWith({ roles: "*", mutations: ["set-status"] }), [VISITORS_DESK as never]).map((one) => one.key)).toEqual(["view-act-refused:desk:set-status"]);
  });

  it("is let run an act granted to everyone, visitors too", () => {
    expect(viewsRefusedByPolicy(appWith({ roles: "*", visitors: true, mutations: ["set-status"] }), [VISITORS_DESK as never])).toEqual([]);
  });
});

describe("graview check, of whom a grant reaches", () => {
  const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" });
  const notes = createSchema([note]);
  const jot = bindSchema(notes).defineMutation("jot", {
    title: "Jot a note",
    creates: ["note"],
    input: z.object({ label: z.string() }),
    apply(ctx, args) {
      ctx.addNode({ id: ctx.freshId("note"), kind: "note", label: args.label } as never);
    },
  });
  const appWith = (grant: Policy["grants"][number], extra: Record<string, unknown> = {}) => defineApp({ name: "Notes", schema: notes, mutations: [jot] as never, policy: { grants: [grant], sees: [{ roles: "*", kinds: ["note"] }] }, ...extra } as never);
  const codes = (app: ReturnType<typeof appWith>, visitors?: boolean) => checkApp(app, visitors === undefined ? {} : { visitors }).findings.map((one) => one.code).filter((code) => /visitors/.test(code));

  it("says visitors on a grant to roles named reaches no visitor", () => {
    expect(codes(appWith({ roles: ["member"], mutations: ["jot"], visitors: true }, { policy: { roles: ["member"], grants: [{ roles: ["member"], mutations: ["jot"], visitors: true }] } }))).toContain("grant-visitors-not-everyone");
  });

  it("asks of a grant to everyone in an app that says how it is found, and not for a visitor's form alone", () => {
    expect(codes(appWith({ roles: "*", mutations: ["jot"] }, { findable: { search: true } }))).toContain("everyone-grant-visitors-unsaid");
    expect(codes(appWith({ roles: "*", mutations: ["jot"] }, { forms: { note: { act: "jot", title: "Leave a note" } } }))).not.toContain("everyone-grant-visitors-unsaid");
  });

  it("offers the edits that keep a document's grant to people signed in", () => {
    const board = JSON.parse(readFileSync(new URL("../document/fixtures/idea-board.gdd.json", import.meta.url), "utf8"));
    const compiled = compileDocument(board, { visitors: true });
    const finding = compiled.findings.find((one) => one.code === "check:everyone-grant-visitors-unsaid");
    expect(finding?.edits).toBeDefined();
    const edited = editDocument(board, finding!.edits as never);
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;
    expect(edited.document.policy?.grants.some((grant) => grant.roles === "*" && grant.visitors === false && JSON.stringify(grant.mutations) === JSON.stringify(["add-idea", "vote-for", "champion"]))).toBe(true);
    const again = compileDocument(edited.document, { visitors: true });
    expect(again.findings.filter((one) => one.code === "check:everyone-grant-visitors-unsaid")).toHaveLength(0);
  });
});

describe("a person signed in who came by the app's link and is not a member", () => {
  const onTheLink: Principal = { kind: "human", id: "zed", roles: [], linkVisitor: true };
  const member: Principal = { kind: "human", id: "ann", roles: [] };
  const open = (visitors?: boolean) =>
    new Store<AnySchema>({ schema, mutations: [reply, withdraw] as never, policy: { grants: [{ roles: "*", mutations: ["reply"], ...(visitors === undefined ? {} : { visitors }) }], sees: [{ roles: "*", kinds: ["rsvp"] }] } });
  const call = { name: "reply", args: { id: "r:z", label: "Z" } };

  it("reads, and runs no act granted to everyone that does not say visitors", () => {
    expect(open().permits(call, onTheLink).ok).toBe(false);
    expect(open(false).permits(call, onTheLink).ok).toBe(false);
    expect(open().permittedMutations(onTheLink).map((one) => one.name)).not.toContain("reply");
    expect(() => open().apply(call, { author: onTheLink })).toThrow(/members/);
  });

  it("runs one that says visitors: true", () => {
    expect(open(true).permits(call, onTheLink).ok).toBe(true);
  });

  it("leaves a member reached either way", () => {
    expect(open().permits(call, member).ok).toBe(true);
    expect(open(true).permits(call, member).ok).toBe(true);
  });
});

describe("a derived edit riding a grant to everyone, visitors too", () => {
  const board = JSON.parse(readFileSync(new URL("../document/fixtures/idea-board.gdd.json", import.meta.url), "utf8"));
  board.policy.grants[0].visitors = true;
  const compiled = compileDocument(board);
  if (!compiled.ok) throw new Error("the idea board does not compile");
  const open = () => new Store<AnySchema>({ schema: compiled.app.schema, mutations: compiled.app.mutations as never, policy: compiled.app.policy!, snapshot: { nodes: [], edges: [] } as never });

  it("is not offered to the visitor seat, and is refused with a way in", () => {
    const store = open();
    const offered = store.permittedMutations(keyed("A")).map((one) => one.name);
    expect(offered).toContain("add-idea");
    expect(offered.filter((name) => /^(edit|remove|archive|merge)-idea$/.test(name))).toEqual([]);
    const made = store.apply({ name: "add-idea", args: { title: "Mine" } } as never, { author: keyed("A") });
    const id = (store.log.all().find((op) => op.batch === made.batch)!.primitives.find((one) => one.op === "add-node") as { node: { id: string } }).node.id;
    const verdict = store.permits({ name: "edit-idea", args: { id, title: "Ours" } }, keyed("A"));
    expect(verdict.ok).toBe(false);
    expect(verdict.ok ? "" : verdict.refusal.message).toMatch(/sign in/);
  });
});
