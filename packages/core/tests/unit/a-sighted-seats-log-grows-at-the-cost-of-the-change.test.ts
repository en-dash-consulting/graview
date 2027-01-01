import { describe, expect, it } from "vitest";
import { bindSchema, createSchema, defineNode, logSeenBy, nodeRef, Store, z, type AnySchema, type GraphSnapshot, type Operation, type Policy, type Principal } from "../../src/index.js";

/**
 * A SIGHTED SEAT'S LOG GROWS AT THE COST OF THE CHANGE, NOT OF THE APP
 * (Graview HQ feature:f-seat-log-grows-without-rejudging). A sight that an
 * op can move without touching its record (`SightCondition.moves`: a
 * comment shown while the topic it is about is seen) has the served log
 * judge such records again after a change. It read every id the log was
 * ever judged by to find them: change plus serve cost 0.77 ms at 20,000
 * ops and 5.2 ms at 100,000 on Graview Cloud, against 0.07 and 0.24 ms
 * for the change alone, paid by every sighted seat on every change. The
 * ids judged are kept by kind, so a change reads the kinds it can move.
 * Measured against the change itself in the same process, so a slower
 * machine moves both: serving the grown log costs at most twice the
 * change, where reading every id judged cost thirty times it and more.
 */
const note = defineNode("note", { fields: z.object({ title: z.string() }) });
const topic = defineNode("topic", { fields: z.object({ title: z.string() }) });
const comment = defineNode("comment", { fields: z.object({ title: z.string() }), edges: { about: { to: ["topic"] } } });
const schema = createSchema([note, topic, comment]);
const { defineMutation } = bindSchema(schema);
const add = defineMutation("add", {
  title: "Add",
  creates: ["note"],
  input: z.object({ title: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.title, "note"), kind: "note", title: args.title });
  },
});
const retitle = defineMutation("retitle", {
  title: "Retitle",
  subject: { kinds: ["note"], arg: "id" },
  writes: ["title"],
  input: z.object({ id: nodeRef(["note"]), title: z.string() }),
  apply(ctx, args) {
    ctx.patchNode(args.id, { title: args.title });
  },
});
const mutations = [add, retitle] as never;
const reader: Principal = { kind: "human", id: "person:pat", roles: ["reader"] };
const grants: Policy["grants"] = [{ roles: "*", mutations: "*" }];
const SIGHTS: Record<string, Policy> = {
  // A comment is shown while the topic it is about is seen: an op on any record may move it.
  "a seat whose sight moves without a touch": { grants, sees: [{ roles: ["reader"], kinds: ["note", "topic"] }, { roles: ["reader"], kinds: ["comment"], follows: "about" }] },
  "a seat whose sight moves only by a touch": { grants, sees: [{ roles: ["reader"], kinds: ["note", "topic"] }] },
};

/** The app as it stood at each count of ops: one note added an op. */
function grown(counts: readonly number[]): Map<number, { readonly snapshot: GraphSnapshot; readonly log: readonly Operation[] }> {
  const store = new Store<AnySchema>({ schema: schema as unknown as AnySchema, mutations });
  const at = new Map<number, { readonly snapshot: GraphSnapshot; readonly log: readonly Operation[] }>();
  for (const count of counts) {
    while (store.log.all().length < count) store.applyAll([{ name: "add", args: { title: `Note ${store.log.all().length}` } }], { author: reader });
    at.set(count, { snapshot: store.snapshot(), log: [...store.log.all()] });
  }
  return at;
}

const timed = (run: () => unknown): number => {
  const started = performance.now();
  run();
  return performance.now() - started;
};
const median = (times: readonly number[]): number => [...times].sort((a, b) => a - b)[times.length >> 1]!;

describe("a sighted seat's log grows at the cost of the change", () => {
  const apps = grown([20_000, 100_000]);
  for (const [said, policy] of Object.entries(SIGHTS))
    for (const [count, { snapshot, log }] of apps)
      it(`serves ${said} its grown log at ${count.toLocaleString("en-US")} ops for at most twice the change`, { retry: 2, timeout: 120_000 }, () => {
        const store = new Store<AnySchema>({ schema: schema as unknown as AnySchema, mutations, policy, snapshot, log, validate: false });
        const ids = snapshot.nodes.map((node) => node.id);
        // Served whole once, as a seat is when it first reads.
        logSeenBy(store, reader);
        const change: number[] = [];
        const serve: number[] = [];
        for (let round = 0; round < 41; round++) {
          change.push(timed(() => store.applyAll([{ name: "retitle", args: { id: ids[(round * 7919) % ids.length]!, title: `Again ${round}` } }], { author: reader })));
          serve.push(timed(() => logSeenBy(store, reader)));
        }
        const [changed, served] = [median(change), median(serve)];
        expect(served / changed, `the change ${changed.toFixed(3)} ms, serving the grown log ${served.toFixed(3)} ms`).toBeLessThan(2);
      });
});
