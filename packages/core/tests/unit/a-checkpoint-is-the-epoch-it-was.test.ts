import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import "../../src/publishing.js";
import "../../src/tidying.js";
import { FAR_BATCH } from "../../src/linked.js";
import { bindSchema, createSchema, defineNode, PUBLISH, Store, type AnySchema, type Author, type Epoch, type Operation, type Principal, type Publishing } from "../../src/index.js";
import { rng, storeAt, world, type World } from "../support/unseen-worlds.js";

/**
 * A CHECKPOINT IS THE EPOCH IT WAS (Graview HQ feature:f-large-apps-framework).
 * A checkpoint used to verify the store by folding its tail, then fold it
 * again to the checkpoint's seq, and again to each published seq behind
 * it; now one fold stops at each of them and runs on to the head. What it
 * makes must not change: each checkpoint here — over random histories with
 * removals and fields naming records, publishes and a publish undone,
 * declined links, changes from another app, compacted in steps — is
 * compared with the one the build before this change made, kept in
 * `fixtures/checkpoints-as-they-were.json` (written by that build with
 * GRAVIEW_WRITE_CHECKPOINTS=1).
 */
const FIXTURE = new URL("../fixtures/checkpoints-as-they-were.json", import.meta.url);

/** Each checkpoint a store makes compacting at each of `seqs` (one that makes none says so), and the horizon and log it ends with. */
function compactedAt(store: Store<AnySchema>, seqs: readonly number[], options: { format?: number } = {}): unknown {
  const made: (Epoch | null)[] = [];
  for (const seq of seqs) {
    const checkpoint = store.checkpoint({ seq, ...options }) ?? null;
    made.push(checkpoint);
    if (checkpoint) store.compact(checkpoint);
  }
  // Each says it keeps every part it has something to keep of (`whole`), and what it keeps as Busy where it keeps none (`keptBusy: []`), which the build before did not write: the rest is compared as it was.
  for (const checkpoint of made) if (checkpoint) expect(checkpoint.whole).toBe(true);
  for (const checkpoint of made) if (checkpoint) expect(checkpoint.keptBusy).toBeDefined();
  return JSON.parse(JSON.stringify({ made, horizon: store.log.horizon, epochs: store.log.epochs() }, (key, value) => (key === "whole" || (key === "keptBusy" && Array.isArray(value) && value.length === 0) ? undefined : value)));
}

/** Three places to compact a world's history at, in order. */
function compactionsOf(w: World): number[] {
  const r = rng(w.seed * 104_729);
  const last = Math.max(3, Math.floor(w.ops.length * (0.5 + r() * 0.45)));
  return [Math.floor(last / 3), Math.floor((2 * last) / 3), last];
}

// Publishing: notes made and published, a publish undone, compacted past old publishes.
const note = defineNode("note", { fields: z.object({ label: z.string() }), plural: "Notes" });
const notes = createSchema([note]);
const addNote = bindSchema(notes).defineMutation("add-note", {
  title: "Add a note",
  creates: ["note"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "n"), kind: "note", label: args.label } as never);
  },
});
const editor: Principal = { kind: "human", id: "pat", name: "Pat", roles: ["editor"] };
const publishing: Publishing = { mode: "on-publish", working: ["editor"], publishers: ["editor"] };
const policy = { grants: [{ roles: ["editor"], mutations: "*" as const }], sees: [{ roles: "*" as const, kinds: ["note"] }] };

function clock() {
  let tick = 0;
  return { now: () => new Date(Date.UTC(2026, 9, 1) + tick++ * 60_000).toISOString(), ids: () => `id-${tick++}` };
}

function publishingStore(): Store<AnySchema> {
  const store = new Store<AnySchema>({ schema: notes, mutations: [addNote] as never, policy, publishing, snapshot: { nodes: [], edges: [] }, ...clock() });
  const add = (label: string) => store.apply({ name: "add-note", args: { label } }, { author: editor });
  const publish = () => store.apply({ name: PUBLISH, args: {} }, { author: editor });
  add("One");
  publish();
  add("Two");
  add("Three");
  const second = publish();
  add("Four");
  add("Five");
  publish();
  add("Six");
  store.undo(second.batch, { author: editor });
  add("Seven");
  return store;
}

// Links declined, records removed, a field naming a record, and changes from another app.
const vendor = defineNode("vendor", { fields: z.object({ label: z.string() }), edges: { supplies: { to: ["event"] } } });
const event = defineNode("event", { fields: z.object({ label: z.string() }) });
const vendors = createSchema([vendor, event]);
const addVendor = bindSchema(vendors).defineMutation("add-vendor", {
  title: "Add a vendor",
  creates: ["vendor"],
  input: z.object({ label: z.string().min(1) }),
  apply(ctx, args) {
    ctx.addNode({ id: ctx.freshId(args.label, "v"), kind: "vendor", label: args.label } as never);
  },
});
const nick: Author = { kind: "human", id: "nick", name: "Nick" };
const chat: Author = { kind: "agent", id: "claude", name: "Claude" };
const ada: Author = { kind: "human", id: "ada", name: "Ada" };

