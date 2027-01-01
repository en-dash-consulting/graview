import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { defineMutation, nodeRef, z, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { compareKeys, encodeNumber, formatKey, INDEX_FORMATS, KEPT_INDEXES, memoryPort, openPortStore, PortNotReady, prefixRange, sqlitePort, type KeyRange, type StoragePort } from "@graview/core/storage";
import { uniqueWithin } from "@graview/core/storage/unique-within";
import { FORMAT_PATHS, holdIndexesBuilt, indexesToRebuild, STEP_ROWS, STEP_WALL_MS, stepIndexRebuild } from "@graview/core/storage/rebuild";
import { FORMATS_BEFORE } from "../packages/core/src/storage/format-before.js";

/*
 * EVERY KEPT INDEX FORMAT SAYS HOW THE ONE BEFORE IT IS READ (D10). A port
 * written in the format right before this version's opens, read as it was
 * (`FORMAT_PATHS`); where the new format's part is built from what the port
 * holds, it is built in steps a host takes one at a time, each from a store
 * opened afresh, with acts committed between them, and ends holding exactly
 * what a port written in this version's format all along holds. Bumping an
 * index's format without saying how the one before it is read fails here.
 */

const NOW = "2026-06-01T12:00:00.000Z";
const EVERY_RECORD = prefixRange(["records"]);
const readsEveryRecord = (range: KeyRange): boolean => compareKeys(range.from, EVERY_RECORD.from) === 0 && compareKeys(range.to, EVERY_RECORD.to) === 0;
const ADMIN: Principal = { kind: "human", id: "seat-admin", roles: ["admin"] };
const OWNER: Principal = { kind: "human", id: "seat-owner", roles: ["owner"] };

const tie = defineMutation("tie", {
  title: "Tie a label to a topic by a link of its own",
  input: z.object({ id: nodeRef(["label"]), to: nodeRef(["topic"]), linkId: z.string() }),
  apply(ctx, args) {
    ctx.addEdge({ kind: "tied", from: args.id, to: args.to, id: args.linkId } as never);
  },
});

function app(): GraviewApp<AnySchema> {
  const roles = ["admin", "owner", "watcher"];
  const compiled = compileDocument({
    format: "graview-document",
    formatVersion: 2,
    name: "Labels",
    kinds: {
      topic: { noun: "topic", plural: "topics", fields: { name: { type: "string", required: true, unique: true }, watched: { type: "boolean", default: false } } },
      label: {
        noun: "label",
        plural: "labels",
        label: "{note}",
        fields: { note: { type: "string", required: true }, name: { type: "string", required: true, unique: { within: "sight" } } },
        edges: { about: { to: ["topic"], cardinality: "one", inverse: "labels" }, tied: { to: ["topic"], cardinality: "many" } },
      },
    },
    acts: {
      "add-topic": { title: "Add a topic", creates: "topic" },
      "add-label": { title: "Add a label", creates: "label" },
      "set-about": { title: "Say what it is about", on: "label", connects: "about" },
    },
    roles,
    policy: {
      grants: [{ roles, mutations: "*" }],
      sees: [
        { roles: ["admin"], kinds: ["topic", "label"] },
        { roles: ["owner"], kinds: ["topic"], own: true },
        { roles: ["watcher"], kinds: ["topic"], where: { field: "watched", is: [true] } },
        { roles: ["owner", "watcher"], kinds: ["label"], follows: "about" },
      ],
    },
  } as never);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  const declared = compiled.app as GraviewApp<AnySchema>;
  return { ...declared, mutations: [...(declared.mutations ?? []), tie as never] };
}

const everything = (port: StoragePort) => [...port.scan({ from: new Uint8Array([0]), to: new Uint8Array([255, 255, 255, 255]), limit: Number.MAX_SAFE_INTEGER })].map(([key, value]) => [[...key].join(","), [...value].join(",")] as const);

const PORTS: Readonly<Record<string, () => StoragePort>> = {
  "the memory port": () => memoryPort(),
  "the SQLite port": () => sqlitePort({ database: new DatabaseSync(":memory:") }),
};

/** A port opened under the app, its ids from its own count, so two ports given the same acts write the same keys. */
function opener(port: StoragePort) {
  const count = { n: 0, batches: 0 };
  return () => openPortStore<AnySchema>({ parts: [uniqueWithin], port, app: app(), now: () => NOW, ids: () => `x${++count.n}`, batchIds: (kind) => `${kind}:${++count.batches}`, seatMarks: (me) => `m${me.length}` });
}

function run(open: () => ReturnType<ReturnType<typeof opener>>, name: string, args: Record<string, unknown>, author: Principal = ADMIN): string {
  const done = open().apply({ name, args }, { author });
  if (!done.ok) throw done.error;
  return (done.ops[0]!.primitives[0] as { node?: { id: string } }).node?.id as string;
}

/** Topics made by two seats, some watched, two set aside; labels about them, and ties that carry their own ids. */
function seed(open: () => ReturnType<ReturnType<typeof opener>>) {
  const topics = ["Alpha", "Beta", "Gamma", "Delta", "Epsilon"].map((name, at) => run(open, "add-topic", { name, watched: at % 2 === 0 }, at % 2 === 0 ? OWNER : ADMIN));
  const labels = topics.map((topic, at) => {
    const label = run(open, "add-label", { note: `note ${at}`, name: `label ${at}` });
    run(open, "set-about", { id: label, to: topic });
    run(open, "tie", { id: label, to: topics[(at + 1) % topics.length], linkId: `tie-${at}` });
    return label;
  });
  run(open, "archive-topic", { id: topics[1] });
  run(open, "archive-topic", { id: topics[2] });
  run(open, "archive-label", { id: labels[3] });
  return { topics, labels };
}

describe("every kept index format says how the one before it is read", () => {
  it("each kept index past its first format has a path from the format right before it, and none from any other", () => {
    for (const index of KEPT_INDEXES) {
      const current = INDEX_FORMATS[index];
      const paths = FORMAT_PATHS[index];
      expect(paths, `FORMAT_PATHS has no entry for ${index}`).toBeDefined();
      const from = Object.keys(paths!).map(Number);
      expect(from, `${index} is in format ${current}: FORMAT_PATHS.${index} says how format ${current - 1} is read, and nothing else`).toEqual(current > 1 ? [current - 1] : []);
      for (const path of Object.values(paths!)) expect(path.meanwhile.length).toBeGreaterThan(0);
    }
  });

  it("the store a host serves through opens the formats the rebuild's paths read, by what their steps read, and carries none of the steps", () => {
    // The serving entry reads `FORMATS_BEFORE` alone (`format-before.ts`); `FORMAT_PATHS` is the rebuild's, and the two say one table.
    for (const index of KEPT_INDEXES) {
      const paths = FORMAT_PATHS[index] ?? {};
      const before = FORMATS_BEFORE[index] ?? {};
      expect(Object.keys(before), index).toEqual(Object.keys(paths));
      for (const [format, path] of Object.entries(paths)) expect(before[Number(format)], `${index} ${format}`).toBe(path.steps ? (readsEveryRecord(path.steps.over) ? "records" : "other") : "log");
    }
  });

  for (const [portName, makePort] of Object.entries(PORTS)) {
    for (const index of KEPT_INDEXES) {
      const current = INDEX_FORMATS[index];
      const path = FORMAT_PATHS[index]?.[current - 1];
      if (!path) continue;

      it(`${portName}: a port that keeps ${index} in format ${current - 1} opens and is served as it was`, () => {
        const port = makePort();
        const open = opener(port);
        seed(open);
        for (const range of path.steps?.added ?? []) port.batch([{ deleteRange: range }]);
        port.batch([{ put: formatKey(index), value: encodeNumber(current - 1) }]);
        expect(() => open()).not.toThrow();
        expect(open().formats()[index]).toBe(current - 1);
        expect(open().listPage(ADMIN, { kind: "topic", limit: 10 }).items.length).toBe(3);
      });

      if (!path.steps) continue;
      const steps = path.steps;

      it(`${portName}: ${index} in format ${current - 1} is built in steps, across stores opened afresh and acts between them, into what a port kept in format ${current} all along holds`, { timeout: 60_000 }, () => {
        const reference = makePort();
        const old = makePort();
        const toReference = opener(reference);
        const toOld = opener(old);
        const seeded = seed(toReference);
        seed(toOld);
        for (const range of steps.added) old.batch([{ deleteRange: range }]);
        old.batch([{ put: formatKey(index), value: encodeNumber(current - 1) }]);
        expect(indexesToRebuild(toOld())).toEqual([index]);
        // One act between each step, on both ports alike.
        const acts: [string, Record<string, unknown>, Principal?][] = [
          ["add-topic", { name: "Zeta" }, OWNER],
          ["unarchive-topic", { id: seeded.topics[1] }],
          ["archive-topic", { id: seeded.topics[4] }],
          ["remove-label", { id: seeded.labels[1] }],
          ["archive-topic", { id: seeded.topics[0] }],
        ];
        let taken = 0;
        for (;;) {
          const step = stepIndexRebuild(toOld(), { limit: 2 });
          taken++;
          expect(step.index).toBe(index);
          const act = acts[taken - 1];
          if (act) for (const to of [toReference, toOld]) run(to, act[0], act[1], act[2]);
          if (step.done) break;
          expect(toOld().formats()[index]).toBe(current - 1);
          expect(taken).toBeLessThan(100);
        }
        expect(taken).toBeGreaterThan(1);
        expect(toOld().formats()[index]).toBe(current);
        expect(indexesToRebuild(toOld())).toEqual([]);
        expect(stepIndexRebuild(toOld())).toEqual({ read: 0, done: true, left: [] });
        expect(everything(old)).toEqual(everything(reference));
      });
    }

    it(`${portName}: a step reads no more rows than its bound, stops at its time, and a host that would rather refuse is told the app is not ready, how far along, and when to ask again`, { timeout: 60_000 }, () => {
      const inner = makePort();
      const rows = { read: 0 };
      // Every row the port hands back, counted.
      const port: StoragePort = {
        get: (keys) => {
          const found = inner.get(keys);
          rows.read += found.filter((one) => one !== undefined).length;
          return found;
        },
        *scan(range) {
          for (const entry of inner.scan(range)) {
            rows.read++;
            yield entry;
          }
        },
        batch: (writes, expect) => inner.batch(writes, expect),
        formats: () => inner.formats(),
      };
      const open = opener(port);
      seed(open);
      for (let at = 0; at < 150; at++) run(open, "add-topic", { name: `More ${at}` });
      port.batch([{ put: formatKey("C"), value: encodeNumber(1) }]);
      expect(STEP_ROWS).toBe(1000);
      expect(STEP_WALL_MS).toBe(1000);
      const store = open();
      expect(() => holdIndexesBuilt(store)).toThrow(PortNotReady);
      const limit = 7;
      rows.read = 0;
      const step = stepIndexRebuild(store, { limit });
      expect(step.read).toBe(limit);
      // The entries it read, one key each that names who made a record set aside, the head, the cursor and what it read so far, and the formats twice.
      expect(rows.read).toBeLessThanOrEqual(limit + limit + 3 + 2 * Object.keys(inner.formats()).length);
      let refused: unknown;
      try {
        holdIndexesBuilt(open(), { retryAfter: 2000 });
      } catch (error) {
        refused = error;
      }
      expect(refused).toBeInstanceOf(PortNotReady);
      expect(refused).toMatchObject({ phase: "index C", done: limit, of: 160, retryAfter: 2000 });
      // A clock past the step's time stops it after its first page, short of its bound.
      let clock = 0;
      const timed = stepIndexRebuild(open(), { limit: 1000, wallMs: 5000, now: () => (clock += 6000) });
      expect(timed.done).toBe(false);
      expect(timed.read).toBe(100);
      expect(stepIndexRebuild(open()).done).toBe(true);
      expect(() => holdIndexesBuilt(open())).not.toThrow();
    });

    it(`${portName}: a step of each index reads its entries and no more than one key each beyond them, and its index is read as built only once it is`, { timeout: 60_000 }, () => {
      for (const index of KEPT_INDEXES) {
        const current = INDEX_FORMATS[index];
        const steps = FORMAT_PATHS[index]?.[current - 1]?.steps;
        if (!steps) continue;
        /** The rows one step of `limit` reads, on a port seeded alike, every record set aside so each entry of the records names its maker. */
        const rowsOf = (limit: number) => {
          const inner = makePort();
          const rows = { read: 0 };
          const port: StoragePort = {
            get: (keys) => {
              const found = inner.get(keys);
              rows.read += found.filter((one) => one !== undefined).length;
              return found;
            },
            *scan(range) {
              for (const entry of inner.scan(range)) {
                rows.read++;
                yield entry;
              }
            },
            batch: (writes, expect) => inner.batch(writes, expect),
            formats: () => inner.formats(),
          };
          const open = opener(port);
          const seeded = seed(open);
          for (const id of [...seeded.topics, ...seeded.labels]) if (!["topic:beta", "topic:gamma", "label:label-3"].some((one) => id.startsWith(one))) run(open, id.startsWith("topic") ? "archive-topic" : "archive-label", { id });
          for (const range of steps.added) port.batch([{ deleteRange: range }]);
          port.batch([{ put: formatKey(index), value: encodeNumber(current - 1) }]);
          expect(open().indexBuilt(index), `${index} read as built before its steps`).toBe(false);
          const store = open();
          rows.read = 0;
          const step = stepIndexRebuild(store, { limit });
          expect(step.read).toBe(limit);
          const read = rows.read;
          while (!stepIndexRebuild(open()).done);
          expect(open().indexBuilt(index)).toBe(true);
          return read;
        };
        // What a step reads besides its entries is the same however many it reads: three more entries are three rows, and at most one key each they name.
        const few = rowsOf(3);
        const more = rowsOf(6);
        expect(more - few, `rows three more entries of ${index} read`).toBeGreaterThanOrEqual(3);
        expect(more - few, `rows three more entries of ${index} read`).toBeLessThanOrEqual(index === "C" ? 6 : 3);
      }
    });

    it(`${portName}: a port that keeps an index two formats before this version's is refused`, () => {
      const port = makePort();
      seed(opener(port));
      port.batch([{ put: formatKey("F"), value: encodeNumber(INDEX_FORMATS.F - 2) }]);
      expect(() => opener(port)()).toThrow(/Build the port again from the app's log/);
    });
  }
});
