import "@graview/core/serving";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import "../../src/field-sight.js";
import { pastOf } from "../../src/past.js";
import { suggest } from "../../src/tidying.js";
import { CHANGED_SINCE } from "../../src/store/undo.js";
import { openPortStore } from "../../src/storage/port-store.js";
import { memoryPort } from "../../src/storage/memory.js";
import { historyPage } from "../../src/storage/history.js";
import { trimLog } from "../../src/storage/trim.js";
import "../../src/typing.js";
import { bindSchema, createSchema, defineNode, isWithheld, TYPE_TEXT, logSeenBy, nodeRef, redact, seatLens, Store, type AnySchema, type Operation, type Policy, type Principal } from "../../src/index.js";

/*
 * Security and reliability fixes.
 */
const note = defineNode("note", {
  fields: z.object({ label: z.string(), status: z.enum(["open", "private"]), body: z.string().max(5000).optional() }),
  plural: "Notes",
});
const define = (schema: AnySchema) => bindSchema(schema).defineMutation;
function mutationsOf(schema: AnySchema) {
  const make = define(schema);
  return [
    make("add-note", {
      title: "Add a note",
      creates: ["note"],
      input: z.object({ id: z.string(), label: z.string(), status: z.enum(["open", "private"]), body: z.string().optional() }),
      apply(ctx, args) {
        ctx.addNode({ id: args.id, kind: "note", label: args.label, status: args.status, ...(args.body !== undefined ? { body: args.body } : {}) } as never);
      },
    }),
    make("edit-note", {
      title: "Edit a note",
      subject: { kinds: ["note"], arg: "id" },
      input: z.object({ id: nodeRef(["note"]), label: z.string().optional(), body: z.string().optional() }),
      apply(ctx, args) {
        ctx.patchNode(args.id, { ...(args.label !== undefined ? { label: args.label } : {}), ...(args.body !== undefined ? { body: args.body } : {}) } as never);
      },
    }),
    make("remove-note", {
      title: "Remove a note",
      subject: { kinds: ["note"], arg: "id" },
      input: z.object({ id: nodeRef(["note"]) }),
      apply(ctx, args) {
        ctx.removeNode(args.id);
      },
    }),
  ];
}

const pat: Principal = { kind: "human", id: "acct-pat", name: "Pat", roles: ["editor"] };
const owner: Principal = { kind: "human", id: "acct-oli", name: "Oli", roles: ["owner"] };
const reader: Principal = { kind: "human", id: "acct-rae", name: "Rae", roles: ["reader"] };
const signedOut: Principal = { kind: "human", id: "anonymous", shared: true, visitorKey: "cookie-1", roles: ["reader"] };

const grants = [{ roles: ["editor", "owner"], mutations: "*" as const }, { roles: "*" as const, visitors: true, mutations: ["edit-note"] }];
const unconditional: Policy = { grants, sees: [{ roles: "*", kinds: ["note"] }] };
const conditional: Policy = { grants, sees: [{ roles: ["editor", "owner"], kinds: ["note"] }, { roles: ["reader"], kinds: ["note"], where: { field: "status", is: ["open"] } }] };

/** The records a page holds once it folds these ops, from nothing. */
export function folded(ops: readonly Operation[]): Map<string, Record<string, unknown>> {
  const nodes = new Map<string, Record<string, unknown>>();
  for (const op of ops)
    for (const primitive of op.primitives) {
      if (primitive.op === "add-node") nodes.set(primitive.node.id, { ...primitive.node });
      else if (primitive.op === "remove-node") nodes.delete(primitive.node.id);
      else if (primitive.op === "patch-node") Object.assign(nodes.get(primitive.id) ?? {}, primitive.after);
      else if (primitive.op === "splice-text") {
        const node = nodes.get(primitive.id);
        if (!node) continue;
        const text = String(node[primitive.field] ?? "");
        if (text.slice(primitive.at, primitive.at + primitive.removed.length) !== primitive.removed || primitive.at > text.length) throw new RangeError("The text is not where the change says it was.");
        node[primitive.field] = text.slice(0, primitive.at) + primitive.inserted + text.slice(primitive.at + primitive.removed.length);
      }
    }
  return nodes;
}

