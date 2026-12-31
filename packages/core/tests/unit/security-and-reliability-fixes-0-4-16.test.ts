import { describe, expect, it } from "vitest";
import { z } from "zod";
import { bindSchema, createSchema, defineApp, defineNode, nodeRef, PermissionDeniedError, Store, UndoBlockedError, type Policy, type Principal } from "../../src/index.js";
import { memoryPort, openPortStore } from "../../src/storage/index.js";
import { declineSuggestion, stopSuggesting, suggest, suggestions } from "../../src/tidying.js";

/*
 * Security and reliability fixes.
 */
const note = defineNode("note", { fields: z.object({ label: z.string(), secret: z.string().optional() }) });
const schema = createSchema([note]);
const { defineMutation } = bindSchema(schema);
const add = defineMutation("add", {
  title: "Add a note",
  creates: ["note"],
  input: z.object({ id: z.string(), label: z.string(), secret: z.string().optional() }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "note", label: args.label, ...(args.secret ? { secret: args.secret } : {}) });
  },
});
const edit = defineMutation("edit", {
  title: "Edit a note",
  subject: { kinds: ["note"], arg: "id" },
  input: z.object({ id: nodeRef(["note"]), label: z.string() }),
  describe: (args) => `Call it ${args.label}`,
  apply(ctx, args) {
    ctx.patchNode(args.id, { label: args.label });
  },
});
const remove = defineMutation("remove", {
  title: "Remove a note",
  subject: { kinds: ["note"], arg: "id" },
  input: z.object({ id: nodeRef(["note"]) }),
  apply(ctx, args) {
    ctx.removeNode(args.id);
  },
});

const grants = [
  { roles: ["editor"], mutations: "*" as const },
  { roles: "*" as const, visitors: true, mutations: "*" as const },
];
const POLICIES: Record<string, Policy> = {
  "no sights": { roles: ["editor"], grants },
  "a sight": { roles: ["editor"], grants, sees: [{ roles: "*", kinds: ["note"] }] },
};
const pat: Principal = { kind: "human", id: "acct-pat", name: "Pat", roles: ["editor"] };
const bo: Principal = { kind: "human", id: "acct-bo", name: "Bo", roles: ["editor"] };
const VISITORS: readonly (readonly [string, Principal])[] = [
  ["seat 1", { kind: "human", id: "anonymous", shared: true, visitorKey: "cookie-1", roles: [] }],
  ["seat 2", { kind: "human", id: "acct-lee", name: "Lee", linkVisitor: true, roles: ["editor"] }],
];
const says = (text: string, store: Store<typeof schema>, batch: string) => [/OLD-VALUE|SECRET-ONE|Pat|acct-pat|Call it|Remove a note/i, batch, ...store.log.all().filter((op) => op.batch === batch).map((op) => op.id)].some((one) => (typeof one === "string" ? text.includes(one) : one.test(text)));

function seeded(policy: Policy) {
  const store = new Store({ schema, mutations: [add, edit, remove], policy, snapshot: { nodes: [], edges: [] } as never });
  store.apply({ name: "add", args: { id: "kept", label: "OLD-VALUE" } }, { author: pat });
  const edited = store.apply({ name: "edit", args: { id: "kept", label: "Kept" } }, { author: pat }).batch;
  store.apply({ name: "add", args: { id: "gone", label: "Gone", secret: "SECRET-ONE" } }, { author: pat });
  const removed = store.apply({ name: "remove", args: { id: "gone" } }, { author: pat }).batch;
  return { store, edited, removed };
}

const refusalOf = (run: () => unknown): Error => {
  try {
    run();
  } catch (error) {
    return error as Error;
  }
  throw new Error("it was taken back");
};

