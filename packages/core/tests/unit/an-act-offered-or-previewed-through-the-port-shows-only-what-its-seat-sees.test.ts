import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { ActRefusal, createSchema, declareInstallation, defineApp, defineMutation, defineNode, nodeRef, refusalOf, seatMark, Store, z, type AnySchema, type Operation, type Principal } from "../../src/index.js";
import { mayRun, type MayRunAsk } from "../../src/seat.js";
import { memoryPort } from "../../src/storage/memory.js";
import { ChangedSince, openPortStore, type PortStore } from "../../src/storage/port-store.js";
import { sqlitePort } from "../../src/storage/sqlite-port.js";
import { windowAskOf } from "../../src/storage/window-ask.js";
import type { StoragePort } from "../../src/storage/port.js";
import type { AppLimitsTier } from "../../src/limits.js";
import { suggest } from "../../src/tidying.js";
import { mayRun as mayRunThroughPort, preview } from "../../src/storage/preview.js";

/*
 * AN ACT OFFERED OR PREVIEWED THROUGH THE PORT SHOWS ONLY WHAT ITS SEAT SEES
 * (Graview HQ feature:f-page-opens-on-windows, piece 3). A page on an app
 * served through its port asks which acts it may offer (`mayRun`) and what
 * a gesture would do before it is made (`preview`), each judged on the
 * act's working set and nothing written. A reader who sees only team A's
 * tasks, and never their cost, is answered as the memory store answers
 * it; is answered of a task it may not see as of one that does not exist;
 * is shown, of a gesture, only the records it sees before or after, never
 * a field it is not shown, and counted nothing else; and an answer it was
 * given ages: once somebody changes the record, an act on the old answer
 * is held as a change since, and asking again says what holds now. Through
 * the memory port and the SQLite port alike, and through the one door a
 * page asks by (`windowAskOf`), held to the app's limits.
 */

const installation = declareInstallation({ roles: ["keeper", "reader"], admin: "keeper" });
const task = defineNode("task", {
  fields: z.object({ label: z.string().min(1), status: z.enum(["open", "closed"]), team: z.enum(["a", "b"]), cost: z.number().optional() }),
  edges: { twin: { to: ["task"], cardinality: "one" } },
  plural: "Tasks",
});
const secret = defineNode("secret", { fields: z.object({ label: z.string().min(1) }), plural: "Secrets" });
/** A note is about one task, which it cannot do without. */
const note = defineNode("note", { fields: z.object({ label: z.string().min(1), about: z.string() }), plural: "Notes" });
const schema = createSchema([task, secret, note, ...installation.kinds]);