/** Text typed into a note: added with "Hello", or written "Hello" after, then " world" typed after it. */
export const TYPED = {
  "added with its text": [
    ["add-note", { id: "n1", label: "One", status: "open", body: "Hello" }],
    [TYPE_TEXT, { node: "n1", field: "body", at: 5, remove: 0, insert: " world" }],
  ],
  "written after it was added": [
    ["add-note", { id: "n1", label: "One", status: "open" }],
    ["edit-note", { id: "n1", body: "Hello" }],
    [TYPE_TEXT, { node: "n1", field: "body", at: 5, remove: 0, insert: " world" }],
  ],
} as const;

function storeOf(policy: Policy | undefined, extra: Record<string, unknown> = {}, schema: AnySchema = createSchema([note]) as AnySchema) {
  return new Store<AnySchema>({ schema: schema as never, mutations: mutationsOf(schema) as never, ...(policy ? { policy } : {}), snapshot: { nodes: [], edges: [] }, ...extra });
}

describe("security and reliability fixes", () => {
  it("names a change's author alike across stores opened again with the same key", () => {
    const named = (key: string | undefined) => {
      const store = storeOf(unconditional, key === undefined ? {} : { authorsApartKey: key });
      store.apply({ name: "add-note", args: { id: "n1", label: "One", status: "open" } }, { author: pat });
      const asked = suggest(store, [{ name: "edit-note", args: { id: "n1", label: "Two" } }], { author: pat, lineage: { basis: "Two reads better" } })!;
      return logSeenBy(store, signedOut).find((op) => op.seq === asked.seq)!.author.id;
    };
    expect(named("app-secret")).toBe(named("app-secret"));
    expect(named("app-secret")).not.toBe(named("another-secret"));
    expect(named("app-secret")).toMatch(/^someone~/);
    expect(named("app-secret")).not.toContain("acct-pat");
    // Unsaid, a store names apart as before: by a key of its own.
    expect(named(undefined)).not.toBe(named(undefined));
  });

  it("judges a member's record since removed through a port as the store in memory does", () => {
    const schema = createSchema([note]) as AnySchema;
    const memory = storeOf(conditional, {}, schema);
    const port = openPortStore<AnySchema>({ port: memoryPort(), app: { schema, mutations: mutationsOf(schema) as never, policy: conditional } });
    const commit = (done: { readonly ops: readonly Operation[] }) => port.commitOps(done.ops);
    commit(memory.apply({ name: "add-note", args: { id: "shown", label: "Shown", status: "open" } }, { author: pat }));
    commit(memory.apply({ name: "add-note", args: { id: "kept", label: "Kept", status: "private" } }, { author: pat }));
    commit(memory.apply({ name: "remove-note", args: { id: "shown" } }, { author: pat }));
    commit(memory.apply({ name: "remove-note", args: { id: "kept" } }, { author: pat }));
    const inMemory = logSeenBy(memory, reader);
    expect(isWithheld(inMemory[2]!)).toBe(false);
    expect(isWithheld(inMemory[3]!)).toBe(true);
    expect(port.seesId(reader, "shown")).toBe(true);
    expect(port.seesId(reader, "kept")).toBe(false);
    const paged = historyPage(port, reader, { limit: 10 }).ops;
    expect(paged.map(isWithheld)).toEqual(inMemory.map(isWithheld));
  });

  it("serves an owner viewing the app as a visitor the app as it is now, as the visitor is served it", () => {
    const store = storeOf(unconditional);
    store.apply({ name: "add-note", args: { id: "n1", label: "OLD-VALUE", status: "open" } }, { author: pat });
    store.apply({ name: "edit-note", args: { id: "n1", label: "Now" } }, { author: pat });
    const asVisitor: Principal = { ...owner, boundBy: signedOut };
    const served = JSON.stringify({ log: logSeenBy(store, asVisitor), view: store.seenBy(asVisitor).log.all() });
    expect(served).not.toContain("OLD-VALUE");
    expect(served).not.toContain("acct-pat");
    expect(() => pastOf(store.seenBy(asVisitor), 1)).toThrow(/how it is now/);
    // Viewing the app as a member, the past as that member is served it.
    expect(JSON.stringify(logSeenBy(store, { ...owner, boundBy: pat }))).toContain("OLD-VALUE");
  });

  it("serves a visitor a record added and since changed where it was added, as it is now", () => {
    for (const policy of [undefined, unconditional]) {
      const store = storeOf(policy);
      store.apply({ name: "add-note", args: { id: "n1", label: "First", status: "open" } }, { author: pat });
      store.apply({ name: "edit-note", args: { id: "n1", label: "Second" } }, { author: pat });
      const served = logSeenBy(store, signedOut);
      expect(served[0]!.primitives).toEqual([{ op: "add-node", node: { id: "n1", kind: "note", label: "Second", status: "open" } }]);
      expect(JSON.stringify(served)).not.toContain("First");
      // Served as it grows, the same as served fresh.
      store.apply({ name: "edit-note", args: { id: "n1", label: "Third" } }, { author: pat });
      const grown = logSeenBy(store, signedOut);
      expect(JSON.stringify(grown)).toBe(JSON.stringify(redact(store.log.all(), seatLens(store, signedOut))));
      expect(JSON.stringify(grown)).not.toContain("Second");
    }
  });

  it("tells a visitor its change can no longer be taken back, on every surface, once it has been changed since", () => {
    for (const policy of [{ grants }, unconditional]) {
      const store = storeOf(policy);
      store.apply({ name: "add-note", args: { id: "n1", label: "One", status: "open" } }, { author: pat });
      const mine = store.apply({ name: "edit-note", args: { id: "n1", label: "Mine" } }, { author: signedOut });
      store.apply({ name: "edit-note", args: { id: "n1", label: "Theirs" } }, { author: pat });
      const check = store.seenBy(signedOut).canUndo(mine.batch);
      expect(check.ok).toBe(false);
      expect(check.ok ? "" : check.message).toBe(CHANGED_SINCE);
      expect(() => store.undo(mine.batch, { author: signedOut })).toThrow(CHANGED_SINCE);
    }
  });

  for (const [name, acts] of Object.entries(TYPED)) {
    it(`serves a visitor text typed into a record ${name} as the record holds it`, () => {
      for (const policy of [undefined, unconditional]) {
        const store = storeOf(policy);
        for (const [act, args] of acts) store.apply({ name: act, args: args as never }, { author: pat });
        // The record as the visitor is served it now.
        const now = store.seenBy(signedOut).graph.getNode("n1" as never) as unknown as Record<string, unknown>;
        expect(now["body"]).toBe("Hello world");
        expect(folded(logSeenBy(store, signedOut)).get("n1")).toEqual(now);
      }
    });
  }

  it("judges a record taken out before where a port's log begins as the kind it was, once the log is trimmed", () => {
    const schema = createSchema([note]) as AnySchema;
    const memory = storeOf(conditional, {}, schema);
    const port = openPortStore<AnySchema>({ port: memoryPort(), app: { schema, mutations: mutationsOf(schema) as never, policy: conditional }, undoHorizon: { keepOps: 0, keepDays: 0 } });
    const commit = (done: { readonly ops: readonly Operation[] }) => port.commitOps(done.ops);
    commit(memory.apply({ name: "add-note", args: { id: "shown", label: "Shown", status: "open" } }, { author: pat }));
    commit(memory.apply({ name: "remove-note", args: { id: "shown" } }, { author: pat }));
    for (let at = 0; at < 4; at++) commit(memory.apply({ name: "add-note", args: { id: `later-${at}`, label: "Later", status: "open" } }, { author: pat }));
    expect(port.seesId(reader, "shown")).toBe(true);
    trimLog(port, { below: 3, archived: 3, steps: 1_000 });
    expect(port.horizon).toBeGreaterThanOrEqual(2);
    // As a store compacted past the removal judges it: a record of the kind it was, which this sight shows only where it is open.
    expect(port.seesId(reader, "shown")).toBe(false);
  });

  it("tells an owner viewing the app as a visitor what the visitor would be told of taking a change back", () => {
    const store = storeOf({ grants }, {});
    const theirs = store.apply({ name: "add-note", args: { id: "n1", label: "One", status: "open" } }, { author: pat });
    const asVisitor: Principal = { ...owner, boundBy: signedOut };
    const told = store.mayUndo(theirs.batch, asVisitor);
    const visitorTold = store.mayUndo(theirs.batch, signedOut);
    expect(told).toEqual(visitorTold);
    expect(told.ok).toBe(false);
    const message = (said: typeof told) => (said.ok ? "" : (said.refusal?.message ?? (said.check && !said.check.ok ? said.check.message : undefined)));
    expect(message(told)).toBe("You can take back only a change you made yourself.");
    expect(store.seenBy(asVisitor).canUndo(theirs.batch)).toMatchObject({ ok: false, message: "You can take back only a change you made yourself." });
  });
});
