import { describe, expect, it } from "vitest";
import { createSchema, defineApp, defineMutation, defineNode, z, type AnySchema, type Principal } from "../../src/index.js";
import { memoryPort, openPortStore } from "../../src/storage/index.js";

/*
 * Security and reliability fixes (0.4.17): batches named through the port.
 */

const note = defineNode("note", { fields: z.object({ title: z.string().min(1) }), plural: "Notes" });
const addNote = defineMutation("add-note", {
  title: "Add a note",
  creates: ["note"],
  input: z.object({ title: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.title, "note"), kind: "note", title: args.title } as never);
  },
});
const app = defineApp({ name: "notes", schema: createSchema([note]), mutations: [addNote] as never });
const ada: Principal = { kind: "human", id: "user:ada", name: "Ada" };
const bo: Principal = { kind: "human", id: "user:bo", name: "Bo" };
const agentFor = (person: Principal): Principal => ({ kind: "agent", id: "agent:claude", name: "Claude", onBehalfOf: person });

const fresh = () => openPortStore<AnySchema>({ port: memoryPort(), app: app as never });
const add = (store: ReturnType<typeof fresh>, author: Principal, batch: string, title: string) => store.applyAll([{ name: "add-note", args: { title } }], { author, batch });
const landed = (result: ReturnType<typeof add>): string => (result.ok ? result.ops[0]!.batch! : `refused: ${result.error.message}`);
const suffix = (batch: string): string => batch.slice(batch.indexOf("~") + 1);

describe("security and reliability fixes 0.4.17, batches", () => {
  it("case 1: one name, two seats", () => {
    const store = fresh();
    const first = add(store, ada, "batch:tab:1", "Ada's");
    const second = add(store, bo, "batch:tab:1", "Bo's");
    expect(first.ok && second.ok).toBe(true);
    expect(landed(first)).toMatch(/^batch:tab:1~[0-9a-f]{16}$/);
    expect(landed(second)).toMatch(/^batch:tab:1~[0-9a-f]{16}$/);
    expect(landed(second)).not.toBe(landed(first));
    expect(store.namedBatch("batch:tab:1", ada)).toMatchObject({ batch: landed(first), ops: [expect.objectContaining({ batch: landed(first) })] });
    expect(store.namedBatch("batch:tab:1", bo)).toMatchObject({ batch: landed(second), ops: [expect.objectContaining({ batch: landed(second) })] });
    expect(store.namedBatch("batch:tab:2", bo)).toBeUndefined();
  });

  it("case 2: a name given first by another seat", () => {
    const store = fresh();
    add(store, ada, "batch:tab:1", "Ada's first");
    expect(add(store, bo, "batch:tab:2", "Bo's").ok).toBe(true);
    const next = add(store, ada, "batch:tab:2", "Ada's second");
    expect(next.ok).toBe(true);
    // Each takes back its own by the batch its change landed in, and only its own.
    expect(store.undo([landed(next)], { author: ada }).ok).toBe(true);
    expect(store.countSeen(ada, "note").count).toBe(2);
    expect(store.namedBatch("batch:tab:2", bo)?.ops).toHaveLength(1);
  });

  it("case 3: seats apart", () => {
    const store = fresh();
    const seats = [ada, bo, agentFor(ada), agentFor(bo)];
    for (const seat of seats) expect(add(store, seat, "batch:tab:1", "Each").ok, seat.name).toBe(true);
    for (const seat of seats) expect(add(store, seat, "batch:tab:1", "Each again").ok, seat.name).toBe(false);
    // The same seat however it is dressed is one.
    expect(add(store, { ...ada, name: "Ada L." }, "batch:tab:1", "Dressed").ok).toBe(false);
  });

  it("case 4: what a batch says", () => {
    const store = fresh();
    const batches = [add(store, ada, "batch:tab:1", "One"), add(store, ada, "batch:tab:2", "Two"), add(store, bo, "batch:tab:3", "Three")].map(landed);
    // Each part after the name its own, the same seat's two alike in nothing.
    expect(new Set(batches.map(suffix)).size).toBe(3);
    expect(add(fresh(), ada, "batch:tab:1", "One").ok && landed(add(fresh(), ada, "batch:tab:1", "One"))).not.toBe(batches[0]);
  });
});
