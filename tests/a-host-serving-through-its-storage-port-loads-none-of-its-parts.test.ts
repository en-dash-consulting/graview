import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { compileDocument } from "@graview/core/check";
import { encodeKey, encodeNumber, formatKey, keptHead, openPortStore, sqlitePort, type StoragePort } from "@graview/core/storage";
import { fillFromCheckpoint } from "@graview/core/storage/fill";
import { applyPortMigration, beginPortMigration, portMigrationOf, stepPortMigration } from "@graview/core/storage/migrate";
import type { GraviewDocument } from "@graview/core/document";
import type { Principal } from "@graview/core";
// @ts-expect-error — a plain .mjs module, without types.
import { budgetFailures, BUDGETS, measureBudgets, STORAGE_PARTS } from "../scripts/lib/bundle-budget.mjs";
// @ts-expect-error — a plain .mjs module, without types.
import { graviewSources } from "../scripts/lib/graview-sources.mjs";
// @ts-expect-error — a plain .mjs module, without types.
import { largeAppDocument, largeAppKept, largeAppOps, largeAppSeats } from "../scripts/lib/large-app.mjs";

/**
 * A HOST SERVING THROUGH ITS STORAGE PORT LOADS NONE OF ITS PARTS (Graview HQ
 * feature:f-port-store-smaller-for-hosts). `@graview/core/storage` opens an
 * app through its port and pages, counts and acts on it; the windows and the
 * live protocol's server end, finds and history, offers and previews,
 * suggestions answered, a fill from a checkpoint, a trim, a migration and the
 * rebuilds are each an entry of their own (`STORAGE_PARTS`), so a Worker that
 * imports the store alone parses none of them on a cold start.
 *
 * It is held twice. The budget ("a host serving through its storage port")
 * bundles the entry as a bundler would and fails if any part is in it. And a
 * host that is the entry alone, bundled and run in a process of its own,
 * serves a port as the whole framework serves it, and refuses with the words
 * the whole framework uses what it no longer carries the means to serve: a
 * port a change to the app is under way on, a port half filled from a
 * checkpoint, and a port an earlier or a later version wrote.
 */
const repo = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SERVING = "a host serving through its storage port";
const document = largeAppDocument() as GraviewDocument;
const compiled = compileDocument(document);
if (!compiled.ok) throw new Error("The large app does not compile.");
const app = compiled.app;
const seats = largeAppSeats() as Record<string, Principal>;
const ADMIN = seats["admin"]!;
const STAFF = seats["staffA"]!;
const NOW = "2026-12-30T12:00:00.000Z";
/** Where a port keeps the shape of the declaration it was written under (`SHAPE_KEY`, kept.ts). */
const SHAPE_KEY = encodeKey(["meta", "shape"]);

/* The host: `@graview/core/storage` and the app it serves, nothing else of the port. Each ask is said as its answer or the error it threw. */
const HOST = `
import { DatabaseSync } from "node:sqlite";
import { openPortStore, sqlitePort } from "@graview/core/storage";
import { compileDocument } from "@graview/core/check";
const [file, documentJson, seatsJson, now] = process.argv.slice(2);
const app = compileDocument(JSON.parse(documentJson)).app;
const seats = JSON.parse(seatsJson);
const said = {};
const ask = (name, run) => {
  try {
    said[name] = { ok: run() };
  } catch (error) {
    said[name] = { error: error.constructor.name, message: error.message };
  }
};
const database = new DatabaseSync(file);
let store;
let made;
let n = 0;
ask("open", () => (store = openPortStore({ port: sqlitePort({ database }), app, now: () => now, ids: () => "op-host-" + ++n })).head);
if (store) {
  ask("page", () => store.listPage(seats.staffA, { kind: "task", limit: 7 }).items.map((node) => node.id));
  ask("count", () => store.countSeen(seats.staffA, "task"));
  ask("act", () => {
    const result = store.applyAll([{ name: "add-task", args: { title: "Made by the serving part" } }], { author: seats.admin });
    if (!result.ok) throw result.error;
    made = result.ops[0].batch;
    return result.seq;
  });
  ask("undo", () => {
    const result = store.undo(made ?? "none", { author: seats.admin });
    if (!result.ok) throw result.error;
    return result.seq;
  });
}
database.close();
process.stdout.write(JSON.stringify(said));
`;