const closeTask = defineMutation("close-task", {
  title: "Close",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["status"],
  input: z.object({ id: nodeRef(["task"]) }),
  apply(ctx, args) {
    if ((ctx.graph.getNode(args.id) as { status?: string } | undefined)?.status === "closed") throw new ActRefusal("This task is closed already.");
    ctx.patchNode(args.id, { status: "closed" } as never);
  },
});
const reopenTask = defineMutation("reopen-task", {
  title: "Reopen",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["status"],
  input: z.object({ id: nodeRef(["task"]) }),
  apply(ctx, args) {
    if ((ctx.graph.getNode(args.id) as { status?: string } | undefined)?.status === "open") throw new ActRefusal("This task is open already.");
    ctx.patchNode(args.id, { status: "open" } as never);
  },
});
/** Closes a task and its twin, whichever team the twin is on. */
const closePair = defineMutation("close-pair", {
  title: "Close with its twin",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["status"],
  reads: ["task"],
  input: z.object({ id: nodeRef(["task"]) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { status: "closed" } as never);
    for (const twin of ctx.graph.out(args.id, "twin")) ctx.patchNode(twin.id, { status: "closed" } as never);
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
const relabel = defineMutation("relabel", {
  title: "Relabel",
  subject: { kinds: ["task"], arg: "id" },
  writes: ["label"],
  input: z.object({ id: nodeRef(["task"]), label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { label: args.label } as never);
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
const addTask = defineMutation("add-task", {
  title: "Add a task",
  creates: ["task"],
  input: z.object({ id: z.string(), label: z.string().min(1), team: z.enum(["a", "b"]), cost: z.number().optional(), twin: z.string().optional() }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "task", label: args.label, status: "open", team: args.team, ...(args.cost !== undefined ? { cost: args.cost } : {}) } as never);
    if (args.twin) ctx.addEdge({ kind: "twin", from: args.id, to: args.twin } as never);
  },
});
const fileSecret = defineMutation("file-secret", {
  title: "File a secret",
  creates: ["secret"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId("secret", "secret"), kind: "secret", label: args.label } as never);
  },
});
const addNote = defineMutation("add-note", {
  title: "Add a note",
  creates: ["note"],
  input: z.object({ id: z.string(), label: z.string().min(1), about: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: args.id, kind: "note", label: args.label, about: args.about } as never);
  },
});
const MUTATIONS = [addNote, closeTask, reopenTask, closePair, moveTeam, relabel, setCost, addTask, fileSecret];
const policy = installation.withPolicy({
  grants: [
    { roles: ["keeper"], mutations: "*" },
    { roles: ["reader"], mutations: ["close-task", "reopen-task", "close-pair", "move-team", "relabel", "file-secret", "add-task", "add-note", "vote-suggestion"] },
  ],
  sees: [
    { roles: ["keeper"], kinds: ["task", "secret", "note", ...installation.kinds.map((kind) => kind.kind)] },
    { roles: ["reader"], kinds: ["task"], where: { field: "team", is: ["a"] }, fields: ["label", "status", "team"] },
    { roles: ["reader"], kinds: ["note"] },
  ],
});
const app = defineApp({ name: "teams", schema, mutations: [...MUTATIONS, ...installation.mutations] as never, policy });

const keeper: Principal = { kind: "human", id: "user:kay", name: "Kay", roles: ["keeper"] };
const reader: Principal = { kind: "human", id: "user:rea", name: "Rea", roles: ["reader"] };
const NOW = "2026-12-29T10:00:00.000Z";
/** The app's own secret, which marks the ids each seat may ask for (`StoreOptions.seatMarks`). */
const SECRET = "teams-secret";
const seatMarks = (me: string) => seatMark(me, SECRET);
/** An id of the reader's own: one ending in its mark, as a seat that does not see everything asks for. */
const own = (id: string) => `${id}.${seatMarks(reader.id!)}`;

const PORTS: readonly [string, () => StoragePort][] = [
  ["the memory port", () => memoryPort()],
  ["the SQLite port", () => sqlitePort({ database: new DatabaseSync(":memory:") })],
];

interface Fixture {
  readonly store: PortStore<AnySchema>;
  readonly memory: Store<AnySchema>;
  /** Acts as the keeper through the memory store, and commits what it made through the port. */
  act(name: string, args: Record<string, unknown>): void;
}

/**
 * Team A's open task a1, whose twin b1 is team B's and costs 20; a1 costs
 * 10; a2 is team A's and closed; one secret. Kept through a port, and the
 * same in memory.
 */
function teams(port: StoragePort, { limits }: { readonly limits?: AppLimitsTier } = {}): Fixture {
  const memory = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, policy: app.policy, now: () => NOW, seatMarks });
  const store = openPortStore<AnySchema>({ port, app: app as never, now: () => NOW, seatMarks, ...(limits ? { limits } : {}) });
  const act = (name: string, args: Record<string, unknown>) => store.commitOps(memory.apply({ name, args }, { author: keeper }).ops as Operation[]);
  act("add-task", { id: "task-b1", label: "Payroll run", team: "b", cost: 20 });
  act("add-task", { id: "task-a1", label: "Sweep the hall", team: "a", cost: 10, twin: "task-b1" });
  act("add-task", { id: "task-a2", label: "Lock up", team: "a" });
  act("close-task", { id: "task-a2" });
  act("file-secret", { label: "Vault code" });
  return { store, memory, act };
}

