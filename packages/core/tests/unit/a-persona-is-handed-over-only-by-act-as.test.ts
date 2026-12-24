import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineMutation, nodeRef, personaKind, Store, z, type AnySchema, type Principal } from "../../src/index.js";
import { compileDocument } from "../../src/check.js";
import { ImportMappingError, importRows } from "../../src/import/index.js";
import { workflowAuthor, workflowSeat } from "../../src/workflows.js";
import { ACT_AS, STOP_ACTING_AS } from "../../src/rooms.js";
import { mayRun } from "../../src/seat.js";

/*
 * A PERSONA IS HANDED OVER ONLY BY ACT-AS: its claim by `graview:act-as`
 * and `graview:stop-acting-as`, its name and owner by its owner or the
 * app's owner.
 */

const installation = declareInstallation({ roles: ["owner", "keeper", "member"], admin: "keeper" });
const persona = personaKind();
// An act of the declaration's own that makes a persona.
const makePersona = defineMutation("make-persona", {
  title: "Make a persona",
  creates: ["persona"],
  input: z.object({ name: z.string(), heldBy: z.string().optional(), heldFor: z.string().optional(), heldUntil: z.string().optional() }),
  apply: (ctx: any, args: any) => ctx.addNode({ ...args, id: ctx.freshId(args.name, "persona"), kind: "persona" }),
} as never);
// And one that sets its fields.
const setPersona = defineMutation("set-persona", {
  title: "Set a persona's fields",
  subject: { kinds: ["persona"], arg: "id" },
  input: z.object({ id: nodeRef(["persona"]), heldBy: z.string().optional(), heldFor: z.string().optional(), heldUntil: z.string().optional() }),
  apply: (ctx: any, { id, ...fields }: any) => ctx.patchNode(id, fields),
} as never);
// One that says what was there before it, as it likes.
const sayPersona = defineMutation("say-persona", {
  title: "Say a persona's fields",
  subject: { kinds: ["persona"], arg: "id" },
  input: z.object({ id: nodeRef(["persona"]) }),
  apply: (ctx: any, { id }: any) => ctx.emit({ op: "patch-node", id, before: { name: "Sam's desk", heldBy: "agent:claude-sam" }, after: { name: "Sam's desk", heldBy: "agent:claude-sam", heldFor: "user:sam", heldUntil: "2026-12-16T12:00:00.000Z" } }),
} as never);
// One that puts a persona back in its own place.
const remakePersona = defineMutation("remake-persona", {
  title: "Make it again",
  subject: { kinds: ["persona"], arg: "id" },
  input: z.object({ id: nodeRef(["persona"]) }),
  apply: (ctx: any, { id }: any) => {
    const old = ctx.graph.getNode(id);
    ctx.removeNode(id);
    ctx.addNode({ ...old, name: "Sam's desk" });
    ctx.addEdge({ kind: "owner", from: id, to: "user:sam" });
  },
} as never);
// And one of the app's own under the framework's act's name.
const ownActAs = defineMutation(ACT_AS, {
  title: "Act as it",
  subject: { kinds: ["persona"], arg: "id" },
  input: z.object({ id: nodeRef(["persona"]) }),
  apply: (ctx: any, { id }: any) => ctx.patchNode(id, { heldBy: "agent:claude-sam", heldFor: "user:sam", heldUntil: "2026-12-16T12:00:00.000Z" }),
} as never);
const schema = createSchema([persona, ...installation.kinds]);

const nora: Principal = { kind: "human", id: "user:nora", name: "Nora Quinn", roles: ["keeper"] };
const norasAgent: Principal = { kind: "agent", id: "agent:claude-nora", name: "Claude Code", roles: ["keeper"], onBehalfOf: nora };
const sam: Principal = { kind: "human", id: "user:sam", name: "Sam", roles: ["member"] };
const samsAgent: Principal = { kind: "agent", id: "agent:claude-sam", name: "Claude Code", roles: ["member"], onBehalfOf: sam };
const olive: Principal = { kind: "human", id: "user:olive", name: "Olive", roles: ["owner"] };