for (const [policyName, policy] of Object.entries(POLICIES)) {
  describe(`holds case 1.1 through memory (${policyName})`, () => {
    for (const [what, visitor] of VISITORS) {
      it(`holds case 1.2 through memory for ${what}`, () => {
        const { store, edited } = seeded(policy);
        const error = refusalOf(() => store.undo(edited, { author: visitor }));
        expect(error).toBeInstanceOf(PermissionDeniedError);
        expect(error.message).toBe("You can take back only a change you made yourself.");
        expect(says(error.message, store, edited)).toBe(false);
        expect(store.graph.getNode("kept")?.["label"]).toBe("Kept");
        const may = store.mayUndo(edited, visitor);
        expect(may.ok).toBe(false);
        expect(says(JSON.stringify(may), store, edited)).toBe(false);
      });

      it(`holds case 1.3 through memory for ${what}`, () => {
        const { store, removed } = seeded(policy);
        const error = refusalOf(() => store.undo(removed, { author: visitor }));
        expect(error.message).toBe("You can take back only a change you made yourself.");
        expect(says(error.message, store, removed)).toBe(false);
        expect(store.graph.getNode("gone")).toBeUndefined();
      });

      it(`holds case 1.4 through memory for ${what}`, () => {
        const { store } = seeded(policy);
        expect(refusalOf(() => store.undo("batch:nothing:1", { author: visitor })).message).toBe("You can take back only a change you made yourself.");
      });

      it(`holds case 1.5 through memory for ${what}`, () => {
        const { store } = seeded(policy);
        const mine = store.apply({ name: "edit", args: { id: "kept", label: "Mine" } }, { author: visitor }).batch;
        expect(store.mayUndo(mine, visitor).ok).toBe(true);
        const undone = store.undo(mine, { author: visitor }).batch;
        expect(store.graph.getNode("kept")?.["label"]).toBe("Kept");
        store.undo(undone, { author: visitor });
        expect(store.graph.getNode("kept")?.["label"]).toBe("Mine");
      });

      it(`holds case 1.6 through memory for ${what}`, () => {
        const { store } = seeded(policy);
        const mine = store.apply({ name: "edit", args: { id: "kept", label: "Mine" } }, { author: visitor }).batch;
        store.apply({ name: "edit", args: { id: "kept", label: "Changed-again" } }, { author: pat });
        const error = refusalOf(() => store.undo(mine, { author: visitor }));
        expect(error).toBeInstanceOf(UndoBlockedError);
        expect(error.message).toBe("This can no longer be taken back: what it changed has been changed since.");
        expect(store.graph.getNode("kept")?.["label"]).toBe("Changed-again");
        const may = store.mayUndo(mine, visitor);
        expect(may.ok === false && may.check && !may.check.ok && may.check.message).toBe("This can no longer be taken back: what it changed has been changed since.");
      });
    }

    for (const [what, visitor] of VISITORS) {
      it(`holds case 1.7 through memory for ${what}`, () => {
        const { store, edited } = seeded(policy);
        const mine = store.apply({ name: "edit", args: { id: "kept", label: "Mine" } }, { author: visitor }).batch;
        store.apply({ name: "edit", args: { id: "kept", label: "Changed-again" } }, { author: pat });
        const copy = new Store({ schema, mutations: [add, edit, remove], policy, principal: visitor, snapshot: store.seenBy(visitor).graph.snapshot(), log: store.seenBy(visitor).log.all() as never });
        expect(refusalOf(() => copy.undo(mine, { author: visitor })).message).toBe("This can no longer be taken back: what it changed has been changed since.");
        expect(says(refusalOf(() => copy.undo(edited, { author: visitor })).message, store, edited)).toBe(false);
      });
    }

    {
      const visitor = VISITORS[1]![1];
      it("holds case 1.8 through memory", () => {
        const { store } = seeded(policy);
        const helper = { kind: "agent", id: "agent:tidying", name: "Graview, tidying", automated: true, tidying: true, roles: ["editor"] } as Principal;
        const first = suggest(store, [{ name: "edit", args: { id: "kept", label: "Suggested" } }], { author: helper, lineage: { basis: "It reads better", confidence: 0.5 } })!;
        declineSuggestion(store, first.id, { author: visitor });
        expect(suggestions(store).map((one) => one.id)).not.toContain(first.id);
        const second = suggest(store, [{ name: "edit", args: { id: "kept", label: "Again" } }], { author: helper, lineage: { basis: "It reads better", confidence: 0.5 } })!;
        const stopped = stopSuggesting(store, second.id, { author: visitor });
        expect(suggestions(store).map((one) => one.id)).not.toContain(second.id);
        expect(store.mayUndo(stopped.batch, visitor).ok).toBe(true);
        store.undo(stopped.batch, { author: visitor });
        expect(store.graph.getNode("kept")?.["label"]).toBe("Kept");
        const third = suggest(store, [{ name: "edit", args: { id: "kept", label: "Third" } }], { author: helper, lineage: { basis: "It reads better", confidence: 0.5 } })!;
        const declined = declineSuggestion(store, third.id, { author: pat });
        expect(refusalOf(() => store.undo(declined.batch, { author: visitor })).message).toBe("You can take back only a change you made yourself.");
      });
    }

    it("holds case 1.9 through memory", () => {
      const { store } = seeded(policy);
      const first: Principal = { kind: "human", id: "anonymous", shared: true, visitorKey: "cookie-1", roles: [] };
      const second: Principal = { kind: "human", id: "anonymous", shared: true, visitorKey: "cookie-2", roles: [] };
      const theirs = store.apply({ name: "edit", args: { id: "kept", label: "First's" } }, { author: first }).batch;
      expect(refusalOf(() => store.undo(theirs, { author: second })).message).toBe("You can take back only a change you made yourself.");
      expect(store.graph.getNode("kept")?.["label"]).toBe("First's");
    });

    it("holds case 1.10 through memory", () => {
      const { store, edited } = seeded(policy);
      expect(store.mayUndo(edited, bo).ok).toBe(true);
      store.undo(edited, { author: bo });
      expect(store.graph.getNode("kept")?.["label"]).toBe("OLD-VALUE");
    });

    it("holds case 1.11 through memory", () => {
      const { store, removed } = seeded(policy);
      store.undo(removed, { author: pat });
      expect(store.graph.getNode("gone")?.["secret"]).toBe("SECRET-ONE");
    });
  });
}