type Said = Record<string, { ok?: unknown; error?: string; message?: string }>;

let dir: string;
let host: string;
let hostModules: string[];

beforeAll(async () => {
  dir = mkdtempSync(join(tmpdir(), "graview-serving-part-"));
  const esbuild = createRequire(join(repo, "package.json"))("esbuild");
  const result = await esbuild.build({
    stdin: { contents: HOST, resolveDir: repo, loader: "js" },
    bundle: true,
    format: "esm",
    platform: "node",
    outfile: join(dir, "host.mjs"),
    plugins: [graviewSources(repo)],
    metafile: true,
    logLevel: "silent",
  });
  host = join(dir, "host.mjs");
  hostModules = Object.entries(result.metafile.outputs[Object.keys(result.metafile.outputs)[0]!]!.inputs as Record<string, { bytesInOutput: number }>)
    .filter(([, input]) => input.bytesInOutput > 0)
    .flatMap(([path]) => (/packages\/(.+)$/.exec(path)?.[1] ?? []) as string[]);
}, 120_000);
afterAll(() => rmSync(dir, { recursive: true, force: true }));

/** A port in a file of its own, its records written through the whole framework, and what `prepare` does to it after. */
function aPort(name: string, prepare: (port: StoragePort) => void = () => {}, seeded = true): string {
  const file = join(dir, `${name}.sqlite`);
  const database = new DatabaseSync(file);
  const port = sqlitePort({ database });
  if (seeded) {
    const store = openPortStore({ port, app, now: () => NOW });
    store.commitOps([...largeAppOps({ records: 300 })]);
  }
  prepare(port);
  database.close();
  return file;
}

function served(file: string): Said {
  return JSON.parse(execFileSync(process.execPath, ["--no-warnings", host, file, JSON.stringify(document), JSON.stringify(seats), NOW], { encoding: "utf8" })) as Said;
}