/** The asks a reader's menu on each task makes. */
const ASKS: readonly MayRunAsk[] = ["task-a1", "task-a2", "task-b1", "task-nobody"].flatMap((record) => [
  { act: "close-task", record },
  { act: "reopen-task", record },
  { act: "close-pair", record },
  { act: "relabel", record },
  { act: "relabel", record, args: { label: "Swept" } },
  { act: "move-team", record, args: { team: "b" } },
  { act: "set-cost", record, args: { cost: 1 } },
]);

/** An answer with the id it names said as "the id": what is said of one record and of another, compared. */
const named = (value: unknown, id: string): string => JSON.stringify(value).replaceAll(id, "the id");

describe.each(PORTS)("an act offered or previewed through %s shows only what its seat sees", (_, makePort) => {
  it("answers which acts the reader may run exactly as the memory store answers, and writes nothing", () => {
    const { store, memory } = teams(makePort());
    const head = store.head;
    const written = store.rows.written;
    const asked = mayRunThroughPort(store, reader, ASKS);
    expect(asked.asOf).toBe(head);
    expect(asked.answers).toEqual(ASKS.map((ask) => mayRun(memory, reader, ask)));
    expect(store.head).toBe(head);
    expect(store.rows.written).toBe(written);
    // The keeper too, who sees every record and its cost.
    expect(mayRunThroughPort(store, keeper, ASKS).answers).toEqual(ASKS.map((ask) => mayRun(memory, keeper, ask)));
  });

  it("never offers an act that is then refused: each act it says is allowed runs", () => {
    const { store } = teams(makePort());
    const answers = mayRunThroughPort(store, reader, ASKS).answers;
    expect(answers.filter((answer) => answer.answer === "allowed").length).toBeGreaterThan(2);
    answers.forEach((answer, at) => {
      if (answer.answer !== "allowed") return;
      const { act, record, args } = ASKS[at]!;
      const fresh = teams(makePort()).store;
      const done = fresh.apply({ name: act, args: { id: record, ...args } }, { author: reader });
      expect(done.ok ? "ran" : refusalOf(done.error).sentence).toBe("ran");
    });
  });

  it("answers a task the reader may not see exactly as one that does not exist", () => {
    const { store } = teams(makePort());
    for (const ask of ASKS.filter((one) => one.record === "task-b1")) {
      const hidden = mayRunThroughPort(store, reader, [ask]).answers;
      const nobody = mayRunThroughPort(store, reader, [{ ...ask, record: "task-nobody" }]).answers;
      expect(named(hidden, "task-b1")).toBe(named(nobody, "task-nobody"));
    }
  });

  it("ages: once somebody changes the record, an act on the old answer is held as a change since, and asking again says what holds now", () => {
    const { store, act } = teams(makePort());
    const offered = mayRunThroughPort(store, reader, [{ act: "close-task", record: "task-a1" }]);
    expect(offered.answers).toEqual([{ answer: "allowed" }]);
    act("relabel", { id: "task-a1", label: "Sweep the yard" });
    const pressed = store.apply({ name: "close-task", args: { id: "task-a1" }, ifUnchangedSince: offered.asOf }, { author: reader });
    expect(pressed.ok).toBe(false);
    const error = (pressed as { readonly error: Error }).error;
    expect(error).toBeInstanceOf(ChangedSince);
    // Said to a person as what happened, never as the app's seq.
    expect(refusalOf(error).sentence).toMatch(/^Somebody changed this/);
    expect(refusalOf(error).sentence).not.toMatch(/\d/);
    expect(store.head).toBe(offered.asOf + 1);
    // Closed meanwhile, the act is refused for what holds now, and asking again says so.
    act("close-task", { id: "task-a1" });
    const again = store.apply({ name: "close-task", args: { id: "task-a1" }, ifUnchangedSince: offered.asOf }, { author: reader });
    expect(again.ok ? "ran" : refusalOf(again.error).sentence).toBe("This task is closed already.");
    expect(mayRunThroughPort(store, reader, [{ act: "close-task", record: "task-a1" }]).answers).toEqual([{ answer: "refused", rule: "condition", reason: "refused", message: "This task is closed already." }]);
  });

  it("refuses an act it would allow but for the app's limits, as apply refuses it, to a seat that sees the whole app alone", () => {
    const { store } = teams(makePort(), { limits: { records: 4 } });
    const ask: MayRunAsk = { act: "add-task", args: { id: own("task-a9"), label: "One more", team: "a" } };
    expect(mayRunThroughPort(store, keeper, [ask]).answers).toEqual([expect.objectContaining({ answer: "refused", reason: "limit" })]);
    expect(preview(store, [{ name: ask.act, args: ask.args! }], { author: keeper })).toMatchObject({ ok: false });
    expect(store.apply({ name: "add-task", args: ask.args! }, { author: keeper }).ok).toBe(false);
    expect(mayRunThroughPort(store, keeper, [{ act: "close-task", record: "task-a1" }]).answers).toEqual([{ answer: "allowed" }]);
    // How near the app is to its limits turns on records the reader may not see: it is told so only when it acts.
    expect(mayRunThroughPort(store, reader, [ask]).answers).toEqual([{ answer: "allowed" }]);
    expect(preview(store, [{ name: ask.act, args: ask.args! }], { author: reader })).toMatchObject({ ok: true });
    expect(store.apply({ name: "add-task", args: ask.args! }, { author: reader }).ok).toBe(false);
  });

  it("answers a vote on a suggestion as the memory store answers it", () => {
    const { store, memory } = teams(makePort());
    const actor = { kind: "system", id: "tidying", name: "Graview, tidying", automated: true, tidying: true } as const;
    const op = suggest(memory, [{ name: "relabel", args: { id: "task-a1", label: "Sweep it all" } }], { author: actor as never, lineage: { basis: "It was swept last week", confidence: 0.6 } })!;
    store.commitOps([op]);
    const ask: MayRunAsk = { act: "vote-suggestion", args: { suggestion: op.id, vote: "for" } };
    // Who sees the record it is on votes, as in memory; the reader is answered as the memory store answers it too.
    expect(mayRunThroughPort(store, keeper, [ask]).answers).toEqual([{ answer: "allowed" }]);
    expect(mayRunThroughPort(store, keeper, [ask]).answers).toEqual([mayRun(memory, keeper, ask)]);
    expect(mayRunThroughPort(store, reader, [ask]).answers).toEqual([mayRun(memory, reader, ask)]);
  });

  it("previews a record whose field names a record the same gesture makes, as it is served once made", () => {
    const { store } = teams(makePort());
    const previewed = preview(store, [
        { name: "add-task", args: { id: own("task-a5"), label: "Stack chairs", team: "a" } },
        { name: "add-note", args: { id: own("note-1"), label: "Ask Sam", about: own("task-a5") } },
      ],
      { author: reader },);
    if (!previewed.ok) throw previewed.error;
    expect(previewed.records.map((one) => [one.id, one.after?.["about"] ?? one.after?.["label"]])).toEqual([
      [own("task-a5"), "Stack chairs"],
      [own("note-1"), own("task-a5")],
    ]);
    expect(previewed.said).toBe("This would add 2 records.");
  });

  it("previews a gesture as the reader is served each record before and after, never a field it is not shown, and writes nothing", () => {
    const { store } = teams(makePort());
    const head = store.head;
    const written = store.rows.written;
    const previewed = preview(store, [{ name: "close-pair", args: { id: "task-a1" } }], { author: reader });
    if (!previewed.ok) throw previewed.error;
    expect(previewed.asOf).toBe(head);
    expect(previewed.records.map((one) => one.id)).toEqual(["task-a1"]);
    expect(previewed.records[0]!.before).toMatchObject({ id: "task-a1", status: "open" });
    expect(previewed.records[0]!.after).toMatchObject({ id: "task-a1", status: "closed" });
    expect(previewed.said).toBe("This would change 1 record.");
    const text = JSON.stringify(previewed);
    expect(text).not.toContain("task-b1");
    expect(text).not.toContain("Payroll");
    expect(text).not.toContain("cost");
    expect(store.head).toBe(head);
    expect(store.rows.written).toBe(written);
    // Made, the gesture changes what the preview said, and nothing else.
    const done = store.applyAll([{ name: "close-pair", args: { id: "task-a1" } }], { author: reader });
    expect(done.ok && done.ops.flatMap((op) => op.primitives.map((one) => ("id" in one ? one.id : "")))).toEqual(["task-a1"]);
  });

  it("leaves out a record the gesture makes that the reader may not see, and counts it nowhere", () => {
    const { store } = teams(makePort());
    const hidden = preview(store, [{ name: "file-secret", args: { label: "Count the till" } }], { author: reader });
    if (!hidden.ok) throw hidden.error;
    expect(hidden).toEqual({ ok: true, asOf: store.head, records: [], links: { added: [], removed: [] }, said: "Nothing you see would change." });
    // Made, it is there: the preview said nothing of it.
    const made = store.applyAll([{ name: "file-secret", args: { label: "Count the till" } }], { author: reader });
    expect(made.ok && made.ops.flatMap((op) => op.primitives.map((one) => one.op))).toEqual(["add-node"]);
    expect(store.countSeen(keeper, "secret").count).toBe(2);
  });

  it("shows the keeper, who sees everything, the twin and its cost", () => {
    const { store } = teams(makePort());
    const previewed = preview(store, [{ name: "close-pair", args: { id: "task-a1" } }], { author: keeper });
    if (!previewed.ok) throw previewed.error;
    expect(previewed.records.map((one) => one.id).sort()).toEqual(["task-a1", "task-b1"]);
    expect(previewed.records.find((one) => one.id === "task-b1")!.after).toMatchObject({ status: "closed", cost: 20 });
    expect(previewed.said).toBe("This would change 2 records.");
  });

  it("says a record it makes that the reader may not see nowhere: filing one secret previews as filing another", () => {
    const { store } = teams(makePort());
    const one = preview(store, [{ name: "file-secret", args: { label: "Board minutes" } }], { author: reader });
    const other = preview(store, [{ name: "file-secret", args: { label: "Lunch order" } }], { author: reader });
    if (!one.ok || !other.ok) throw new Error("refused");
    expect(one.records).toEqual([]);
    expect(one.links).toEqual({ added: [], removed: [] });
    expect(JSON.stringify(one)).toBe(JSON.stringify(other));
    expect(JSON.stringify(one)).not.toContain("Board");
    // And as a gesture that changes nothing at all.
    const nothing = preview(store, [], { author: reader });
    if (!nothing.ok) throw nothing.error;
    expect({ ...one }).toEqual({ ...nothing });
  });

  it("shows a record the gesture takes out of the reader's sight as before with no after, and one it adds with its link", () => {
    const { store } = teams(makePort());
    const moved = preview(store, [{ name: "move-team", args: { id: "task-a1", team: "b" } }], { author: reader });
    if (!moved.ok) throw moved.error;
    expect(moved.records).toHaveLength(1);
    expect(moved.records[0]).toMatchObject({ id: "task-a1", before: { team: "a" } });
    expect(moved.records[0]!.after).toBeUndefined();
    expect(moved.said).toBe("This would take 1 record out of what you see.");
    const added = preview(store, [{ name: "add-task", args: { id: own("task-a3"), label: "Fold chairs", team: "a", twin: "task-a2" } }], { author: reader });
    if (!added.ok) throw added.error;
    expect(added.records).toEqual([{ id: own("task-a3"), after: expect.objectContaining({ id: own("task-a3"), label: "Fold chairs" }) }]);
    expect(added.links.added).toEqual([expect.objectContaining({ kind: "twin", from: own("task-a3"), to: "task-a2" })]);
    // A twin across the teams is a record the reader may not see: refused as one that does not exist.
    const words = (twin: string) => {
      const across = preview(store, [{ name: "add-task", args: { id: own("task-a4"), label: "Fold tables", team: "a", twin } }], { author: reader });
      return across.ok ? "previewed" : refusalOf(across.error).sentence.replaceAll(twin, "the id");
    };
    expect(words("task-b1")).not.toBe("previewed");
    expect(words("task-b1")).toBe(words("task-nobody"));
  });

  it("refuses a preview as the act would be refused, a task the reader may not see as one that does not exist", () => {
    const { store } = teams(makePort());
    const words = (id: string) => {
      const previewed = preview(store, [{ name: "close-task", args: { id } }], { author: reader });
      return previewed.ok ? "previewed" : refusalOf(previewed.error).sentence;
    };
    expect(words("task-b1").replaceAll("task-b1", "the id")).toBe(words("task-nobody").replaceAll("task-nobody", "the id"));
    expect(words("task-a2")).toBe("This task is closed already.");
  });
});

