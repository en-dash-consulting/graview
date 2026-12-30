import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { createSchema, declareInstallation, defineApp, defineMutation, defineNode, LARGER_THAN_ONE_CHANGE, nodeRef, OVER_THE_APPS_LIMITS, refusalOf, seatMark, sentenceToSeat, Store, z, type AnySchema, type Operation, type Principal } from "../../src/index.js";
import { checkApp } from "../../src/check.js";
import { LimitError } from "../../src/limits.js";
import { mayRun } from "../../src/seat.js";
import { failureWords } from "../../src/mutations/words.js";
import { memoryPort } from "../../src/storage/memory.js";
import { ChangedSince, openPortStore, ReadsPastItsWorkingSet, type PortStore } from "../../src/storage/port-store.js";
import { sqlitePort } from "../../src/storage/sqlite-port.js";
import type { StoragePort } from "../../src/storage/port.js";
import { mayRun as mayRunThroughPort, preview } from "../../src/storage/preview.js";

/*
 * AN ACT THAT NAMES THE ID OF THE RECORD IT MAKES ANSWERS AS ITS SEAT SEES
 * THE APP. A reader who sees only team A's tasks, and never their cost or
 * any secret, runs an act whose input carries the id of the task it makes
 * (`ctx.addNode({ id: args.id })`): it is answered the same, by `apply`,
 * `preview` and `mayRun`, whatever holds the id it asked for, and makes a
 * task under an id of its own. The keeper, who sees everything, and the
 * system are answered as before. In the memory store, and through the
 * memory port and the SQLite port alike. And what a seat is told of a
 * refusal says nothing of the app beyond what it sees.
 */

const installation = declareInstallation({ roles: ["keeper", "reader"], admin: "keeper" });
const task = defineNode("task", {
  fields: z.object({ label: z.string().min(1), status: z.enum(["open", "closed"]), team: z.enum(["a", "b"]), cost: z.number().optional() }),
  plural: "Tasks",
});
const secret = defineNode("secret", { fields: z.object({ label: z.string().min(1) }), plural: "Secrets" });
const schema = createSchema([task, secret, ...installation.kinds]);

const addTask = defineMutation("add-task", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ id: z.string(), label: z.string().min(1), team: z.enum(["a", "b"]) }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "task", label: args.label, status: "open", team: args.team } as never);
  },
});
/** The same, through the op the act emits. */
const emitTask = defineMutation("emit-task", {
  title: "Add a task by its op",
  creates: ["task"],
  input: z.object({ id: z.string(), label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.emit({ op: "add-node", node: { id: args.id, kind: "task", label: args.label, status: "open", team: "a" } as never });
  },
});
/** A task made under an id the act mints, which any seat may run. */
const fileTask = defineMutation("file-task", {
  title: "File a task",
  creates: ["task"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "task"), kind: "task", label: args.label, status: "open", team: "a" } as never);
  },
});
const closeTask = defineMutation("close-task", {
  title: "Close",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["status"],
  input: z.object({ id: nodeRef(["task"]) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { status: "closed" } as never);
  },
});
const setCost = defineMutation("set-cost", {
  title: "Set the cost",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["cost"],
  input: z.object({ id: nodeRef(["task"]), cost: z.number() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { cost: args.cost } as never);
  },
});
const moveTeam = defineMutation("move-team", {
  title: "Move to another team",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["team"],
  input: z.object({ id: nodeRef(["task"]), team: z.enum(["a", "b"]) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { team: args.team } as never);
  },
});
const removeTask = defineMutation("remove-task", {
  title: "Remove",
  subject: { kinds: ["task"], arg: "id" },
  input: z.object({ id: nodeRef(["task"]) }),
  apply(ctx, args) {
    ctx.removeNode(args.id);
  },
});
/** Changes and takes out a record by the ops it emits. */
const emitClose = defineMutation("emit-close", {
  title: "Close by its op",
  input: z.object({ id: z.string() }),
  apply(ctx, args) {
    ctx.emit({ op: "patch-node", id: args.id, before: {}, after: { status: "closed" } } as never);
  },
});
const emitRemove = defineMutation("emit-remove", {
  title: "Take out by its op",
  input: z.object({ id: z.string() }),
  apply(ctx, args) {
    ctx.emit({ op: "remove-node", node: { id: args.id, kind: "task" } } as never);
  },
});
/** A text change built from its arguments, which may leave out what it puts in. */
const emitSplice = defineMutation("emit-splice", {
  title: "Change a label by its op",
  input: z.object({ id: z.string(), removed: z.string(), inserted: z.string().optional() }),
  apply(ctx, args) {
    ctx.emit({ op: "splice-text", id: args.id, field: "label", at: 0, removed: args.removed, inserted: args.inserted } as never);
  },
});
const fileSecret = defineMutation("file-secret", {
  title: "File a secret",
  creates: ["secret"],
  input: z.object({ id: z.string(), label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "secret", label: args.label } as never);
  },
});
const MUTATIONS = [addTask, emitTask, fileTask, closeTask, setCost, moveTeam, removeTask, emitClose, emitRemove, emitSplice, fileSecret];
const policy = installation.withPolicy({
  grants: [
    { roles: ["keeper"], mutations: "*" },
    { roles: ["reader"], mutations: ["add-task", "emit-task", "file-task", "close-task", "emit-close", "emit-remove", "emit-splice"] },
  ],
  sees: [
    { roles: ["keeper"], kinds: ["task", "secret", ...installation.kinds.map((kind) => kind.kind)] },
    { roles: ["reader"], kinds: ["task"], where: { field: "team", is: ["a"] }, fields: ["label", "status", "team"] },
  ],
});
const app = defineApp({ name: "teams", schema, mutations: [...MUTATIONS, ...installation.mutations] as never, policy });

