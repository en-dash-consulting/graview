import { describe, expect, it } from "vitest";
import { createSchema, defineApp, defineMutation, defineNode, Store, z, type AnySchema, type Principal } from "../../src/index.js";
import { checkApp, compileDocument } from "../../src/check.js";
import { foldDigests } from "../../src/history.js";
import { AI_ROOM_ACTS, HIDE_MESSAGE, messagesIn, SET_REQUEST_STATUS } from "../../src/rooms.js";

/*
 * AN APP KEEPS ITS OWN ACT BY A NAME THE FRAMEWORK ONCE TOOK (Graview HQ
 * feature:f-framework-act-names-never-break-apps). 0.2.25 gave Talk two
 * acts by plain names, `set-request-status` and `hide-message`, and made an
 * app's own act by either name an error, so an app that already declared
 * one of these names stopped compiling. The framework's acts on a room to
 * the owners now take a name in its own form, `graview:<name>`, which an
 * app's act cannot take, so an app's own act by the plain name compiles and
 * runs as the app's, and Talk's acts run under their own names beside it.
 */

const dataRequest = defineNode("data-request", {
  fields: z.object({ label: z.string().min(1), status: z.optional(z.enum(["open", "running", "done"])), result: z.optional(z.string()), hidden: z.optional(z.boolean()) }),
  plural: "Data requests",
});
const schema = createSchema([dataRequest]);
const addRequest = defineMutation("add-data-request", {
  title: "Ask for data",
  description: "Ask for a piece of data to be fetched.",
  creates: ["data-request"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "data-request"), kind: "data-request", label: args.label } as never);
  },
});
const ownStatus = defineMutation("set-request-status", {
  title: "Say where the data request stands",
  description: "Mark a data request open, running or done, with what it found.",
  subject: { kinds: ["data-request"], arg: "id" },
  writes: ["status", "result"],
  input: z.object({ id: z.string(), status: z.enum(["open", "running", "done"]), result: z.optional(z.string()) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { status: args.status, ...(args.result !== undefined ? { result: args.result } : {}) } as never);
  },
});
const ownHide = defineMutation("hide-message", {
  title: "Hide the data request",
  description: "Keep a data request out of the list.",
  subject: { kinds: ["data-request"], arg: "id" },
  writes: ["hidden"],
  input: z.object({ id: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { hidden: true } as never);
  },
});
const policy = {
  grants: [
    { roles: ["owner", "planner"], mutations: "*" as const },
    { roles: ["viewer"], mutations: ["add-data-request"] },
  ],
};
const app = defineApp({ name: "data-desk", schema, mutations: [addRequest, ownStatus, ownHide] as never, policy });

const host: Principal = { kind: "system" };
const olive: Principal = { kind: "human", id: "user:olive", name: "Olive", roles: ["owner"] };
const pat: Principal = { kind: "human", id: "user:pat", name: "Pat", roles: ["planner"] };
const vic: Principal = { kind: "human", id: "user:vic", name: "Vic", roles: ["viewer"] };

function open() {
  let clock = 0;
  return new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, now: () => `2026-12-04T10:00:${String(clock++).padStart(2, "0")}.000Z`, talk: true });
}

const asked = (store: Store<AnySchema>) => store.graph.nodesOfKind("data-request" as never)[0] as unknown as { readonly id: string; readonly status?: string; readonly result?: string; readonly hidden?: boolean };

describe("the framework's acts on a room to the owners", () => {
  it("take names in the framework's own form, which no app's act can take", () => {
    expect(SET_REQUEST_STATUS).toBe("graview:set-request-status");
    expect(HIDE_MESSAGE).toBe("graview:hide-message");
    expect(AI_ROOM_ACTS).toContain(SET_REQUEST_STATUS);
    expect(AI_ROOM_ACTS).toContain(HIDE_MESSAGE);
    expect(AI_ROOM_ACTS).not.toContain("set-request-status");
    expect(AI_ROOM_ACTS).not.toContain("hide-message");
  });
});