function vendorStore(): Store<AnySchema> {
  const seed = { nodes: [{ id: "event:gala", kind: "event", label: "Spring gala" }], edges: [] };
  const store = new Store<AnySchema>({ schema: vendors, mutations: [addVendor] as never, snapshot: seed as never, ...clock() });
  const r = rng(11);
  for (let i = 0; i < 12; i++) store.apply({ name: "add-vendor", args: { label: `Vendor ${i}` } }, { author: i % 2 ? nick : ada });
  const ids = () => store.graph.allNodes().filter((one) => one.kind === "vendor").map((one) => one.id);
  for (let step = 0; step < 40; step++) {
    const all = ids();
    const id = all[Math.floor(r() * all.length)]!;
    const roll = r();
    if (roll < 0.25) {
      const made = store.apply({ name: "connect-vendor-supplies", args: { id, to: "event:gala" } }, { author: chat });
      if (r() < 0.6) store.undo(made.batch, { author: nick });
    } else if (roll < 0.35 && all.length > 4) store.apply({ name: "remove-vendor", args: { id } }, { author: ada });
    else if (roll < 0.5) store.apply({ name: "add-vendor", args: { label: `Far ${step}` } }, { author: chat, [FAR_BATCH]: `far:key-${step}` } as never);
    else store.apply({ name: "edit-vendor", args: { id, label: `Renamed ${step}` } }, { author: r() < 0.5 ? nick : ada });
  }
  return store;
}

function cases(): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (let seed = 1; seed <= 40; seed++) {
    const w = world(seed, { required: seed % 2 === 0 });
    out[`world ${seed}`] = compactedAt(storeAt(w, w.ops.length), compactionsOf(w));
  }
  const published = publishingStore();
  const length = published.log.length;
  out["publishes, compacted in steps"] = compactedAt(publishingStore(), [2, 5, 9, length - 1]);
  out["publishes, compacted at once"] = compactedAt(publishingStore(), [length - 1]);
  out["publishes, held to format 1"] = compactedAt(publishingStore(), [length - 1], { format: 1 });
  const vendors = vendorStore();
  const steps = Array.from({ length: 6 }, (_, k) => Math.floor(((k + 1) * (vendors.log.length - 2)) / 6));
  out["declines, removals and far changes, compacted in steps"] = compactedAt(vendorStore(), steps);
  out["declines, removals and far changes, compacted at once"] = compactedAt(vendorStore(), [vendors.log.length - 2]);
  return out;
}

// A write an older declaration accepted, held as written (FR-28): `verify()` does not fold it, so no checkpoint is made over it.
const sized = createSchema([defineNode("item", { fields: z.object({ name: z.string(), size: z.number() }) })]);
const heldWrite = (): Store<AnySchema> => {
  const author: Author = { kind: "human", id: "pat", name: "Pat" };
  const op = (seq: number, primitives: Operation["primitives"]): Operation => ({ id: `op-${seq}`, seq, batch: `b-${seq}`, author, intent: "Change", mutation: null, primitives, reads: [], writes: [], at: `2026-10-0${seq + 1}T09:00:00.000Z` });
  return new Store<AnySchema>({ schema: sized, log: [op(0, [{ op: "add-node", node: { id: "a", kind: "item", name: "A" } as never }]), op(1, [{ op: "add-node", node: { id: "b", kind: "item", name: "B", size: 2 } as never }])] });
};

describe("a checkpoint", () => {
  it("is refused over a write held as written, in verify()'s words, as it was", () => {
    const store = heldWrite();
    expect(store.verify().ok).toBe(false);
    expect(() => store.checkpoint({ seq: 2 })).toThrow(/does not verify/);
  });

  it("is the epoch the build before made, over random histories, publishes, declines, removals and far changes", () => {
    const made = cases();
    if (process.env.GRAVIEW_WRITE_CHECKPOINTS === "1" || !existsSync(FIXTURE)) {
      if (process.env.GRAVIEW_WRITE_CHECKPOINTS !== "1") throw new Error("No checkpoints kept to compare with: write them with GRAVIEW_WRITE_CHECKPOINTS=1 on the build before");
      writeFileSync(FIXTURE, `${JSON.stringify(made, null, 1)}\n`);
    }
    const kept = JSON.parse(readFileSync(FIXTURE, "utf8")) as Record<string, unknown>;
    for (const [name, value] of Object.entries(kept)) expect(made[name], name).toEqual(value);
    expect(Object.keys(made)).toEqual(Object.keys(kept));
  });
});
