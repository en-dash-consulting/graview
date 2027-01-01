import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import "../../src/serving.js";
import { SERVING, ServingPartNotLoaded, type ServingPieceName, type ServingPieces } from "../../src/serving-part.js";
import { FIELD_SIGHT } from "../../src/permissions/sight.js";
import { bindSchema, createSchema, defineNode, logSeenBy, nodeRef, redact, seatLens, Store, type AnySchema, type Operation, type Policy, type Principal } from "../../src/index.js";

/*
 * What only a server serves a seat through is `@graview/core/serving`'s
 * (`serving-part.ts`), in two pieces a host loads each on its own:
 * `present` and `busy`. Loaded, every seat is served as the rest of the
 * suite says; a piece not loaded, a store refuses each seat it would serve
 * through that piece, naming it, and serves every other seat as before.
 */
const note = defineNode("note", {
  fields: z.object({ label: z.string(), body: z.string().max(5000).optional() }),
  plural: "Notes",
});
function mutationsOf(schema: AnySchema) {
  const make = bindSchema(schema).defineMutation;
  return [
    make("add-note", {
      title: "Add a note",
      creates: ["note"],
      input: z.object({ id: z.string(), label: z.string(), body: z.string().optional() }),
      apply(ctx, args) {
        ctx.addNode({ id: args.id, kind: "note", label: args.label, ...(args.body !== undefined ? { body: args.body } : {}) } as never);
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
  ];
}

const owner: Principal = { kind: "human", id: "acct-oli", name: "Oli", roles: ["owner"] };
const member: Principal = { kind: "human", id: "acct-pat", name: "Pat", roles: ["editor"] };
const onTheLink: Principal = { kind: "human", id: "acct-lin", name: "Lin", roles: ["reader"], linkVisitor: true };
const signedOut: Principal = { kind: "human", id: "anonymous", shared: true, visitorKey: "cookie-1", roles: ["reader"] };
const presentAlone: Principal = { kind: "human", id: "acct-rae", name: "Rae", roles: ["editor"], seesPast: false };
const host: Principal = { kind: "system", id: "calendar" };
const policy: Policy = { grants: [{ roles: ["editor", "owner"], mutations: "*" }], sees: [{ roles: "*", kinds: ["note"] }] };

const OLD = "the first words";

function opened(): Store<AnySchema> {
  const schema = createSchema([note]);
  const store = new Store<AnySchema>({ schema, mutations: mutationsOf(schema), policy, snapshot: { nodes: [], edges: [] } });
  store.apply({ name: "add-note", args: { id: "note:a", label: "A", body: OLD } }, { author: owner });
  store.apply({ name: "edit-note", args: { id: "note:a", body: "the words now" } }, { author: member });
  return store;
}

/** The same app, where the host keeps the note's words as Busy. */
function busy(): Store<AnySchema> {
  const store = opened();
  store.apply({ name: "edit-note", args: { id: "note:a", label: "Busy" } }, { author: host, keptBusy: { id: "note:a", fields: ["body", "label"] } });
  return store;
}

const loaded = { present: SERVING.present!, busy: SERVING.busy! } satisfies ServingPieces;
/** Takes the pieces named (both, unsaid) out, as a bundle that never loaded them. */
const unload = (...pieces: ServingPieceName[]) => {
  for (const piece of pieces.length > 0 ? pieces : (["present", "busy"] as const)) delete SERVING[piece];
};
afterEach(() => {
  SERVING.present = loaded.present;
  SERVING.busy = loaded.busy;
});

/** Whether `run` refuses, naming the piece that is not loaded. */
const refusesFor = (piece: ServingPieceName, run: () => unknown) => {
  let thrown: unknown;
  try {
    run();
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(ServingPartNotLoaded);
  expect((thrown as ServingPartNotLoaded).piece).toBe(piece);
  expect((thrown as Error).message).toContain(`@graview/core/serving/${piece}`);
};

/** What ops say, but for the ids each store mints its batches with. */
const said = (ops: readonly Operation[]) => JSON.stringify(ops.map(({ batch: _batch, at: _at, ...rest }) => rest));

describe("a seat served the app as it is now", () => {
  for (const [name, seat] of [["a person on the app's link", onTheLink], ["the seat signed-out visitors share", signedOut], ["a seat its host serves the present alone", presentAlone]] as const) {
    it(`is ${name}, served nothing of what was replaced while the part is loaded`, () => {
      expect(said(opened().seenBy(seat).log.all())).not.toContain(OLD);
      expect(said(logSeenBy(opened(), seat))).not.toContain(OLD);
    });

    it(`is ${name}, refused on every way its log is read while the part is not loaded`, () => {
      const store = opened();
      unload();
      expect(() => store.seenBy(seat).log.all()).toThrow(ServingPartNotLoaded);
      expect(() => logSeenBy(store, seat)).toThrow(ServingPartNotLoaded);
      expect(() => seatLens(store, seat)).toThrow(ServingPartNotLoaded);
      expect(() => redact(store.log.all(), seatLens(store, seat))).toThrow(ServingPartNotLoaded);
    });
  }
});

describe("a member served the past", () => {
  it("is served the same log, the part loaded or not, where nothing is kept as Busy", () => {
    const withIt = said(opened().seenBy(member).log.all());
    const store = opened();
    unload();
    expect(said(store.seenBy(member).log.all())).toBe(withIt);
    expect(said(logSeenBy(store, member))).toBe(withIt);
    expect(store.seenBy(member).graph.getNode("note:a")).toMatchObject({ body: "the words now" });
  });
});

describe("a log that keeps a record as Busy", () => {
  it("serves a member the record as it read once kept so while the part is loaded", () => {
    const store = busy();
    expect(said(store.seenBy(member).log.all())).not.toContain(OLD);
    expect(said(store.seenBy(owner).log.all())).toContain(OLD);
  });

  it("refuses to serve a member, or to take a change back for one, while the part is not loaded", () => {
    const store = busy();
    unload();
    expect(() => store.seenBy(member).log.all()).toThrow(ServingPartNotLoaded);
    expect(() => logSeenBy(store, member)).toThrow(ServingPartNotLoaded);
    expect(() => store.seenBy(member).graph.getNode("note:a")).toThrow(ServingPartNotLoaded);
    const first = store.log.all()[0]!.batch;
    expect(() => store.mayUndo(first, member)).toThrow(ServingPartNotLoaded);
  });

  it("still serves the owner and the host whole while the part is not loaded", () => {
    const withIt = said(busy().seenBy(owner).log.all());
    const store = busy();
    unload();
    expect(said(store.seenBy(owner).log.all())).toBe(withIt);
    expect(said(store.seenBy(host).log.all())).toContain(OLD);
  });

  it("is not compacted while the part is not loaded, so what it keeps is not left behind", () => {
    const store = busy();
    unload();
    expect(() => store.checkpoint({ seq: 3 })).toThrow(ServingPartNotLoaded);
  });
});

describe("a store that holds only what its host served one seat", () => {
  it("serves that seat what it holds while the part is not loaded", () => {
    const store = busy();
    FIELD_SIGHT.served.add(store);
    unload();
    expect(store.seenBy(onTheLink).log.all()).toHaveLength(store.log.all().length);
    expect(store.seenBy(member).log.all()).toHaveLength(store.log.all().length);
  });
});

describe("each piece of the part, loaded alone", () => {
  for (const [name, seat] of [["a person on the app's link", onTheLink], ["the seat signed-out visitors share", signedOut], ["a seat its host serves the present alone", presentAlone]] as const) {
    it(`serves ${name} through the present piece alone where nothing is kept as Busy`, () => {
      const store = opened();
      unload("busy");
      expect(said(store.seenBy(seat).log.all())).not.toContain(OLD);
      expect(said(logSeenBy(store, seat))).not.toContain(OLD);
      expect(said(logSeenBy(store, seat))).toContain("the words now");
    });

    it(`refuses ${name}, naming the present piece, where only the busy piece is loaded`, () => {
      const store = opened();
      unload("present");
      refusesFor("present", () => store.seenBy(seat).log.all());
      refusesFor("present", () => logSeenBy(store, seat));
      refusesFor("present", () => seatLens(store, seat));
    });

    it(`refuses ${name} a log that keeps a record as Busy, naming the busy piece, where only the present piece is loaded`, () => {
      const store = busy();
      unload("busy");
      refusesFor("busy", () => store.seenBy(seat).log.all());
      refusesFor("busy", () => logSeenBy(store, seat));
    });
  }

  it("serves a member a log that keeps a record as Busy through the busy piece alone", () => {
    const store = busy();
    unload("present");
    expect(said(store.seenBy(member).log.all())).not.toContain(OLD);
    expect(said(logSeenBy(store, member))).not.toContain(OLD);
    expect(said(logSeenBy(store, member))).toContain('"label":"Busy"');
  });

  for (const piece of ["present", "busy"] as const) {
    it(`leaves a store that holds only what its host served one seat served as it holds it, with only the ${piece} piece loaded`, () => {
      const store = busy();
      FIELD_SIGHT.served.add(store);
      unload(piece);
      expect(store.seenBy(onTheLink).log.all()).toHaveLength(store.log.all().length);
      expect(store.seenBy(member).log.all()).toHaveLength(store.log.all().length);
    });
  }

  it("refuses a member, a change taken back for one and a compaction of a log that keeps a record as Busy, naming the busy piece, where only the present piece is loaded", () => {
    const store = busy();
    unload("busy");
    refusesFor("busy", () => store.seenBy(member).log.all());
    refusesFor("busy", () => logSeenBy(store, member));
    refusesFor("busy", () => store.seenBy(member).graph.getNode("note:a"));
    const first = store.log.all()[0]!.batch;
    refusesFor("busy", () => store.mayUndo(first, member));
    refusesFor("busy", () => store.checkpoint({ seq: 3 }));
  });
});