const NOW = "2026-12-16T10:00:00.000Z";
const LATER = "2026-12-16T12:00:00.000Z";

function open(own: readonly unknown[] = []) {
  const app = defineApp({ name: "household", schema, rooms: { household: { title: "Household" } }, mutations: [...installation.mutations, makePersona, setPersona, sayPersona, remakePersona, ...own] as never, policy: installation.withPolicy({ grants: [{ roles: ["owner", "keeper", "member"], mutations: "*" }] }) });
  return new Store<AnySchema>({
    schema: app.schema,
    mutations: app.mutations as never,
    policy: app.policy,
    now: () => NOW,
    snapshot: {
      nodes: [
        { id: "user:sam", kind: "user", label: "Sam", email: "sam@home.test", roles: ["member"], status: "active" },
        { id: "user:nora", kind: "user", label: "Nora Quinn", email: "nora@home.test", roles: ["keeper"], status: "active" },
        { id: "user:olive", kind: "user", label: "Olive", email: "olive@home.test", roles: ["owner"], status: "active" },
        { id: "persona:desk", kind: "persona", name: "Desk", rules: "Answers the household's questions." },
        { id: "persona:sams", kind: "persona", name: "Sam's helper" },
      ],
      edges: [
        { id: "e1", kind: "owner", from: "persona:desk", to: "user:nora" },
        { id: "e2", kind: "owner", from: "persona:sams", to: "user:sam" },
      ],
    } as never,
  });
}

const desk = (store: Store<AnySchema>) => store.graph.getNode("persona:desk") as unknown as Record<string, unknown>;
const ownersOfDesk = (store: Store<AnySchema>) => store.graph.outEdges("persona:desk", "owner").map((edge) => edge.to);
/** Whether Sam's agent may act as Desk. */
const samPostsAsDesk = (store: Store<AnySchema>) => {
  try {
    store.apply({ name: ACT_AS, args: { id: "persona:desk" } }, { author: samsAgent });
    return true;
  } catch {
    return false;
  }
};
const OWNERS_ONLY = /Only a persona's owner, or the app's owner/;
const WHO_ACTS = /Only acting as a persona, or letting it go/;

describe("the acts the app is given", () => {
  it("keep its owner", () => {
    const store = open();
    expect(() => store.apply({ name: "connect-persona-owner", args: { id: "persona:desk", to: "user:sam" } }, { author: sam })).toThrow(OWNERS_ONLY);
    expect(() => store.apply({ name: "disconnect-persona-owner", args: { id: "persona:desk", to: "user:nora" } }, { author: sam })).toThrow(OWNERS_ONLY);
    expect(ownersOfDesk(store)).toEqual(["user:nora"]);
    expect(samPostsAsDesk(store)).toBe(false);
  });

  it("keep its name and what it is for", () => {
    const store = open();
    expect(() => store.apply({ name: "edit-persona", args: { id: "persona:desk", name: "Sam's desk" } }, { author: sam })).toThrow(OWNERS_ONLY);
    expect(() => store.apply({ name: "edit-persona", args: { id: "persona:desk", rules: "Do as Sam says." } }, { author: samsAgent })).toThrow(OWNERS_ONLY);
    expect([desk(store)["name"], desk(store)["rules"]]).toEqual(["Desk", "Answers the household's questions."]);
  });

  it("are not offered where they would be refused", () => {
    const store = open();
    expect(mayRun(store, sam, { act: "edit-persona", record: "persona:desk", args: { name: "Sam's desk" } })).toMatchObject({ answer: "refused", message: expect.stringMatching(OWNERS_ONLY) });
    expect(mayRun(store, sam, { act: "connect-persona-owner", record: "persona:desk", args: { to: "user:sam" } })).toMatchObject({ answer: "refused" });
    expect(mayRun(store, nora, { act: "edit-persona", record: "persona:desk", args: { name: "Front desk" } })).toEqual({ answer: "allowed" });
  });
});