const keeper: Principal = { kind: "human", id: "user:kay", name: "Kay", roles: ["keeper"] };
const reader: Principal = { kind: "human", id: "user:rea", name: "Rea", roles: ["reader"] };
const system: Principal = { kind: "system", id: "host", name: "The host" };
const NOW = "2026-12-29T10:00:00.000Z";
const SECRET = "teams-secret";
const seatMarks = (me: string) => seatMark(me, SECRET);
/** An id of the reader's own: one ending in its mark. */
const own = (id: string) => `${id}.${seatMarks(reader.id!)}`;

/** One way an app is kept: what `apply`, `preview` and `mayRun` say of a call, as a sentence, and the store's own record of an id. */
interface Kept {
  apply(name: string, args: Record<string, unknown>, author: Principal): string;
  preview(name: string, args: Record<string, unknown>, author: Principal): string;
  may(name: string, args: Record<string, unknown>, author: Principal): string;
  has(id: string): boolean;
  port?: PortStore<AnySchema>;
  keep(name: string, args: Record<string, unknown>): void;
}

const said = (error: unknown) => `refused: ${refusalOf(error).reason}: ${refusalOf(error).sentence}`;

/** Team B's task b1, team A's a1, and one secret, as the keeper made them. */
function seed(kept: Kept): Kept {
  kept.keep("add-task", { id: "task-b1", label: "Payroll run", team: "b" });
  kept.keep("add-task", { id: "task-a1", label: "Sweep the hall", team: "a" });
  kept.keep("file-secret", { id: "secret-vault", label: "Vault code" });
  return kept;
}

function inMemory(): Kept {
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, now: () => NOW, seatMarks });
  const attempt = (run: () => unknown): string => {
    try {
      run();
      return "ran";
    } catch (error) {
      return said(error);
    }
  };
  return seed({
    apply: (name, args, author) => attempt(() => store.rehearsal().apply({ name, args }, { author })),
    preview: (name, args, author) => attempt(() => store.previewAll([{ name, args }], { author })),
    may: (name, args, author) => JSON.stringify(mayRun(store, author, { act: name, args })),
    has: (id) => store.graph.has(id),
    keep: (name, args) => void store.apply({ name, args }, { author: keeper }),
  });
}

