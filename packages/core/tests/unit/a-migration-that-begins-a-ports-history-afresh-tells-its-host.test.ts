import { afterEach, describe, expect, it, vi } from "vitest";
import type { GraviewDocument } from "../../src/document/schema.js";
import type { HistoryReset } from "../../src/storage/history-kept.js";
import { encodeKey, encodeNumber } from "../../src/storage/key.js";
import { memoryPort } from "../../src/storage/memory.js";
import { applyPortMigration, beginPortMigration, lastPortMigration, portMigrationOf, stepPortMigration, undoPortMigration, type PortMigrationHooks } from "../../src/storage/migration.js";
import { keptHead, type StoragePort } from "../../src/storage/port.js";
import { layout } from "../../src/storage/layouts.js";
import type { MigrationWorld } from "../support/migration-worlds.js";
import { ACKNOWLEDGED, compiled, keptGraph, seeded } from "../support/port-migrations.js";

/*
 * A MIGRATION THAT BEGINS A PORT'S HISTORY AFRESH TELLS ITS HOST, as a change
 * through the port does (`PortStoreOptions.onHistoryReset`). A migration's
 * steps write their ops without a port store; where the first of them finds
 * the moments the port keeps not whole at the head (a head a build that keeps
 * none wrote, as a rollback across a declaration change leaves it), the
 * moments begin again from it, which is said to the host once
 * (`PortMigrationHooks.onHistoryReset`), or warned where it gave nothing. A
 * callback that throws stops no step, and a migration over a whole history
 * says nothing. Taken back as a job, the same.
 */

const before = { format: "graview-document", formatVersion: 2, name: "Notes", kinds: { note: { fields: { title: { type: "string" } } } } } as unknown as GraviewDocument;
const after = { format: "graview-document", formatVersion: 2, name: "Notes", kinds: { note: { fields: { title: { type: "string" }, color: { type: "string" } } } } } as unknown as GraviewDocument;
const world: MigrationWorld = {
  before,
  after,
  graph: { nodes: Array.from({ length: 12 }, (_, n) => ({ id: `note:${n}`, kind: "note", title: `Note ${n}` })), edges: [] },
  options: { fills: [{ kind: "note", field: "color", value: "red" }] } as never,
};
const apps = { before: compiled(before)!, after: compiled(after)! };

/** The world kept in a port under the declaration before; left, where asked, as a build that keeps no moments leaves it. */
function kept(leftBehind: boolean): StoragePort {
  const port = memoryPort();
  seeded(world, port, apps.before);
  // The head moved on, the moments not with it.
  if (leftBehind) port.batch([{ put: encodeKey(["meta", "history-at"]), value: encodeNumber(keptHead(port) - 1) }, { delete: layout.H.trail(keptHead(port) - 1) }]);
  return port;
}

/** The change planned, applied a few entries a step to its flip, its rows swept. */
function migrated(port: StoragePort, hooks: Partial<PortMigrationHooks> = {}): void {
  beginPortMigration(port, { version: 2, before, after, ...(world.options.fills ? { fills: world.options.fills } : {}), author: "person:ann", now: () => ACKNOWLEDGED });
  while (portMigrationOf(port)!.phase !== "planned") stepPortMigration(port, { now: () => ACKNOWLEDGED });
  applyPortMigration(port, { head: keptHead(port), beforeApp: apps.before, afterApp: apps.after, now: () => ACKNOWLEDGED });
  for (let n = 0; portMigrationOf(port) && n < 10_000; n++) stepPortMigration(port, { limit: 3, afterApp: apps.after, now: () => ACKNOWLEDGED, ...hooks });
  expect(portMigrationOf(port)).toBeUndefined();
}

afterEach(() => vi.restoreAllMocks());

describe("a migration that begins a port's history afresh tells its host", () => {
  it("says once where history began and where it begins now, when its first op finds the head written by a build that keeps no moments", () => {
    const said: HistoryReset[] = [];
    const port = kept(true);
    const restart = keptHead(port);
    migrated(port, { onHistoryReset: (one) => said.push(one) });
    const finished = lastPortMigration(port)!;
    // The change wrote several ops, over several steps: said once, at the first.
    expect(finished.to - finished.from).toBeGreaterThan(1);
    expect(finished.from).toBe(restart);
    expect(said).toEqual([{ fromSeq: 0, toSeq: restart, reason: "not-whole-at-head" }]);
    // Only where history stands and why: nothing of a record.
    expect(Object.keys(said[0]!).sort()).toEqual(["fromSeq", "reason", "toSeq"]);
  });

  it("says nothing of a migration over a whole history", () => {
    const told = vi.fn();
    const warned = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    migrated(kept(false), { onHistoryReset: told });
    expect(told).not.toHaveBeenCalled();
    expect(warned).not.toHaveBeenCalled();
  });

  it("warns where the host gave no callback", () => {
    const warned = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const port = kept(true);
    const restart = keptHead(port);
    migrated(port);
    expect(warned).toHaveBeenCalledTimes(1);
    expect(warned).toHaveBeenCalledWith("history depth reset by an older Graview", { fromSeq: 0, toSeq: restart });
  });

  it("applies the whole change whatever the host's callback throws", () => {
    const failed = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const port = kept(true);
    migrated(port, {
      onHistoryReset: () => {
        throw new Error("the host's own fault");
      },
    });
    expect(failed).toHaveBeenCalledTimes(1);
    expect(keptGraph(port).nodes.every((node) => node["color"] === "red")).toBe(true);
  });

  it("says it when the change is taken back as a job over a head written without moments, and not when it is taken back over a whole one", () => {
    for (const leftBehind of [true, false]) {
      const port = kept(false);
      migrated(port);
      if (leftBehind) port.batch([{ put: encodeKey(["meta", "history-at"]), value: encodeNumber(keptHead(port) - 1) }, { delete: layout.H.trail(keptHead(port) - 1) }]);
      const restart = keptHead(port);
      const said: HistoryReset[] = [];
      undoPortMigration(port, { batch: "migration:v2", author: "person:ann", beforeApp: apps.before, afterApp: apps.after, now: () => ACKNOWLEDGED });
      for (let n = 0; portMigrationOf(port) && n < 10_000; n++) stepPortMigration(port, { limit: 3, afterApp: apps.before, onHistoryReset: (one) => said.push(one) });
      expect(portMigrationOf(port)).toBeUndefined();
      expect(keptGraph(port).nodes.some((node) => "color" in node)).toBe(false);
      expect(said).toEqual(leftBehind ? [{ fromSeq: 0, toSeq: restart, reason: "not-whole-at-head" }] : []);
    }
  });
});
