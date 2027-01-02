import { describe, expect, it } from "vitest";
import "../../src/serving.js";
import { z } from "zod";
import "../../src/field-sight.js";
import "../../src/publishing.js";
import { bindSchema, createSchema, defineNode, isWithheld, logSeenBy, OperationLog, PUBLISH, Store, type AnySchema, type Epoch, type LogArchive, type Operation, type Principal, type Publishing } from "../../src/index.js";
import type { HistoryHost } from "../../src/history.js";
import { askArchived, pastAt } from "../../src/past.js";
import { visitorAskerOf } from "../../src/permissions/policy.js";
import { archivedSeenBy, archiveFrom } from "../../src/seat.js";
import { canonical, fold, leaked, MUTATIONS, policyOf, rng, schemaOf, storeAt, unsaidUnseen, world } from "../support/unseen-worlds.js";

/**
 * THE ARCHIVE IS SERVED AS THE SEAT MAY SEE IT (FR-198).
 *
 * A host answering `HistoryHost.archived(from, to)` for a seat had to judge
 * the slice over a store rebuilt from the whole history — a compacted
 * store's own seat view does not know a record made and removed behind its
 * horizon, and would serve its id — and had no way to hand the seat an
 * epoch judged for it, so every seat in an app with sights folded the past
 * from seq 0. `archivedSeenBy(store, archive, seat, { from, to })` answers
 * with the ops and the epochs both judged for the seat: the property, for
 * any graph, history, compaction, sights and seat, is that no string that
 * is an unseen record's id is anywhere in the answer, the ops are the ones
 * the seat of the never-compacted store is served, and each epoch is the
 * graph those ops fold to at its seq — so playback from it draws only what
 * the seat may see.
 */
const WORLDS = 1000;
const CHUNK = 8;

/** The store as a host holds it after compacting at each of `at`, reopened from its checkpoint and tail, and what the compactions archived, together. */
function compacted(w: ReturnType<typeof world>, at: readonly number[]): { opened: Store<AnySchema>; archive: LogArchive } {
  const s = storeAt(w, w.ops.length);
  const archives: LogArchive[] = [];
  for (const seq of at) {
    const checkpoint = s.checkpoint({ seq });
    if (checkpoint) archives.push(s.compact(checkpoint));
  }
  const opened = new Store<AnySchema>({ schema: schemaOf(w), mutations: MUTATIONS as never, policy: policyOf(w), log: s.log.all(), epochs: s.log.epochs() });
  return { opened, archive: { ops: archives.flatMap((one) => one.ops), epochs: archives.flatMap((one) => one.epochs) } };
}