function throughPort(makePort: () => StoragePort): () => Kept {
  return () => {
    const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, now: () => NOW, seatMarks });
    const port = openPortStore<AnySchema>({ port: makePort(), app: app as never, now: () => NOW, seatMarks });
    const fresh = (): PortStore<AnySchema> => {
      const again = openPortStore<AnySchema>({ port: makePort(), app: app as never, now: () => NOW, seatMarks });
      again.commitOps(memory.log.opsFrom(0) as Operation[]);
      return again;
    };
    return seed({
      // Applied on a copy, so one call's record is never the next call's.
      apply: (name, args, author) => {
        const done = fresh().apply({ name, args }, { author });
        return done.ok ? "ran" : said(done.error);
      },
      preview: (name, args, author) => {
        const done = preview(port, [{ name, args }], { author });
        return done.ok ? "ran" : said(done.error);
      },
      may: (name, args, author) => JSON.stringify(mayRunThroughPort(port, author, [{ act: name, args }]).answers[0]),
      has: (id) => mayRunThroughPort(port, keeper, [{ act: "close-task", record: id }]).answers[0]!.answer !== "refused",
      port,
      keep: (name, args) => port.commitOps(memory.apply({ name, args }, { author: keeper }).ops as Operation[]),
    });
  };
}

const KEPT: readonly [string, () => Kept][] = [
  ["the memory store", inMemory],
  ["the memory port", throughPort(() => memoryPort())],
  ["the SQLite port", throughPort(() => sqlitePort({ database: new DatabaseSync(":memory:") }))],
];

/** Every way a seat asks of a call, said with the id it named as "the id". */
const answers = (kept: Kept, name: string, args: Record<string, unknown>, author: Principal): string => {
  const id = String(args["id"]);
  return [kept.apply(name, args, author), kept.preview(name, args, author), kept.may(name, args, author)].map((one) => one.replaceAll(id, "the id")).join("\n");
};