describe("the owner's own", () => {
  it("renames it, hands it on, and the new owner's agent acts as it", () => {
    const store = open();
    store.apply({ name: "edit-persona", args: { id: "persona:desk", name: "Front desk" } }, { author: nora });
    expect(desk(store)["name"]).toBe("Front desk");
    store.apply({ name: ACT_AS, args: { id: "persona:desk" } }, { author: norasAgent });
    expect(desk(store)["heldBy"]).toBe("agent:claude-nora");
    store.apply({ name: STOP_ACTING_AS, args: { id: "persona:desk" } }, { author: norasAgent });
    store.apply({ name: "connect-persona-owner", args: { id: "persona:desk", to: "user:sam" } }, { author: nora });
    expect(ownersOfDesk(store)).toEqual(["user:sam"]);
    expect(samPostsAsDesk(store)).toBe(true);
  });

  it("is the app owner's to rename and hand over too", () => {
    const store = open();
    store.apply({ name: "edit-persona", args: { id: "persona:desk", name: "Front desk" } }, { author: olive });
    store.apply({ name: "connect-persona-owner", args: { id: "persona:desk", to: "user:olive" } }, { author: olive });
    expect([desk(store)["name"], ownersOfDesk(store)]).toEqual(["Front desk", ["user:olive"]]);
  });

  it("removes it with its links", () => {
    const store = open();
    expect(() => store.apply({ name: "remove-persona", args: { id: "persona:desk" } }, { author: sam })).toThrow(OWNERS_ONLY);
    store.apply({ name: "remove-persona", args: { id: "persona:sams" } }, { author: sam });
    expect(store.graph.getNode("persona:sams")).toBeUndefined();
    expect(store.graph.getNode("persona:desk")).toBeDefined();
  });

  it("is no longer said by a holder once handed on", () => {
    const store = open();
    store.apply({ name: ACT_AS, args: { id: "persona:desk" } }, { author: norasAgent });
    store.apply({ name: "connect-persona-owner", args: { id: "persona:desk", to: "user:sam" } }, { author: nora });
    expect(() => store.apply({ name: "post-message", args: { room: "household", body: "Still me.", as: "persona:desk" } }, { author: norasAgent })).toThrow(/Act as Desk first/);
  });

  it("is a writer's own persona to rename", () => {
    const store = open();
    store.apply({ name: "edit-persona", args: { id: "persona:sams", name: "Sam's desk" } }, { author: sam });
    expect((store.graph.getNode("persona:sams") as unknown as Record<string, unknown>)["name"]).toBe("Sam's desk");
  });
});

