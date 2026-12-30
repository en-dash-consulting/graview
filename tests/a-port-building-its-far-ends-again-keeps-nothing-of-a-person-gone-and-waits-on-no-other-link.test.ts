import { describe, expect, it } from "vitest";
import { type AnySchema, type GraviewApp, type Operation } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { encodeNumber, formatKey, layout, memoryPort, openPortStore, type StoragePort } from "@graview/core/storage";
import { rebuildFarEnds, stepIndexRebuild } from "@graview/core/storage/rebuild";

/*
 * A PORT BUILDING ITS FAR ENDS AGAIN (E from format 4, `FORMAT_PATHS.E[4]`)
 * ends holding what a port built in order holds, for a people kind's
 * record taken out before its far ends were built as well; and a writer
 * whose links reach no people kind's record writes nothing of where the
 * steps stand, so a step it did not see stands.
 */

const NOW = "2026-06-01T12:00:00.000Z";
const options = () => {
  let n = 1e6;
  return { now: () => NOW, sightClock: () => Date.parse(NOW), ids: () => `op${++n}` };
};
const SYSTEM = { kind: "system", id: "host" } as const;
const numbered = (ops: readonly Partial<Operation>[], from = 0): Operation[] =>
  ops.map((op, i) => ({ mutation: null, reads: [], writes: [], at: "2026-06-01T00:00:00.000Z", intent: "x", author: SYSTEM, ...op, id: `x${from + i}`, seq: from + i, batch: `batch:x:${from + i}` }) as Operation);

function app(): GraviewApp<AnySchema> {
  const compiled = compileDocument({
    format: "graview-document",
    formatVersion: 2,
    name: "Rota",
    kinds: {
      person: { fields: { name: { type: "string" } }, edges: { knows: { to: ["person"], cardinality: "many" } }, people: true },
      task: { fields: { name: { type: "string" } }, edges: { for: { to: ["person"], cardinality: "many" }, after: { to: ["task"], cardinality: "many" } } },
    },
    roles: ["staff"],
    policy: { grants: [], sees: [{ roles: ["staff"], kinds: ["person"] }, { roles: ["staff"], kinds: ["task"], via: "for" }] },
  } as never);
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  return compiled.app as GraviewApp<AnySchema>;
}

const FAR = [layout.E.allFar(), layout.E.farCounts(), layout.E.farRelationCounts()];
const far = (port: StoragePort) => FAR.flatMap((range) => [...port.scan({ ...range, limit: Number.MAX_SAFE_INTEGER })].map(([key, value]) => `${Buffer.from(key).toString("hex")}=${Buffer.from(value).toString("hex")}`));
const node = (id: string, kind: string) => ({ primitives: [{ op: "add-node", node: { id, kind, name: id } } as never], writes: [id] });
const link = (kind: string, from: string, to: string) => ({ primitives: [{ op: "add-edge", edge: { kind, from, to } } as never] });
const remove = (id: string, kind: string) => ({ primitives: [{ op: "remove-node", node: { id, kind } } as never], writes: [id] });

describe("a port building its far ends again keeps nothing of a person gone, and waits on no other link", () => {
  it("ends as a port built in order when a person is taken out before its far ends are built again", () => {
    const log = numbered([node("p1", "person"), node("p2", "person"), node("t1", "task"), link("for", "t1", "p1"), link("for", "t1", "p2"), link("knows", "p1", "p2"), remove("p1", "person")]);
    const fresh = memoryPort();
    openPortStore<AnySchema>({ port: fresh, app: app(), ...options() }).commitOps(log);
    const port = memoryPort();
    openPortStore<AnySchema>({ port, app: app(), ...options() }).commitOps(log.slice(0, -1));
    // What a version before far ends were kept for every link wrote: E in format 4, its far ends not there.
    port.batch([...FAR.map((range) => ({ deleteRange: range })), { put: formatKey("E"), value: encodeNumber(4) }]);
    openPortStore<AnySchema>({ port, app: app(), ...options() }).commitOps(log.slice(-1));
    for (let n = 0; !rebuildFarEnds({ port, app: app(), ...options() }, { limit: 1 }).done; n++) if (n > 100) throw new Error("never done");
    expect(port.formats()["E"]).toBe(5);
    expect(far(port)).toEqual(far(fresh));
  });

  it("keeps the last step's format when a writer that read before it commits a link between two tasks after it", () => {
    const port = memoryPort();
    openPortStore<AnySchema>({ port, app: app(), ...options() }).commitOps(numbered([node("p1", "person"), node("t1", "task"), node("t2", "task"), link("for", "t1", "p1")]));
    port.batch([{ put: formatKey("E"), value: encodeNumber(4) }]);
    let stepped = false;
    // The writer reads at the head, every step commits in another process, then the writer's batch, held to the head it read, commits.
    const racing: StoragePort = {
      get: (keys) => port.get(keys),
      scan: (range) => port.scan(range),
      formats: () => port.formats(),
      batch: (writes, held) => {
        if (!stepped) {
          stepped = true;
          while (!stepIndexRebuild(openPortStore<AnySchema>({ port, app: app(), ...options() })).done);
          expect(port.formats()["E"]).toBe(5);
        }
        port.batch(writes, held);
      },
    };
    openPortStore<AnySchema>({ port: racing, app: app(), ...options() }).commitOps(numbered([link("after", "t2", "t1")], 4));
    expect(stepped).toBe(true);
    expect(port.formats()["E"]).toBe(5);
  });
});