describe.each(KEPT)("an act that names the id it makes, in %s, answers as its seat sees the app", (_, open) => {
  it("answers the reader the same for an id a task it may not see holds, one a secret holds, and one nothing holds", () => {
    const kept = open();
    for (const name of ["add-task", "emit-task"]) {
      const args = (id: string) => ({ id, label: "One more", ...(name === "add-task" ? { team: "a" } : {}) });
      const nobody = answers(kept, name, args("task-nobody"), reader);
      expect(nobody).not.toMatch(/^ran/);
      expect(answers(kept, name, args("task-b1"), reader)).toBe(nobody);
      expect(answers(kept, name, args("secret-vault"), reader)).toBe(nobody);
      // A task it sees is no different: whether an id is held is not what it is answered by.
      expect(answers(kept, name, args("task-a1"), reader)).toBe(nobody);
    }
  });

  it("makes the reader's task under an id of its own, or one the act mints", () => {
    const kept = open();
    expect(kept.apply("add-task", { id: own("task-mine"), label: "Mine", team: "a" }, reader)).toBe("ran");
    expect(kept.preview("add-task", { id: own("task-mine"), label: "Mine", team: "a" }, reader)).toBe("ran");
    expect(JSON.parse(kept.may("add-task", { id: own("task-mine"), label: "Mine", team: "a" }, reader))).toEqual({ answer: "allowed" });
    expect(kept.apply("emit-task", { id: own("task-mine"), label: "Mine" }, reader)).toBe("ran");
    expect(kept.apply("file-task", { label: "Payroll run" }, reader)).toBe("ran");
  });

  it("answers the reader the same for an id of its own whether its task is in sight, out of it or gone", () => {
    const told = (then: (kept: Kept) => void) => {
      const kept = open();
      kept.keep("add-task", { id: own("task-mine"), label: "Mine", team: "a" });
      then(kept);
      return answers(kept, "add-task", { id: own("task-mine"), label: "Mine again", team: "a" }, reader);
    };
    const inSight = told(() => {});
    expect(inSight).not.toMatch(/^ran/);
    expect(told((kept) => kept.keep("move-team", { id: own("task-mine"), team: "b" }))).toBe(inSight);
    expect(told((kept) => kept.keep("remove-task", { id: own("task-mine") }))).toBe(inSight);
  });

  it("answers the reader the same for an id of its own handed to an act that mints, whether its task is in sight, out of it or gone", () => {
    const told = (then: (kept: Kept) => void) => {
      const kept = open();
      kept.keep("add-task", { id: own("task:mine"), label: "Mine", team: "a" });
      then(kept);
      return answers(kept, "file-task", { id: own("task:mine"), label: "Mine again" }, reader);
    };
    const inSight = told(() => {});
    expect(inSight).toMatch(/already taken/);
    expect(told((kept) => kept.keep("move-team", { id: own("task:mine"), team: "b" }))).toBe(inSight);
    expect(told((kept) => kept.keep("remove-task", { id: own("task:mine") }))).toBe(inSight);
  });

  it("refuses a text change that leaves out what it puts in the same way, whatever the record holds", () => {
    const kept = open();
    const one = (id: string, removed: string) => [kept.apply("emit-splice", { id, removed }, reader), kept.preview("emit-splice", { id, removed }, reader)].join("\n");
    const first = one("task-a1", "");
    expect(first).not.toMatch(/^ran/);
    expect(one("task-a1", "zzz")).toBe(first);
    expect(one("task-a1", "Sw")).toBe(first);
  });

  it("answers the reader the same for a record it may not see and one that does not exist, when an act changes it by its op", () => {
    const kept = open();
    for (const name of ["emit-close", "emit-remove"]) {
      const nobody = answers(kept, name, { id: "task-nobody" }, reader);
      expect(nobody).not.toMatch(/^ran/);
      expect(answers(kept, name, { id: "task-b1" }, reader)).toBe(nobody);
      expect(answers(kept, name, { id: "secret-vault" }, reader)).toBe(nobody);
    }
    expect(kept.apply("emit-close", { id: "task-a1" }, reader)).toBe("ran");
    expect(kept.apply("emit-close", { id: "task-b1" }, keeper)).toBe("ran");
  });

  it("answers the keeper and the system as before: a held id is taken, a free one is made", () => {
    const kept = open();
    for (const author of [keeper, system]) {
      expect(kept.apply("add-task", { id: "task-nobody", label: "One more", team: "a" }, author)).toBe("ran");
      expect(kept.preview("add-task", { id: "task-nobody", label: "One more", team: "a" }, author)).toBe("ran");
      expect(kept.apply("add-task", { id: "task-b1", label: "One more", team: "a" }, author)).toMatch(/Duplicate node id "task-b1"/);
      expect(kept.apply("emit-task", { id: "secret-vault", label: "One more" }, author)).toMatch(/Duplicate node id "secret-vault"/);
    }
    expect(JSON.parse(kept.may("add-task", { id: "task-nobody", label: "One more", team: "a" }, keeper))).toEqual({ answer: "allowed" });
    expect(kept.may("add-task", { id: "task-b1", label: "One more", team: "a" }, keeper)).toMatch(/Duplicate node id/);
  });
});

describe.each(KEPT.slice(1))("what the reader is told of a refusal through %s", (_, open) => {
  it("judges an act asked with an answer by the record as its seat is served it, and holds one whose record changed in the one sentence", () => {
    const kept = open();
    const store = kept.port!;
    kept.keep("add-task", { id: "task-a2", label: "Mop the stairs", team: "a" });
    const asOf = store.head;
    kept.keep("set-cost", { id: "task-a1", cost: 99 });
    kept.keep("set-cost", { id: "task-a2", cost: 5 });
    kept.keep("close-task", { id: "task-a2" });
    expect(store.apply({ name: "close-task", args: { id: "task-a1" }, ifUnchangedSince: asOf }, { author: reader }).ok).toBe(true);
    const held = store.apply({ name: "close-task", args: { id: "task-a2" }, ifUnchangedSince: asOf }, { author: reader });
    expect(held.ok).toBe(false);
    const error = (held as { readonly error: Error }).error;
    expect(error).toBeInstanceOf(ChangedSince);
    const told = JSON.stringify(refusalOf(error));
    expect(told).toBe(JSON.stringify({ reason: "invalid", sentence: "Somebody changed this since it was read, so nothing changed. Look at it again and try once more." }));
    expect(told).not.toMatch(/\d|cost/);
  });

  it("asks an act whose answer is more than a thousand changes old to look again", () => {
    const kept = open();
    const store = kept.port!;
    const asOf = store.head;
    for (let at = 0; at < 1_001; at++) kept.keep("set-cost", { id: "task-b1", cost: at });
    const pressed = store.apply({ name: "close-task", args: { id: "task-a1" }, ifUnchangedSince: asOf }, { author: reader });
    expect((pressed as { readonly error?: Error }).error).toBeInstanceOf(ChangedSince);
  });
});