describe.each(PORTS)("a page asks which acts it may offer and what a gesture would do through the one door, through %s", (_, makePort) => {
  it("answers the store's own answers, as of what the socket was told", () => {
    const { store } = teams(makePort());
    const socket = windowAskOf(store).connect(reader);
    const asked = socket.may({ asks: ASKS.slice(0, 7) });
    expect(asked).toEqual({ ok: true, asOf: 0, since: expect.stringMatching(/^c\./), answers: mayRunThroughPort(store, reader, ASKS.slice(0, 7)).answers });
    const previewed = socket.preview({ calls: [{ name: "close-pair", args: { id: "task-a1" } }] });
    const own = preview(store, [{ name: "close-pair", args: { id: "task-a1" } }], { author: reader });
    if (!own.ok) throw own.error;
    expect(previewed).toEqual({ ok: true, asOf: 0, since: expect.stringMatching(/^c\./), records: own.records, links: own.links, said: own.said });
  });

  it("hands a sealed instant a page gives back with the act it presses, so a record changed since is held as a change since", () => {
    const { store, act } = teams(makePort());
    const door = windowAskOf(store);
    const socket = door.connect(reader);
    const asked = socket.may({ asks: [{ act: "close-task", record: "task-a1" }] });
    if (!asked.ok) throw new Error(asked.words);
    expect(socket.since(asked.since)).toBe(store.head);
    // Another seat's socket, a changed byte and a made-up one say nothing.
    expect(door.connect(keeper).since(asked.since)).toBeUndefined();
    expect(socket.since(asked.since.slice(0, -2) + (asked.since.endsWith("A") ? "BB" : "AA"))).toBeUndefined();
    expect(socket.since("c.nothing")).toBeUndefined();
    expect(socket.since(12)).toBeUndefined();
    act("relabel", { id: "task-a1", label: "Sweep the yard" });
    const pressed = store.apply({ name: "close-task", args: { id: "task-a1" }, ifUnchangedSince: socket.since(asked.since)! }, { author: reader });
    expect(!pressed.ok && pressed.error).toBeInstanceOf(ChangedSince);
  });

  it("says a gesture over the app's limits without its totals, and to the reader the same whatever it may not see", () => {
    const said = (secrets: number, seat: Principal) => {
      const { store, act } = teams(makePort(), { limits: { records: 6 } });
      for (let n = 0; n < secrets; n++) act("file-secret", { label: `Extra ${n}` });
      const socket = windowAskOf(store).connect(seat);
      const calls = [1, 2, 3].map((n) => ({ name: "add-task", args: { id: own(`task-a${n + 10}`), label: `More ${n}`, team: "a" } }));
      return JSON.stringify([socket.preview({ calls }), socket.may({ asks: calls.map((call) => ({ act: call.name, args: call.args })) })]).replace(/"c\.[A-Za-z0-9_-]+"/g, "since");
    };
    expect(said(0, reader)).toBe(said(2, reader));
    expect(said(0, keeper)).toContain("past what it may hold");
    expect(said(0, keeper)).not.toMatch(/\d+ records|make it/);
  });

  it("reads only what an ask says, and refuses one that is not an ask", () => {
    const { store } = teams(makePort());
    const socket = windowAskOf(store, { limits: { asksPerSecond: 100 } }).connect(reader);
    // Nothing in an ask names a seat: a seat it carries is passed over.
    expect(socket.may({ asks: [{ act: "set-cost", record: "task-a1", args: { cost: 1 }, seat: keeper, author: keeper }] })).toEqual({ ok: true, asOf: 0, since: expect.stringMatching(/^c\./), answers: mayRunThroughPort(store, reader, [{ act: "set-cost", record: "task-a1", args: { cost: 1 } }]).answers });
    expect(socket.preview({ calls: [{ name: "set-cost", args: { id: "task-a1", cost: 1 } }], author: keeper })).toMatchObject({ ok: false, reason: "refused" });
    for (const wrong of [undefined, null, [], { asks: "close-task" }, { asks: [{ act: 3 }] }, { asks: [{ act: "close-task", record: 4 }] }, { asks: [{ act: "close-task", args: [] }] }, { asks: Array.from({ length: 65 }, () => ({ act: "close-task" })) }]) {
      expect(socket.may(wrong)).toMatchObject({ ok: false, reason: "invalid" });
    }
    for (const wrong of [undefined, { calls: {} }, { calls: [{ name: 1, args: {} }] }, { calls: [{ name: "relabel", args: "x" }] }, { calls: Array.from({ length: 65 }, () => ({ name: "relabel", args: {} })) }]) {
      expect(socket.preview(wrong)).toMatchObject({ ok: false, reason: "invalid" });
    }
  });

  it("says a refused preview in its sentence, a task the reader may not see as one that does not exist", () => {
    const { store } = teams(makePort());
    const socket = windowAskOf(store).connect(reader);
    const hidden = socket.preview({ calls: [{ name: "close-task", args: { id: "task-b1" } }] });
    const nobody = socket.preview({ calls: [{ name: "close-task", args: { id: "task-nobody" } }] });
    expect(hidden).toMatchObject({ ok: false, reason: "refused" });
    expect(named(hidden, "task-b1")).toBe(named(nobody, "task-nobody"));
  });

  it("holds a page to the asks a second the app allows, and its seat across its pages", () => {
    const { store } = teams(makePort());
    let at = 1_000_000;
    const door = windowAskOf(store, { now: () => at, limits: { asksPerSecond: 3 } });
    expect(door.limits.asksPerSecond).toBe(3);
    const socket = door.connect(reader);
    const ask = { asks: [{ act: "close-task", record: "task-a1" }] };
    for (let n = 0; n < 3; n++) expect(socket.may(ask)).toMatchObject({ ok: true });
    expect(socket.preview({ calls: [] })).toMatchObject({ ok: false, reason: "limit" });
    // Asking what to offer spends nothing of what opens windows.
    expect(socket.open({ kind: "task", limit: 5 })).toMatchObject({ ok: true });
    at += 1_000;
    expect(socket.may(ask)).toMatchObject({ ok: true });
    // The same person's pages share what the person may ask: three pages' worth a second.
    at += 10_000;
    const pages = [door.connect(reader), door.connect(reader), door.connect(reader)];
    for (const page of [socket, ...pages.slice(0, 2)]) for (let n = 0; n < 3; n++) expect(page.may(ask)).toMatchObject({ ok: true });
    expect(pages[2]!.may(ask)).toMatchObject({ ok: false, reason: "limit" });
  });

  it("answers nothing on a socket that was closed", () => {
    const { store } = teams(makePort());
    const socket = windowAskOf(store).connect(reader);
    socket.end();
    expect(socket.may({ asks: [] })).toMatchObject({ ok: false, reason: "invalid" });
    expect(socket.preview({ calls: [] })).toMatchObject({ ok: false, reason: "invalid" });
  });
});
