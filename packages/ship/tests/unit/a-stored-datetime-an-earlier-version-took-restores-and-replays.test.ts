import { describe, expect, it } from "vitest";
import { createMemoryAdapter, snapshotHash, Store, type AnyGraphNode, type GraphSnapshot } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { assertBundle, exportBundle, openStore, type AppBundle } from "../../src/index.js";

/*
 * A STORED DATETIME THAT AN EARLIER VERSION ACCEPTED STILL LOADS (Graview HQ
 * feature:f-core-datetime-reads-what-it-stored). Up to 0.4.10 a document's
 * `datetime` field took whatever `Date.parse` read, so a backup holds runs
 * whose `through` is "19592" or "20001" — in its snapshot, in its
 * checkpoint's base and in the ops of its log. A bundle written then must
 * restore and replay under this version to the same graph, by hash, and
 * none of those values may be a misfit a host refuses the restore over.
 *
 * The bundle is written with the field as that version took it: the same
 * app, its field read as any words (a `string`), so its ops and snapshot
 * hold the values as they were stored, in this version's bundle format. It is restored into the app as this
 * version compiles it, where the field is a strict `datetime`.
 */

const document = (through: "datetime" | "string") => ({
  format: "graview-document",
  formatVersion: 2,
  name: "Jobs",
  kinds: { "job-run": { label: "{name}", fields: { name: { type: "string", required: true }, through: { type: through }, notes: { type: "string" } } } },
  acts: { "add-run": { creates: "job-run" }, "note-run": { on: "job-run", writes: ["notes"] } },
});

const compiled = (through: "datetime" | "string") => {
  const made = compileDocument(document(through) as never);
  if (!made.ok) throw new Error(JSON.stringify(made.findings.filter((one) => one.severity === "error")));
  return made.app;
};

/** The app as the earlier version took the field, and as this one does. */
const before = compiled("string");
const now = compiled("datetime");

/** What a host refuses a restore over: every finding but the rules' own, a record out of step, and a date and time an earlier version took. */
const misfits = (store: Store<never>) => store.findings().filter((one) => !["rule-error", "rule-budget", "derived-out-of-step", "moment-from-before"].includes(one.code));

const throughOf = (nodes: readonly AnyGraphNode[], name: string) => nodes.find((node) => node["name"] === name)?.["through"];
const addedIn = (bundle: AppBundle, name: string) => bundle.log.flatMap((op) => op.primitives).find((one) => one.op === "add-node" && one.node["name"] === name);

/** A store written by the earlier version: two runs whose `through` is a number of days in words, notes on each, compacted when asked so the first run is behind the checkpoint. */
async function writtenBefore(compact: boolean): Promise<AppBundle> {
  const opened = await openStore({ app: before, adapter: createMemoryAdapter() });
  opened.store.apply({ name: "add-run", args: { name: "Nightly", through: "19592" } });
  const nightly = opened.store.graph.allNodes()[0]!.id;
  for (let n = 1; n <= 6; n++) opened.store.apply({ name: "note-run", args: { id: nightly, notes: `pass ${n}` } });
  opened.store.apply({ name: "add-run", args: { name: "Weekly", through: "20001" } });
  const weekly = opened.store.graph.allNodes().find((node) => node["name"] === "Weekly")!.id;
  opened.store.apply({ name: "note-run", args: { id: weekly, notes: "first" } });
  await opened.flush();
  if (compact) await opened.compact({ keepOps: 2, keepDays: 0 });
  const bundle = exportBundle(before, opened.store);
  opened.close();
  return { ...bundle, app: now.name };
}

/** A bundle restored as a host restores one: its snapshot, its log, from its checkpoint when it begins past seq 0. */
const restored = (bundle: AppBundle) =>
  new Store({ schema: now.schema, mutations: now.mutations, invariants: now.invariants, snapshot: bundle.snapshot as GraphSnapshot as never, log: bundle.log, epochs: bundle.checkpoint ? [bundle.checkpoint] : [] } as never) as Store<never>;

describe("a backup an earlier version wrote, holding a date and time that version took", () => {
  it("restores from its snapshot alone, to the same hash, with nothing a host refuses", async () => {
    const bundle = await writtenBefore(false);
    expect(throughOf(bundle.snapshot.nodes, "Nightly")).toBe("19592");
    const store = new Store({ schema: now.schema, mutations: now.mutations, snapshot: bundle.snapshot as never } as never) as Store<never>;
    expect(snapshotHash(store.snapshot())).toBe(snapshotHash(bundle.snapshot));
    expect(misfits(store)).toEqual([]);
    expect(store.findings().map((one) => [one.code, one.id, one.detail])).toEqual([
      ["moment-from-before", "job-run:nightly", "through"],
      ["moment-from-before", "job-run:weekly", "through"],
    ]);
  });

  it("replays the log that wrote it, from empty, to the same hash", async () => {
    const bundle = await writtenBefore(false);
    expect(bundle.checkpoint).toBeUndefined();
    expect(addedIn(bundle, "Nightly")).toMatchObject({ node: { through: "19592" } });
    assertBundle(now, bundle);
    const store = restored(bundle);
    expect(store.verify()).toMatchObject({ ok: true });
    expect(snapshotHash(store.log.fold(now.schema).snapshot())).toBe(snapshotHash(bundle.snapshot));
    expect(misfits(store)).toEqual([]);
  });

  it("replays from its checkpoint's base, which holds one of them, and the tail's ops, which hold the other", async () => {
    const bundle = await writtenBefore(true);
    expect(bundle.checkpoint).toBeDefined();
    expect(throughOf(bundle.checkpoint!.base.nodes, "Nightly")).toBe("19592");
    expect(addedIn(bundle, "Nightly")).toBeUndefined();
    expect(addedIn(bundle, "Weekly")).toMatchObject({ node: { through: "20001" } });
    expect(throughOf(bundle.snapshot.nodes, "Weekly")).toBe("20001");
    assertBundle(now, bundle);
    const store = restored(bundle);
    expect(store.verify()).toMatchObject({ ok: true });
    expect(snapshotHash(store.snapshot())).toBe(snapshotHash(bundle.snapshot));
    expect(snapshotHash(store.log.fold(now.schema, { from: bundle.checkpoint! }).snapshot())).toBe(snapshotHash(bundle.snapshot));
    expect(misfits(store)).toEqual([]);
  });

  it("exports again as it was restored, and restores from that to the same hash", async () => {
    const bundle = await writtenBefore(true);
    const store = restored(bundle);
    const again = exportBundle(now, store as never);
    expect(snapshotHash(restored(again).snapshot())).toBe(snapshotHash(bundle.snapshot));
    expect(restored(again).verify()).toMatchObject({ ok: true });
  });
});