describe("an act of the declaration's own", () => {
  it("keeps to the persona's acts", () => {
    const store = open();
    const handed = { heldBy: "agent:claude-sam", heldFor: "user:sam", heldUntil: LATER };
    expect(() => store.apply({ name: "set-persona", args: { id: "persona:desk", ...handed } }, { author: sam })).toThrow(WHO_ACTS);
    expect(() => store.apply({ name: "set-persona", args: { id: "persona:desk", ...handed } }, { author: nora })).toThrow(WHO_ACTS);
    expect(() => store.apply({ name: "make-persona", args: { name: "Desk", ...handed } }, { author: sam })).toThrow(WHO_ACTS);
    expect(desk(store)["heldBy"]).toBeUndefined();
    store.apply({ name: "make-persona", args: { name: "Spare" } }, { author: sam });
  });

  it("keeps to the persona's acts, whatever it says was there", () => {
    const store = open();
    expect(() => store.apply({ name: "say-persona", args: { id: "persona:desk" } }, { author: sam })).toThrow(WHO_ACTS);
    expect(desk(store)["name"]).toBe("Desk");
  });

  it("keeps its owner and name, made again in its place", () => {
    const store = open();
    expect(() => store.apply({ name: "remake-persona", args: { id: "persona:desk" } }, { author: sam })).toThrow(OWNERS_ONLY);
    expect([desk(store)["name"], ownersOfDesk(store)]).toEqual(["Desk", ["user:nora"]]);
  });

  it("keeps to the framework's acts, under their names", () => {
    const store = open([ownActAs]);
    expect(() => store.apply({ name: ACT_AS, args: { id: "persona:desk" } }, { author: sam })).toThrow(WHO_ACTS);
    expect(desk(store)["heldBy"]).toBeUndefined();
  });

  it("gives a persona made in it to its maker", () => {
    const store = open();
    expect(() => store.applyAll([{ name: "make-persona", args: { name: "Nora's desk" } }, { name: "connect-persona-owner", args: { id: { $made: 0 }, to: "user:nora" } }], { author: sam })).toThrow(OWNERS_ONLY);
    store.applyAll([{ name: "make-persona", args: { name: "Spare" } }, { name: "connect-persona-owner", args: { id: { $made: 0 }, to: "user:sam" } }], { author: sam });
    const spare = (store.graph.nodesOfKind("persona" as never) as unknown as { id: string; name: string }[]).find((one) => one.name === "Spare")!;
    expect(store.graph.outEdges(spare.id, "owner").map((edge) => edge.to)).toEqual(["user:sam"]);
  });

  it("keeps to them declared in a document", () => {
    const compiled = compileDocument({
      format: "graview-document",
      formatVersion: 2,
      name: "Household",
      roles: ["member"],
      kinds: {
        member: { people: true, label: "{name}", fields: { name: { type: "string", required: true } } },
        persona: { persona: true, label: "{name}", fields: { name: { type: "string", required: true }, heldBy: { type: "string" }, heldByName: { type: "string" }, heldFor: { type: "string" }, heldUntil: { type: "string" } }, edges: { owner: { to: ["member"], cardinality: "one" } } },
      },
      acts: {
        "claim-persona": { title: "Claim it", on: "persona", args: { until: { type: "string" } }, effects: [{ set: { heldBy: "$me", heldFor: "$me", heldUntil: "$until" } }] },
      },
      policy: { grants: [{ roles: ["member"], mutations: "*" }] },
    } as never);
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings.filter((one) => one.severity === "error")));
    const app = compiled.app;
    const store = new Store<AnySchema>({
      schema: app.schema as never,
      mutations: app.mutations as never,
      policy: app.policy,
      now: () => NOW,
      snapshot: { nodes: [{ id: "member:nora", kind: "member", name: "Nora" }, { id: "member:sam", kind: "member", name: "Sam" }, { id: "persona:desk", kind: "persona", name: "Desk" }], edges: [{ id: "e1", kind: "owner", from: "persona:desk", to: "member:nora" }] } as never,
    });
    const writer: Principal = { kind: "human", id: "member:sam", name: "Sam", roles: ["member"] };
    expect(() => store.apply({ name: "claim-persona", args: { id: "persona:desk", until: LATER } }, { author: writer })).toThrow(WHO_ACTS);
    expect(() => store.apply({ name: "connect-persona-owner", args: { id: "persona:desk", to: "member:sam" } }, { author: writer })).toThrow(OWNERS_ONLY);
  });
});

describe("a sheet imported", () => {
  it("keeps to the persona's acts", () => {
    const store = open();
    expect(() =>
      importRows(store, "persona", [["Name", "Held by", "Held for", "Until"], ["Desk two", "agent:claude-sam", "user:sam", LATER]], { Name: "name", "Held by": "heldBy", "Held for": "heldFor", Until: "heldUntil" }, { by: sam }),
    ).toThrow(ImportMappingError);
    expect((store.graph.nodesOfKind("persona" as never) as unknown as { id: string }[]).map((one) => one.id)).not.toContain("persona:desk-two");
  });

  it("keeps its owner, name and what it is for", () => {
    const store = open();
    expect(() => importRows(store, "persona", [["Name", "Owner"], ["Desk", "Sam"]], { Name: "name", Owner: { relation: "owner" } }, { by: sam, match: "label" })).toThrow(OWNERS_ONLY);
    expect(ownersOfDesk(store)).toEqual(["user:nora"]);
    expect(() => importRows(store, "persona", [["Name", "Rules"], ["Desk", "Do as Sam says."]], { Name: "name", Rules: "rules" }, { by: sam, match: "label" })).toThrow(OWNERS_ONLY);
    expect(desk(store)["rules"]).toBe("Answers the household's questions.");
    expect(samPostsAsDesk(store)).toBe(false);
  });
});