describe("what a seat is told of a refusal", () => {
  it("says a change over the app's limits in one sentence, with none of the app's totals", () => {
    for (const error of [new LimitError("records", 3, 4), new LimitError("graphBytes", 1024, 4096)]) {
      expect(refusalOf(error)).toEqual({ reason: "limit", sentence: OVER_THE_APPS_LIMITS });
      expect(sentenceToSeat(error)).toBe(OVER_THE_APPS_LIMITS);
    }
    // One change larger than one change may be is told to make it in smaller parts, with no count.
    for (const error of [new LimitError("perOp.primitives", 2, 9), new LimitError("perOp.bytes", 10, 20)]) expect(refusalOf(error)).toEqual({ reason: "limit", sentence: LARGER_THAN_ONE_CHANGE });
    expect(`${OVER_THE_APPS_LIMITS} ${LARGER_THAN_ONE_CHANGE}`).not.toMatch(/\d/);
  });

  it("says an act that read past its working set by the act alone, never the kinds it read", () => {
    const named = new ReadsPastItsWorkingSet("close-task", ["secret", "task"]);
    const whole = new ReadsPastItsWorkingSet("close-task", []);
    expect(refusalOf(named).sentence).toBe(refusalOf(whole).sentence);
    expect(sentenceToSeat(named)).not.toContain("secret");
  });

  it("says a change over the app's limits so in the words a form or a list of acts is told", () => {
    expect(failureWords(schema as never, [], new LimitError("records", 3, 4))).toBe(OVER_THE_APPS_LIMITS);
  });

  it("says any other error in its own words", () => {
    expect(sentenceToSeat(new Error("This task is closed already."))).toBe("This task is closed already.");
  });
});

describe("graview check", () => {
  it("warns of an act that takes the id it makes from its arguments, run by a role that does not see every record", () => {
    const found = checkApp(app as never).findings.filter((one) => one.code === "act-takes-its-records-id");
    expect(found.map((one) => one.where)).toEqual(['defineMutation("add-task").input.id', 'defineMutation("emit-task").input.id']);
    expect(found.every((one) => one.severity === "warning")).toBe(true);
    // A role that sees everything, or an act that mints its own ids, is asked nothing.
    const everything = defineApp({ name: "teams", schema, mutations: [...MUTATIONS, ...installation.mutations] as never, policy: installation.withPolicy({ grants: [{ roles: ["keeper", "reader"], mutations: "*" }], sees: [{ roles: "*", kinds: ["task", "secret", ...installation.kinds.map((kind) => kind.kind)] }] }) });
    expect(checkApp(everything as never).findings.filter((one) => one.code === "act-takes-its-records-id")).toEqual([]);
    // A field kept from a role keeps no record from it.
    const fieldsKept = defineApp({ name: "teams", schema, mutations: [...MUTATIONS, ...installation.mutations] as never, policy: installation.withPolicy({ grants: [{ roles: ["keeper", "reader"], mutations: "*" }], sees: [{ roles: "*", kinds: ["task", "secret", ...installation.kinds.map((kind) => kind.kind)] }, { roles: ["reader"], kinds: ["task"], fields: ["label", "status", "team"] }] }) });
    expect(checkApp(fieldsKept as never).findings.filter((one) => one.code === "act-takes-its-records-id")).toEqual([]);
  });
});