describe("an app that declares its own set-request-status and hide-message", () => {
  it("compiles with no error from graview check", () => {
    const findings = checkApp(app).findings;
    expect(findings.filter((finding) => finding.severity === "error")).toEqual([]);
    expect(findings.map((finding) => finding.code)).not.toContain("ai-act-taken");
  });

  it("compiles as a document with no error", () => {
    const document = {
      format: "graview-document",
      formatVersion: 1,
      name: "Data desk",
      kinds: { "data-request": { fields: { label: { type: "string", required: true }, status: { type: "enum", options: ["open", "running", "done"] }, result: { type: "string" } } } },
      acts: {
        "add-data-request": { title: "Ask for data", description: "Ask for a piece of data to be fetched.", creates: "data-request" },
        "set-request-status": { title: "Say where the data request stands", description: "Mark a data request done, with what it found.", on: "data-request", args: { result: { type: "string" } }, effects: [{ set: { status: "done", result: "$result" } }] },
        "hide-message": { title: "Close the data request", description: "Mark a data request done.", on: "data-request", effects: [{ set: { status: "done" } }] },
      },
    };
    const compiled = compileDocument(document as never);
    expect(compiled.findings.filter((finding) => finding.severity === "error").map((finding) => `${finding.code}: ${finding.message}`)).toEqual([]);
    expect(compiled.ok).toBe(true);
  });

  it("runs the app's own act by that name, never Talk's", () => {
    const store = open();
    store.apply({ name: "add-data-request", args: { label: "Last quarter's sales" } }, { author: olive });
    store.apply({ name: "set-request-status", args: { id: asked(store).id, status: "done", result: "42 rows" } }, { author: olive });
    expect(asked(store).status).toBe("done");
    expect(asked(store).result).toBe("42 rows");
    store.apply({ name: "hide-message", args: { id: asked(store).id } }, { author: pat });
    expect(asked(store).hidden).toBe(true);
    // Offered among the app's acts, as any of its own is.
    const offered = store.permittedMutations(olive).map((act) => act.name);
    expect(offered).toContain("set-request-status");
    expect(offered).toContain("hide-message");
    expect(offered).not.toContain(SET_REQUEST_STATUS);
    expect(offered).not.toContain(HIDE_MESSAGE);
  });

  it("keeps Talk's request status and hide working under the framework's names", () => {
    const store = open();
    store.apply({ name: "post-message", args: { room: "owners", body: "Please add a region field" } }, { author: vic });
    const message = messagesIn(store.graph as never, "owners")[0]!;
    store.apply({ name: SET_REQUEST_STATUS, args: { id: message.id, status: "planned" } }, { author: host });
    expect(messagesIn(store.graph as never, "owners")[0]?.status).toBe("planned");
    store.apply({ name: SET_REQUEST_STATUS, args: { id: message.id, status: "done" } }, { author: olive });
    expect(messagesIn(store.graph as never, "owners")[0]?.status).toBe("done");
    store.apply({ name: HIDE_MESSAGE, args: { id: message.id } }, { author: host });
    expect(messagesIn(store.graph as never, "owners")[0]?.hidden).toBe(true);
  });
});

describe("request status and hide on a room to the owners", () => {
  it("are the owners' only: a member whose role has a whole grant but who is no owner is refused", () => {
    const store = open();
    store.apply({ name: "post-message", args: { room: "owners", body: "Please add a region field" } }, { author: vic });
    const message = messagesIn(store.graph as never, "owners")[0]!;
    expect(() => store.apply({ name: SET_REQUEST_STATUS, args: { id: message.id, status: "done" } }, { author: pat })).toThrow(/owners/);
    expect(() => store.apply({ name: HIDE_MESSAGE, args: { id: message.id } }, { author: pat })).toThrow(/owners/);
    expect(messagesIn(store.graph as never, "owners")[0]?.status).toBeUndefined();
    expect(messagesIn(store.graph as never, "owners")[0]?.hidden).toBeUndefined();
    store.apply({ name: HIDE_MESSAGE, args: { id: message.id } }, { author: olive });
    expect(messagesIn(store.graph as never, "owners")[0]?.hidden).toBe(true);
  });
});

describe("a name the framework still reserves", () => {
  const named = (name: string) =>
    defineApp({ name: "plain", schema, mutations: [addRequest, defineMutation(name, { title: "Mine", description: "An act of my own.", input: z.object({}), apply() {} })] as never });

  it("is refused in the framework's own form, which no app could already be using", () => {
    const codes = checkApp(named("graview:do-it")).findings.filter((finding) => finding.severity === "error").map((finding) => finding.code);
    expect(codes).toContain("ai-act-taken");
  });

  it("is refused for the plain names refused since they were reserved", () => {
    for (const name of ["keep-ai-turn", "settle-ai-turn", "share-conversation", "set-message-intent"]) {
      const codes = checkApp(named(name)).findings.filter((finding) => finding.severity === "error").map((finding) => finding.code);
      expect(codes).toContain("ai-act-taken");
    }
  });
});

describe("Activity's digest over ops logged under 0.2.25's names", () => {
  const renamed = (store: Store<AnySchema>, from: string, to: string) =>
    store.batches().map((batch) => ({ ...batch, ops: batch.ops.map((op) => (op.mutation?.name === from ? { ...op, mutation: { ...op.mutation, name: to } } : op)) }));

  it("leaves Talk's request status, logged under its plain name, to the room where the app declares no act by that name", () => {
    const plain = defineApp({ name: "plain", schema, mutations: [addRequest] as never });
    const store = new Store<AnySchema>({ schema: plain.schema, mutations: plain.mutations as never, talk: true });
    store.apply({ name: "post-message", args: { room: "owners", body: "Please add a region field" } }, { author: vic });
    store.apply({ name: SET_REQUEST_STATUS, args: { id: messagesIn(store.graph as never, "owners")[0]!.id, status: "planned" } }, { author: host });
    const rows = foldDigests(renamed(store, SET_REQUEST_STATUS, "set-request-status"), (id) => store.log.get(id), (name) => store.declaredAct(name));
    expect(rows).toEqual([]);
  });

  it("lists the app's own act by that name as a row", () => {
    const store = open();
    store.apply({ name: "add-data-request", args: { label: "Last quarter's sales" } }, { author: olive });
    store.apply({ name: "set-request-status", args: { id: asked(store).id, status: "done" } }, { author: olive });
    const rows = foldDigests(store.batches(), (id) => store.log.get(id), (name) => store.declaredAct(name));
    expect(rows.flatMap((row) => ("batch" in row ? [row.batch.ops[0]?.mutation?.name] : []))).toContain("set-request-status");
  });
});