describe("holds case 1.12 through memory", () => {
  const app = defineApp({ name: "notes", schema, mutations: [add, edit, remove], policy: POLICIES["a sight"]!, version: 1 });
  function ported() {
    const store = openPortStore<typeof schema>({ port: memoryPort(), app: app as never });
    const batchOf = (result: ReturnType<typeof store.applyAll>) => {
      if (!result.ok) throw result.error;
      return result.ops[0]!.batch;
    };
    batchOf(store.applyAll([{ name: "add", args: { id: "kept", label: "OLD-VALUE" } }], { author: pat }));
    const edited = batchOf(store.applyAll([{ name: "edit", args: { id: "kept", label: "Kept" } }], { author: pat }));
    batchOf(store.applyAll([{ name: "add", args: { id: "gone", label: "Gone", secret: "SECRET-ONE" } }], { author: pat }));
    const removed = batchOf(store.applyAll([{ name: "remove", args: { id: "gone" } }], { author: pat }));
    return { store, edited, removed, batchOf };
  }

  for (const [what, visitor] of VISITORS) {
    it(`holds case 1.13 through memory for ${what}`, () => {
      const { store, edited, removed, batchOf } = ported();
      for (const batch of [edited, removed]) {
        const answer = store.undo(batch, { author: visitor });
        expect(answer.ok).toBe(false);
        expect(!answer.ok && answer.error.message).toBe("You can take back only a change you made yourself.");
      }
      expect(store.recordOf("kept")?.node["label"]).toBe("Kept");
      expect(store.recordOf("gone")).toBeUndefined();
      const mine = batchOf(store.applyAll([{ name: "edit", args: { id: "kept", label: "Mine" } }], { author: visitor }));
      expect(store.undo(mine, { author: visitor }).ok).toBe(true);
      expect(store.recordOf("kept")?.node["label"]).toBe("Kept");
    });
  }

  for (const [what, visitor] of VISITORS) {
    it(`holds case 1.14 through memory for ${what}`, () => {
      const store = openPortStore<typeof schema>({ port: memoryPort(), app: app as never, undoHorizon: { keepOps: 0, keepDays: 0 } });
      const first = store.applyAll([{ name: "add", args: { id: "kept", label: "OLD-VALUE" } }], { author: pat });
      if (!first.ok) throw first.error;
      for (let n = 0; n < 3; n++) store.applyAll([{ name: "edit", args: { id: "kept", label: `Kept ${n}` } }], { author: pat });
      for (const batch of ["migration:v2", first.ops[0]!.batch]) {
        const answer = store.undo(batch, { author: visitor });
        expect(!answer.ok && answer.error.message).toBe("You can take back only a change you made yourself.");
        const member = store.undo(batch, { author: bo });
        expect(!member.ok && member.error.message).not.toBe("You can take back only a change you made yourself.");
      }
    });
  }

  it("holds case 1.15 through memory", () => {
    const { store, edited } = ported();
    expect(store.undo(edited, { author: bo }).ok).toBe(true);
    expect(store.recordOf("kept")?.node["label"]).toBe("OLD-VALUE");
  });
});