describe("an archive is served as the seat may see it", () => {
  it(`names no unseen id in the ops or the epochs of any range, serves the ops the whole store serves, and each epoch is what they fold to — ${WORLDS.toLocaleString("en")} random compacted worlds`, () => {
    let behind = 0;
    let epochs = 0;
    let withheld = 0;
    for (let seed = 1; seed <= WORLDS; seed++) {
      const w = world(seed, { required: seed % 2 === 0 });
      const schema = schemaOf(w);
      const r = rng(seed * 104_729);
      const n = w.ops.length;
      const last = Math.max(2, Math.floor(n * (0.5 + r() * 0.45)));
      const { opened, archive } = compacted(w, [Math.floor(last / 2), last]);
      const horizon = opened.log.horizon;
      expect(horizon, `seed ${seed}`).toBeGreaterThan(0);
      // The whole store, never compacted: what the seat is served of it is the judgment to meet.
      const served = logSeenBy(storeAt(w, n), w.viewer);
      const unseen = unsaidUnseen(w);
      // The generator reached what a compacted store cannot judge alone: an unseen record made and removed behind the horizon, named in the archive.
      const removedBehind = new Set(archive.ops.flatMap((op) => op.primitives.flatMap((p) => (p.op === "remove-node" ? [p.node.id] : []))));
      if (unseen.some((id) => removedBehind.has(id) && leaked(archive, [id]))) behind++;

      for (let from = 0; from < horizon; from += CHUNK) {
        const to = Math.min(from + CHUNK, horizon);
        const answer = archivedSeenBy(opened, archive, w.viewer, { from, to });
        const id = leaked(answer, unseen);
        expect(id, `seed ${seed}, [${from}, ${to}) names unseen ${id}`).toBeUndefined();
        expect(answer.ops.map((op) => op.seq), `seed ${seed}, [${from}, ${to})`).toEqual(Array.from({ length: to - from }, (_, at) => from + at));
        expect(answer.ops, `seed ${seed}, [${from}, ${to})`).toEqual(served.slice(from, to));
        withheld += answer.ops.filter(isWithheld).length;
        for (const epoch of answer.epochs) {
          expect(epoch.seq).toBeGreaterThanOrEqual(from);
          expect(epoch.seq).toBeLessThan(to);
          let folded: ReturnType<typeof fold>;
          try {
            folded = fold(schema, served.slice(0, epoch.seq));
          } catch (error) {
            throw new Error(`seed ${seed}, epoch ${epoch.seq}: ${(error as Error).message}`);
          }
          expect(canonical(epoch.base), `seed ${seed}, epoch ${epoch.seq} is what the seat's ops fold to there`).toBe(canonical(folded));
          // And the ops after it fold onto it, as a client playing back from it does, to the present the seat is served.
          expect(canonical(fold(schema, served.slice(epoch.seq), epoch.base)), `seed ${seed}, from epoch ${epoch.seq}`).toBe(canonical(storeAt(w, n).seenBy(w.viewer).snapshot()));
          // Who made what, only for the records the epoch serves, when anything is kept from the seat.
          const shown = new Set(epoch.base.nodes.map((node) => node.id));
          if (w.sights) for (const made of Object.keys(epoch.creators ?? {})) expect(shown.has(made), `seed ${seed}: epoch ${epoch.seq} names the maker of ${made}`).toBe(true);
          epochs++;
        }
      }
      // A range past the archive is the store's own ops, judged the same way; a full range is a log a client takes.
      const all = archivedSeenBy(opened, archive, w.viewer, { from: 0, to: opened.log.length });
      expect(all.ops).toEqual(served);
      expect(() => OperationLog.from(all.ops)).not.toThrow();
    }
    expect(behind).toBeGreaterThan(WORLDS / 10);
    expect(epochs).toBeGreaterThan(WORLDS / 2);
    expect(withheld).toBeGreaterThan(1000);
  }, 300_000);

  /*
   * EVERY SIGHT, NOT ONLY A KIND: a relation's sight (`via`) shows a giver
   * the match they give and not one they do not, a field's sight (`hide`)
   * keeps a phone number off every card, and a card naming a match made and
   * removed behind the horizon is served without the name. The store is
   * opened from its checkpoint and tail, as a host holds it.
   */
  it("judges a via sight, a hidden field and a record made and removed behind the horizon, in the ops and the epochs", () => {
    const person = defineNode("person", { fields: z.object({ name: z.string() }) });
    const match = defineNode("match", { fields: z.object({ title: z.string() }), edges: { givenBy: { to: ["person"], cardinality: "many" } } });
    const card = defineNode("card", { fields: z.object({ title: z.string(), phone: z.string().optional(), ref: z.string().optional() }) });
    const schema = createSchema([person, match, card]) as unknown as AnySchema;
    const policy = {
      grants: [],
      sees: [
        { roles: ["giver"], kinds: ["person", "card"], hide: ["phone"] },
        { roles: ["giver"], kinds: ["match"], via: "givenBy" },
      ],
    };
    const ann: Principal = { kind: "human", id: "person:ann", roles: ["giver"] };
    const host: Principal = { kind: "human", id: "u1" };
    const store = new Store<AnySchema>({ schema, policy });
    const steps = [
      [{ op: "add-node", node: { id: "person:ann", kind: "person", name: "Ann" } }, { op: "add-node", node: { id: "person:bob", kind: "person", name: "Bob" } }],
      [
        { op: "add-node", node: { id: "match:mine", kind: "match", title: "Ann gives" } },
        { op: "add-edge", edge: { kind: "givenBy", from: "match:mine", to: "person:ann" } },
        { op: "add-node", node: { id: "match:bobs-secret", kind: "match", title: "Bob gives" } },
        { op: "add-edge", edge: { kind: "givenBy", from: "match:bobs-secret", to: "person:bob" } },
      ],
      [{ op: "add-node", node: { id: "card:c1", kind: "card", title: "C", phone: "555-0100-SECRET", ref: "match:bobs-secret" } }],
      [{ op: "patch-node", id: "card:c1", before: { title: "C" }, after: { title: "Card" } }],
      [{ op: "remove-edge", edge: { kind: "givenBy", from: "match:bobs-secret", to: "person:bob" } }, { op: "remove-node", node: { id: "match:bobs-secret", kind: "match", title: "Bob gives" } }],
      [{ op: "patch-node", id: "card:c1", before: { phone: "555-0100-SECRET" }, after: { phone: "555-0199-SECRET" } }],
      [{ op: "add-node", node: { id: "card:c2", kind: "card", title: "D" } }],
    ] as const;
    for (const primitives of steps) store.applyPrimitives(primitives as never, { author: host });
    const archives = [store.compact(store.checkpoint({ seq: 3 })!), store.compact(store.checkpoint({ seq: 6 })!)];
    const archive = { ops: archives.flatMap((one) => one.ops), epochs: archives.flatMap((one) => one.epochs) };
    const opened = new Store<AnySchema>({ schema, policy, log: store.log.all(), epochs: store.log.epochs() });

    const answer = archivedSeenBy(opened, archive, ann, { from: 0, to: 6 });
    const text = JSON.stringify(answer);
    for (const kept of ["match:bobs-secret", "Bob gives", "555-0100-SECRET", "555-0199-SECRET"]) expect(text).not.toContain(kept);
    expect(answer.ops.map((op) => op.seq)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(answer.epochs.map((epoch) => epoch.seq)).toEqual([3]);
    const [epoch] = answer.epochs;
    expect(new Set(epoch!.base.nodes)).toEqual(
      new Set([
        { id: "person:ann", kind: "person", name: "Ann" },
        { id: "person:bob", kind: "person", name: "Bob" },
        { id: "match:mine", kind: "match", title: "Ann gives" },
        { id: "card:c1", kind: "card", title: "C" },
      ]),
    );
    expect(epoch!.base.edges).toEqual([{ kind: "givenBy", from: "match:mine", to: "person:ann" }]);
    // The epoch is what the seat's ops fold to there, and the rest fold on from it.
    expect(canonical(fold(schema, answer.ops.slice(0, 3)))).toBe(canonical(epoch!.base));
    expect(canonical(fold(schema, answer.ops.slice(3), epoch!.base))).toBe(canonical(fold(schema, answer.ops)));
  });

  it("refuses an archive with a gap behind the horizon, rather than judge what the gap held by nothing", () => {
    const w = world(7);
    const { opened, archive } = compacted(w, [Math.floor(w.ops.length / 2)]);
    const gapped = { ops: archive.ops.filter((op) => op.seq !== 1), epochs: archive.epochs };
    expect(() => archivedSeenBy(opened, gapped, w.viewer, { from: 0, to: 4 })).toThrow(/missing the change at seq 1/);
    expect(() => archivedSeenBy(opened, archive, w.viewer, { from: 4, to: 2 })).toThrow(RangeError);
  });

  /*
   * PLAYBACK OVER IT. A seat that may not see one kind scrubs a compacted
   * app to seq 1: the host answers `archived` with `archivedSeenBy`, the
   * page holds only what the seat is served, and the moment is folded from
   * the seed's epoch the archive handed — drawing the seat's records as
   * they stood, and nothing it may not see anywhere it was handed.
   */
  it("lets a seat with a hidden kind scrub a compacted app to seq 1 from the epochs it is served", async () => {
    const pub = defineNode("pub", { fields: z.object({ title: z.string(), ref: z.string().optional() }) });
    const secret = defineNode("secret", { fields: z.object({ title: z.string() }) });
    const schema = createSchema([pub, secret]) as unknown as AnySchema;
    const policy = { grants: [{ roles: "*" as const, mutations: "*" as const }], sees: [{ roles: ["viewer"], kinds: ["pub"] }] };
    const viewer: Principal = { kind: "human", id: "u2", roles: ["viewer"] };
    const author: Principal = { kind: "human", id: "u1" };
    const seed = {
      nodes: [
        { id: "pub:p0", kind: "pub", title: "Seeded", ref: "secret:s0" },
        { id: "secret:s0", kind: "secret", title: "Seeded secret" },
      ],
      edges: [],
    };
    const store = new Store<AnySchema>({ schema, policy, snapshot: seed as never });
    store.applyPrimitives([{ op: "add-node", node: { id: "secret:s1", kind: "secret", title: "Hidden" } }, { op: "add-node", node: { id: "pub:p1", kind: "pub", title: "One", ref: "secret:s1" } }], { author });
    store.applyPrimitives([{ op: "patch-node", id: "pub:p1", before: { title: "One" }, after: { title: "One, renamed" } }], { author });
    store.applyPrimitives([{ op: "remove-node", node: { id: "secret:s1", kind: "secret", title: "Hidden" } }, { op: "remove-node", node: { id: "secret:s0", kind: "secret", title: "Seeded secret" } }], { author });
    store.applyPrimitives([{ op: "patch-node", id: "pub:p1", before: { ref: "secret:s1" }, after: { ref: "pub:p0" } }], { author });
    store.applyPrimitives([{ op: "add-node", node: { id: "pub:p2", kind: "pub", title: "Two" } }], { author });
    const archive = store.compact(store.checkpoint({ seq: 4 })!);
    expect(archive.epochs.map((epoch) => epoch.seq)).toEqual([0]);
    const opened = new Store<AnySchema>({ schema, policy, log: store.log.all(), epochs: store.log.epochs() });

    // What the host hands the seat's page: the archive judged for it, a range at a time.
    const handed: unknown[] = [];
    const asked: [number, number][] = [];
    const hostOf: HistoryHost = {
      archived: async (from, to) => {
        asked.push([from, to]);
        const answer = archivedSeenBy(opened, archive, viewer, { from, to });
        handed.push(answer);
        return answer;
      },
    };
    // The seat's page holds only what it is served: its view's graph and tail, from the checkpoint it is served.
    const view = opened.seenBy(viewer);
    const page = new Store<AnySchema>({ schema, log: view.log.all() as Operation[], epochs: view.log.epochs() as Epoch[], snapshot: view.snapshot() });
    for (let turn = 0; turn < 10; turn++) {
      const answer = askArchived(page, 1, hostOf);
      if (!answer) break;
      if (!("waiting" in answer)) throw new Error("refused" in answer ? answer.refused : "before what the archive keeps");
      await answer.waiting;
    }
    const past = pastAt(page, 1, hostOf);
    // Folded from the seed's epoch, served to the seat without the hidden record or the field that named it.
    expect(past.past).toMatchObject({ seq: 1, foldedFrom: 0, folded: 1 });
    expect(new Set(past.graph.snapshot().nodes)).toEqual(
      new Set([
        { id: "pub:p0", kind: "pub", title: "Seeded" },
        { id: "pub:p1", kind: "pub", title: "One" },
      ]),
    );
    expect(asked).toEqual([[0, 4]]);
    const text = JSON.stringify({ handed, past: past.graph.snapshot(), log: past.log.all() });
    for (const kept of ["secret:s0", "secret:s1", "Hidden", "Seeded secret"]) expect(text).not.toContain(kept);
    // Every moment behind the horizon is drawn as the seat's served log folds to it. (From the horizon on, the page draws from the checkpoint its live view serves.)
    const served = logSeenBy(new Store<AnySchema>({ schema, policy, log: [...archive.ops, ...store.log.all()], epochs: [{ seq: 0, base: seed as never }], snapshot: store.graph.snapshot() }), viewer);
    for (let seq = 0; seq < 4; seq++) {
      expect(askArchived(page, seq, hostOf)).toBeUndefined();
      expect(canonical(pastAt(page, seq, hostOf).graph.snapshot()), `seq ${seq}`).toBe(canonical(fold(schema, served.slice(0, seq), (handed[0] as { epochs: Epoch[] }).epochs[0]!.base)));
    }
  });

  /*
   * AN APP THAT PUBLISHES. A reader of it is served the app as it stood at
   * the last publish, so its archive is too: no change after the last
   * publish, none at all before the first, and a collaborator served every
   * one — over random compacted worlds whose history holds a publish
   * somewhere, or none.
   */
  it(`serves a reader of an app that publishes only what the last publish reaches, and a collaborator all of it — ${(WORLDS / 4).toLocaleString("en")} random compacted worlds`, () => {
    const publishing: Publishing = { mode: "on-publish", working: ["r1"] };
    let readers = 0;
    let unpublished = 0;
    let never = 0;
    for (let seed = 1; seed <= WORLDS / 4; seed++) {
      const w0 = world(seed, { required: seed % 2 === 0 });
      const schema = schemaOf(w0);
      const r = rng(seed * 7_727);
      // A publish somewhere in its history, through itself — or, one world in five, none at all.
      const at = seed % 5 === 0 ? undefined : Math.floor(r() * (w0.ops.length + 1));
      const ops: Operation[] = [];
      for (const op of w0.ops) {
        if (op.seq === at) ops.push(publishAt(ops.length));
        ops.push({ ...op, seq: ops.length });
      }
      if (at === w0.ops.length) ops.push(publishAt(ops.length));
      const w = { ...w0, ops };
      const n = ops.length;
      // The world's ops carry no inverses, so the past is folded from an epoch at the start rather than rewound from the head.
      const make = (log: readonly Operation[], publishes = true) =>
        new Store<AnySchema>({ schema, mutations: MUTATIONS as never, policy: policyOf(w), ...(publishes ? { publishing } : {}), log: [...log], epochs: [{ seq: 0, base: { nodes: [], edges: [] } }] });
      const s = make(ops);
      const last = Math.max(2, Math.floor(n * (0.5 + r() * 0.45)));
      const archives: LogArchive[] = [];
      for (const seq of [Math.floor(last / 2), last]) {
        const checkpoint = s.checkpoint({ seq });
        if (checkpoint) archives.push(s.compact(checkpoint));
      }
      const archive = { ops: archives.flatMap((one) => one.ops), epochs: archives.flatMap((one) => one.epochs) };
      const opened = new Store<AnySchema>({ schema, mutations: MUTATIONS as never, policy: policyOf(w), publishing, log: s.log.all(), epochs: s.log.epochs() });
      const published = at === undefined ? undefined : at + 1;
      const reader = !w.viewer.roles.includes("r1");
      // What the seat is served: a reader, the ops up to the last publish; a collaborator, every op.
      const served = logSeenBy(make(reader ? ops.slice(0, published ?? 0) : ops, false), w.viewer);
      const answer = archivedSeenBy(opened, archive, w.viewer, { from: 0, to: n });
      expect(answer.ops, `seed ${seed}`).toEqual(served);
      expect(leaked(answer, unsaidUnseen(w)), `seed ${seed}`).toBeUndefined();
      for (const epoch of answer.epochs) {
        expect(canonical(epoch.base), `seed ${seed}, epoch ${epoch.seq}`).toBe(canonical(fold(schema, served.slice(0, epoch.seq))));
        if (reader) expect(epoch.seq, `seed ${seed}: an epoch past the last publish`).toBeLessThanOrEqual(published ?? 0);
      }
      if (!reader) continue;
      readers++;
      // Nothing made or written after the last publish is named anywhere in what a reader is served.
      const text = JSON.stringify(answer);
      for (const op of ops.slice(published ?? 0)) {
        for (const p of op.primitives) {
          if (p.op === "add-node") unpublished++;
          if (p.op === "add-node") expect(text, `seed ${seed}: ${p.node.id} was made after the last publish`).not.toContain(`"${p.node.id}"`);
          if (p.op === "patch-node" && typeof p.after["title"] === "string") expect(text, `seed ${seed}`).not.toContain(`"${p.after["title"]}"`);
        }
      }
      if (published === undefined) {
        never++;
        expect(answer.ops, `seed ${seed}: an app that never published`).toEqual([]);
      }
    }
    expect(readers).toBeGreaterThan(WORLDS / 20);
    expect(unpublished).toBeGreaterThan(WORLDS / 4);
    expect(never).toBeGreaterThan(5);
  }, 300_000);

  describe("of an app that publishes", () => {
    const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" });
    const notes = createSchema([note]);
    const { defineMutation } = bindSchema(notes);
    const add = defineMutation("add-note", {
      title: "Add a note",
      creates: ["note"],
      input: z.object({ label: z.string() }),
      apply(ctx, args) {
        ctx.addNode({ id: `note:${args.label.toLowerCase()}`, kind: "note", label: args.label } as never);
      },
    });
    const publishing: Publishing = { mode: "on-publish", working: ["editor"] };
    const notesPolicy = { grants: [{ roles: ["editor"], mutations: "*" as const }], sees: [{ roles: "*" as const, kinds: ["note"] }] };
    const editor: Principal = { kind: "human", id: "pat", roles: ["editor"] };
    const reader: Principal = { kind: "human", id: "rae", roles: ["reader"] };
    const write = (store: Store<typeof notes>, ...labels: string[]) => {
      for (const label of labels) store.apply({ name: "add-note", args: { label } }, { author: editor });
    };
    /** A store compacted at each of `at` and reopened, and what the compactions archived together. */
    const kept = (store: Store<typeof notes>, at: readonly number[]) => {
      const archives = at.map((seq) => store.compact(store.checkpoint({ seq })!));
      const opened = new Store({ schema: notes, mutations: [add], policy: notesPolicy, publishing, log: store.log.all(), epochs: store.log.epochs() }) as unknown as Store<AnySchema>;
      return { opened, archive: { ops: archives.flatMap((one) => one.ops), epochs: archives.flatMap((one) => one.epochs) } };
    };
    const fresh = () => new Store({ schema: notes, mutations: [add], policy: notesPolicy, publishing });

    it("serves a reader no change made after the last publish, and an editor every one", () => {
      const store = fresh();
      write(store, "One", "Two");
      store.apply({ name: PUBLISH, args: {} }, { author: editor });
      write(store, "Draft", "Second draft", "Third draft");
      const { opened, archive } = kept(store, [3, 5]);
      const read = archivedSeenBy(opened, archive, reader, { from: 0, to: 5 });
      expect(read.ops.map((op) => op.seq)).toEqual([0, 1, 2]);
      expect(JSON.stringify(read)).not.toMatch(/draft/i);
      expect(read.epochs.every((epoch) => epoch.seq <= 3)).toBe(true);
      const edited = archivedSeenBy(opened, archive, editor, { from: 0, to: 5 });
      expect(edited.ops.map((op) => op.seq)).toEqual([0, 1, 2, 3, 4]);
      expect(edited.epochs.map((epoch) => epoch.seq)).toEqual([3]);
      expect(JSON.stringify(edited)).toContain("Second draft");
    });

    it("serves a reader what a publish taken back to an earlier change reaches", () => {
      const store = fresh();
      write(store, "One", "Two", "Three");
      store.apply({ name: PUBLISH, args: {} }, { author: editor });
      store.apply({ name: PUBLISH, args: { through: 2 } }, { author: editor });
      write(store, "Draft");
      const { opened, archive } = kept(store, [5]);
      const read = archivedSeenBy(opened, archive, reader, { from: 0, to: 5 });
      expect(read.ops.map((op) => op.seq)).toEqual([0, 1]);
      expect(JSON.stringify(read)).not.toMatch(/Three|Draft/);
      expect(read.epochs.every((epoch) => epoch.seq <= 2)).toBe(true);
    });

    it("serves a reader of an app that never published none of its changes", () => {
      const store = fresh();
      write(store, "Draft", "Second draft", "Third draft", "Fourth draft");
      // Never compacted: until a first publish readers are served the start, which a checkpoint does not pass.
      const { opened, archive } = kept(store, []);
      const read = archivedSeenBy(opened, archive, reader, { from: 0, to: 4 });
      expect(read.ops).toEqual([]);
      expect(read.epochs.every((epoch) => epoch.base.nodes.length === 0)).toBe(true);
      expect(JSON.stringify(read)).not.toMatch(/draft/i);
      expect(archivedSeenBy(opened, archive, editor, { from: 0, to: 4 }).ops).toHaveLength(4);
    });

    it("serves a reader no epoch past the last publish behind where an archive begins", () => {
      const store = fresh();
      write(store, "One");
      store.apply({ name: PUBLISH, args: {} }, { author: editor });
      write(store, "Draft", "Second draft", "Third draft", "Fourth draft");
      const { opened, archive } = kept(store, [2, 4, 6]);
      // The plan's window begins at seq 5: behind it only the epochs the compactions kept.
      const window = archiveFrom(opened, archive, 5);
      const behind = archive.epochs.filter((epoch) => epoch.seq < 5);
      expect(behind.map((epoch) => epoch.seq)).toEqual([2, 4]);
      const read = archivedSeenBy(opened, { ops: window.ops, epochs: [...behind, ...window.epochs] }, reader, { from: 0, to: 5 });
      expect(read.ops).toEqual([]);
      expect(read.epochs.map((epoch) => epoch.seq)).toEqual([2]);
      expect(JSON.stringify(read)).not.toMatch(/draft/i);
      const edited = archivedSeenBy(opened, { ops: window.ops, epochs: [...behind, ...window.epochs] }, editor, { from: 0, to: 5 });
      expect(edited.epochs.map((epoch) => epoch.seq)).toEqual([2, 4]);
      expect(JSON.stringify(edited)).toContain("Second draft");
    });
  });

  /*
   * EACH SIGNED-OUT VISITOR IS THEIR OWN. A host serves every signed-out
   * visitor as one seat and names the visitor behind it (`visitorKey`): an
   * archived change served to one visitor names no other visitor, and the
   * same visitor and the host are told whose it was.
   */
  it("serves one signed-out visitor an archived change that names no other visitor", () => {
    const rsvp = defineNode("rsvp", { fields: z.object({ label: z.string() }), plural: "RSVPs" });
    const rsvps = createSchema([rsvp]);
    const { defineMutation } = bindSchema(rsvps);
    const reply = defineMutation("reply", {
      title: "RSVP",
      creates: ["rsvp"],
      input: z.object({ id: z.string(), label: z.string() }),
      apply(ctx, args) {
        ctx.addNode({ id: args.id, kind: "rsvp", label: args.label } as never);
      },
    });
    const policy = { grants: [{ roles: "*" as const, visitors: true, mutations: ["reply"] }], sees: [{ roles: "*" as const, kinds: ["rsvp"] }] };
    const seat: Principal = { kind: "human", id: "anonymous", roles: [], shared: true, seesPast: true };
    const ann: Principal = { ...seat, visitorKey: "key-of-ann-7f3a" };
    const ben: Principal = { ...seat, visitorKey: "key-of-ben-91c2" };
    const store = new Store<AnySchema>({ schema: rsvps as unknown as AnySchema, mutations: [reply] as never, policy, votes: { advisory: "visitors" } });
    store.apply({ name: "reply", args: { id: "rsvp:a", label: "Ann comes" } }, { author: ann });
    store.apply({ name: "reply", args: { id: "rsvp:b", label: "Ben comes" } }, { author: ben });
    store.apply({ name: "reply", args: { id: "rsvp:a2", label: "Ann brings one" } }, { author: ann });
    store.apply({ name: "reply", args: { id: "rsvp:c", label: "Cat comes" } }, { author: { kind: "human", id: "cat" } });
    // And an advisory vote Ann cast, kept under her key.
    store.log.append({ id: "vote:ann", seq: 4, batch: "batch:vote", author: ann, intent: "Vote for a suggestion", mutation: { name: "vote-suggestion", args: { suggestion: "op:none", vote: "for" } }, primitives: [], reads: [], writes: [], at: "2026-12-22T12:00:00.000Z", vote: { suggestion: "op:none", vote: "for", advisory: true, voter: "key-of-ann-7f3a" } } as Operation);
    // And a change an agent made for Ann.
    store.log.append({ id: "agent:ann", seq: 5, batch: "batch:agent", author: { kind: "agent", id: "helper", onBehalfOf: ann }, intent: "Tidy", mutation: { name: "tidy", args: {} }, primitives: [], reads: [], writes: [], at: "2026-12-22T12:00:00.000Z" } as Operation);
    store.apply({ name: "reply", args: { id: "rsvp:d", label: "Dee comes" } }, { author: { kind: "human", id: "dee" } });
    expect(JSON.stringify(store.log.all())).toContain("key-of-ann-7f3a");
    const archive = store.compact(store.checkpoint({ seq: 6 })!);
    const opened = new Store<AnySchema>({ schema: rsvps as unknown as AnySchema, mutations: [reply] as never, policy, log: store.log.all(), epochs: store.log.epochs() });
    const names = (who: Principal) => [who.visitorKey!, visitorAskerOf(who)!];

    const toBen = archivedSeenBy(opened, archive, ben, { from: 0, to: 6 });
    expect(toBen.ops.map((op) => op.seq)).toEqual([0, 1, 2, 3, 4, 5]);
    // The agent Ann's change was made by is somebody to Ben, acting for nobody he is told of.
    expect(toBen.ops[5]!.author).toMatchObject({ kind: "agent", id: expect.stringMatching(/^someone~/) });
    expect(toBen.ops[5]!.author.onBehalfOf).toBeUndefined();
    // The vote is still one voter's, under a name that is not hers.
    expect(toBen.ops[4]!.vote).toMatchObject({ advisory: true, vote: "for", voter: expect.any(String) });
    for (const name of names(ann)) expect(JSON.stringify(toBen)).not.toContain(name);
    // Ben is told his own; Ann is told hers and not Ben's.
    expect(toBen.ops[1]!.author).toMatchObject({ visitorKey: "key-of-ben-91c2" });
    const toAnn = archivedSeenBy(opened, archive, ann, { from: 0, to: 6 });
    for (const name of names(ben)) expect(JSON.stringify(toAnn)).not.toContain(name);
    expect(toAnn.ops[0]!.author).toMatchObject({ visitorKey: "key-of-ann-7f3a" });
    expect(toAnn.ops[4]!.vote?.voter).toBe("key-of-ann-7f3a");
    expect(toAnn.ops[5]!.author.onBehalfOf).toMatchObject({ visitorKey: "key-of-ann-7f3a" });
    // A seat that names no visitor, and a member, are told neither.
    for (const other of [seat, { kind: "human", id: "cat" } as Principal]) {
      const text = JSON.stringify(archivedSeenBy(opened, archive, other, { from: 0, to: 6 }));
      for (const name of [...names(ann), ...names(ben)]) expect(text).not.toContain(name);
    }
    // The host's own seat is told whose each was.
    expect(JSON.stringify(archivedSeenBy(opened, archive, { kind: "system", id: "host" }, { from: 0, to: 6 }))).toContain("key-of-ann-7f3a");
  });
});

/** A publish through itself, as the store writes one. */
function publishAt(seq: number): Operation {
  return { id: `publish${seq}`, seq, batch: `batch:publish${seq}`, author: { kind: "human", id: "u1", roles: ["r1"] } as never, intent: "Publish", mutation: { name: "publish", args: {} }, primitives: [], inverse: [], reads: [], writes: [], at: "2026-10-02T00:00:00.000Z", publishedThrough: seq + 1 } as Operation;
}