describe("a host serving through its storage port", () => {
  it("keeps to its budget and carries none of the port's parts", async () => {
    const budget = (BUDGETS as { name: string }[]).filter((one) => one.name === SERVING);
    expect(budget).toHaveLength(1);
    const [measured] = (await measureBudgets(repo, budget)) as { carries: string[]; minified: number }[];
    // Each part named is a module of the sources, so the claim can fail.
    for (const part of STORAGE_PARTS as string[]) expect(existsSync(join(repo, "packages", part)), `packages/${part}`).toBe(true);
    expect(measured!.carries).toEqual([]);
    // Over its bytes is a warning on a build's pull request and a failure on the batch; carrying a part fails everywhere.
    expect(budgetFailures(measured)).toEqual([]);
  }, 120_000);

  it("is a host of the entry alone: what it runs carries the store and none of the parts", () => {
    expect(hostModules).toContain("core/src/storage/port-store.ts");
    expect(hostModules.filter((module) => (STORAGE_PARTS as string[]).includes(module))).toEqual([]);
  }, 120_000);

  it("opens, pages, counts, acts and undoes as the whole framework does", () => {
    const file = aPort("served");
    // The whole framework's answers, on a copy of the same port.
    const whole = aPort("whole");
    const database = new DatabaseSync(whole);
    let n = 0;
    const store = openPortStore({ port: sqlitePort({ database }), app, now: () => NOW, ids: () => `op-host-${++n}` });
    const head = store.head;
    const page = store.listPage(STAFF, { kind: "task", limit: 7 }).items.map((node) => node.id);
    const count = store.countSeen(STAFF, "task");
    const acted = store.applyAll([{ name: "add-task", args: { title: "Made by the serving part" } }], { author: ADMIN });
    const undone = acted.ok ? store.undo(acted.ops[0]!.batch, { author: ADMIN }) : acted;
    database.close();
    expect(acted.ok).toBe(true);
    const said = served(file);
    expect(said["open"]).toEqual({ ok: head });
    expect(said["page"]).toEqual({ ok: page });
    expect(said["count"]).toEqual({ ok: JSON.parse(JSON.stringify(count)) });
    expect(said["act"]).toEqual({ ok: acted.ok && acted.seq });
    expect(undone.ok).toBe(true);
    expect(said["undo"]).toEqual({ ok: undone.ok && undone.seq });
  }, 120_000);

  it("refuses to read or change a port while a change to the app applies on it", () => {
    const after = structuredClone(document) as unknown as { kinds: Record<string, { fields: Record<string, unknown> }> };
    after.kinds["task"]!.fields["priority"] = { type: "number" };
    const afterApp = compileDocument(after as unknown as GraviewDocument);
    if (!afterApp.ok) throw new Error("The large app with a priority does not compile.");
    // Planned to its end and acknowledged: from here to the flip, the change applies, and the port reads and writes nothing else.
    const file = aPort("migrating", (port) => {
      beginPortMigration(port, { version: 2, before: document, after: after as unknown as GraviewDocument, author: "person:ann", now: () => Date.parse(NOW) });
      for (let n = 0; portMigrationOf(port)!.phase !== "planned"; n++) {
        if (n > 10_000) throw new Error("The change never finished planning.");
        stepPortMigration(port, { now: () => Date.parse(NOW) });
      }
      applyPortMigration(port, { head: keptHead(port), beforeApp: app, afterApp: afterApp.app, now: () => Date.parse(NOW) });
      // Acknowledged, it is planned again with writes held, then applies.
      for (let n = 0; portMigrationOf(port)!.phase !== "applying"; n++) {
        if (n > 10_000) throw new Error(`The change never began to apply: ${portMigrationOf(port)!.phase}.`);
        stepPortMigration(port, { afterApp: afterApp.app, limit: 1, now: () => Date.parse(NOW) });
      }
    });
    const said = served(file);
    // Every read and the act: refused as not ready, never served from a port half changed.
    for (const name of ["page", "count", "act", "undo"]) expect(said[name]?.error, `${name}: ${JSON.stringify(said[name])}`).toBe("PortNotReady");
  }, 120_000);

  it("refuses to serve a port half filled from a checkpoint, and says how it is finished", () => {
    const { checkpoint } = largeAppKept({ records: 300 }) as { checkpoint: never };
    const file = aPort(
      "filling",
      (port) => {
        const filled = fillFromCheckpoint(openPortStore({ port, app, now: () => NOW }), { checkpoint, incomplete: true, step: 5, steps: 1 });
        expect(filled.done).toBe(false);
      },
      false,
    );
    const said = served(file);
    // Opened or not, nothing is served from it: every ask is refused, with the way to finish the fill.
    for (const name of ["page", "count", "act", "undo"]) expect(said["open"]?.message ?? said[name]?.message, name).toContain("being filled from a checkpoint (`fillFromCheckpoint`)");
  }, 120_000);

  it("refuses to open a port an earlier version wrote without its declaration, or a later version wrote in a format it does not read", () => {
    const earlier = served(aPort("earlier", (port) => port.batch([{ delete: SHAPE_KEY }])));
    expect(earlier["open"]?.message).toBe("This port was written by an earlier version of Graview, which kept no record of its declaration. Build the port again from the app's log.");
    const later = served(aPort("later", (port) => port.batch([{ put: formatKey("records"), value: encodeNumber(2) }])));
    expect(later["open"]?.message).toBe("This port keeps records in format 2, which this version of Graview does not read (it reads 1).");
  }, 120_000);
});