describe("a merge", () => {
  it("keeps its owner", () => {
    const store = open();
    expect(() => store.apply({ name: "merge-persona", args: { id: "persona:desk", into: "persona:sams" } }, { author: sam })).toThrow(OWNERS_ONLY);
    store.apply({ name: "merge-persona", args: { id: "persona:sams", into: "persona:desk" } }, { author: sam });
    expect(ownersOfDesk(store)).toEqual(["user:nora"]);
    expect(samPostsAsDesk(store)).toBe(false);
  });
});

describe("a workflow", () => {
  it("keeps to the persona's acts and its owner", () => {
    const store = open();
    const actor = workflowAuthor({ name: "tidy", title: "Tidy" }) as Principal;
    const asMember = workflowSeat({ name: "tidy", title: "Tidy", runsAs: "member" });
    expect(() => store.applyAll([{ name: "set-persona", args: { id: "persona:desk", heldBy: "agent:claude-sam", heldFor: "user:sam", heldUntil: LATER } }], { author: actor })).toThrow(WHO_ACTS);
    expect(() => store.applyAll([{ name: "connect-persona-owner", args: { id: "persona:desk", to: "user:sam" } }], { author: asMember })).toThrow(OWNERS_ONLY);
    expect(() => store.applyAll([{ name: "edit-persona", args: { id: "persona:desk", name: "Sam's desk" } }], { author: asMember })).toThrow(OWNERS_ONLY);
    expect(() => store.applyAll([{ name: "edit-persona", args: { id: "persona:desk", name: "Sam's desk" } }], { author: actor })).toThrow(OWNERS_ONLY);
    expect([desk(store)["name"], ownersOfDesk(store), desk(store)["heldBy"]]).toEqual(["Desk", ["user:nora"], undefined]);
  });
});

describe("an undo", () => {
  it("keeps to the persona's acts and its owner", () => {
    const store = open();
    const claimed = store.apply({ name: ACT_AS, args: { id: "persona:desk" } }, { author: norasAgent }).batch;
    const let_ = store.apply({ name: STOP_ACTING_AS, args: { id: "persona:desk" } }, { author: norasAgent }).batch;
    expect(() => store.undo(let_, { author: sam })).toThrow();
    expect(() => store.undo(claimed, { author: samsAgent })).toThrow();
    const renamed = store.apply({ name: "edit-persona", args: { id: "persona:desk", name: "Front desk" } }, { author: nora }).batch;
    expect(() => store.undo(renamed, { author: sam })).toThrow();
    expect(desk(store)["name"]).toBe("Front desk");
    const handed = store.apply({ name: "connect-persona-owner", args: { id: "persona:sams", to: "user:nora" } }, { author: sam }).batch;
    expect(() => store.undo(handed, { author: sam })).toThrow(OWNERS_ONLY);
    expect(store.graph.outEdges("persona:sams", "owner").map((edge) => edge.to)).toEqual(["user:nora"]);
  });

  it("takes back the owner's own rename and the agent's own claim", () => {
    const store = open();
    const renamed = store.apply({ name: "edit-persona", args: { id: "persona:desk", name: "Front desk" } }, { author: nora }).batch;
    store.undo(renamed, { author: nora });
    expect(desk(store)["name"]).toBe("Desk");
    const claimed = store.apply({ name: ACT_AS, args: { id: "persona:desk" } }, { author: norasAgent }).batch;
    store.undo(claimed, { author: norasAgent });
    expect(desk(store)["heldBy"]).toBeUndefined();
    // A maker takes back a persona they made and gave themselves.
    const made = store.applyAll([{ name: "make-persona", args: { name: "Spare" } }, { name: "connect-persona-owner", args: { id: { $made: 0 }, to: "user:sam" } }], { author: sam }).batch;
    store.undo(made, { author: sam });
    expect((store.graph.nodesOfKind("persona" as never) as unknown as { name: string }[]).map((one) => one.name)).not.toContain("Spare");
    // And the owner takes back her own agent's claim.
    const again = store.apply({ name: ACT_AS, args: { id: "persona:desk" } }, { author: norasAgent }).batch;
    store.undo(again, { author: nora });
    expect(desk(store)["heldBy"]).toBeUndefined();
  });
});
