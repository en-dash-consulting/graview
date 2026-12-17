import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readCheckout } from "../../src/checkout.js";
import { Store, type AnySchema, type GraviewApp } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { declarationHash, systemDeclaration } from "@graview/core/host";
import { GRAVERSE_DOCUMENT, planBulkEdit, planMerge, planMove } from "../../src/runtime/graverse.js";
import { shapeOf } from "../../src/runtime/shape.js";
import { isRefused, type AppAddress } from "../../src/runtime/types.js";
import { held, host, seatOf, type HeldApp } from "../support/universe.js";

/*
 * THE GRAVERSE'S PLANS LEAVE A KIND THE HOST KEEPS ALONE (Graview HQ
 * feature:f-host-backed-kinds). Its records are read as each seat and
 * changed only by the host's own acts, so a merge, a bulk edit or a move
 * over one is refused in a sentence that says why — before any part is
 * planned — and the app's shape marks the kind as the host's.
 */

const GRAVERSE: AppAddress = "@me/graverse";
const YOURS: AppAddress = "@me/yours";
const NOTES: AppAddress = "@home/notes";

const yours = {
  format: "graview-document",
  formatVersion: 2,
  name: "Yours",
  kinds: {
    app: { host: "apps", label: "{name}", fields: { name: { type: "string", required: true } } },
    pin: { fields: { order: { type: "number" } }, edges: { app: { to: ["app"], cardinality: "one" } } },
  },
  acts: { "add-pin": { creates: "pin" }, "leave-app": { on: "app", host: "app.leave" } },
};

function heldMarked(address: AppAddress, document: Record<string, unknown>, extra: Partial<HeldApp>): HeldApp {
  const system = systemDeclaration({ manifest: { collections: { apps: { fields: { name: "string" }, acts: ["app.leave"] } } }, hashes: [declarationHash(document)], app: "app_yours" });
  const compiled = compileDocument(document, { system, app: "app_yours" });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.findings));
  const app = compiled.app as GraviewApp;
  const store = new Store<AnySchema>({ schema: app.schema, mutations: (app.mutations ?? []) as never, ...(app.policy ? { policy: app.policy } : {}), snapshot: { nodes: [], edges: [] } as never });
  return { address, app, store, ...extra };
}

function universe() {
  const apply = { mayChange: () => "apply" as const };
  const graverse = held(GRAVERSE, GRAVERSE_DOCUMENT as Record<string, unknown>, { nodes: [], edges: [] }, apply);
  const mine = heldMarked(YOURS, yours, apply);
  const notes = held(NOTES, { format: "graview-document", formatVersion: 2, name: "Notes", kinds: { app: { label: "{name}", fields: { name: { type: "string", required: true } } } }, acts: { "add-app": { creates: "app" } } }, { nodes: [], edges: [] }, apply);
  return { hub: host([graverse, mine, notes], { lookup: true, graverse: GRAVERSE }), mine };
}

describe("a Graverse plan over a kind the host keeps", () => {
  it("is refused for a merge, a bulk edit and a move, saying the host keeps them", async () => {
    const { hub } = universe();
    const merged = await planMerge(hub, seatOf(), { app: YOURS, kind: "app", keep: "app:a", drop: ["app:b"] });
    const edited = await planBulkEdit(hub, seatOf(), { app: YOURS, kind: "app", records: ["app:a"], set: { name: "A" } });
    const movedOut = await planMove(hub, seatOf(), { from: YOURS, to: NOTES, kind: "app", records: ["app:a"] });
    const movedIn = await planMove(hub, seatOf(), { from: NOTES, to: YOURS, kind: "app" });
    for (const [answer, done] of [[merged, "merged"], [edited, "edited"], [movedOut, "moved"], [movedIn, "moved"]] as const) {
      expect(isRefused(answer) && answer.refused).toBe(`app records in Yours are kept by its host, so they can't be ${done} here.`);
    }
  });

  it("marks the kind as the host's in the app's shape", () => {
    const { mine } = universe();
    const shape = shapeOf(mine.app);
    expect(shape.kinds.find((kind) => kind.kind === "app")?.host).toBe(true);
    expect(shape.kinds.find((kind) => kind.kind === "pin")?.host).toBeUndefined();
  });
});

describe("a checkout whose declaration keeps a kind in the host", () => {
  it("is registered with the problem said, and no app: the hub is handed no mark", async () => {
    const folder = mkdtempSync(join(tmpdir(), "graview-hub-host-"));
    try {
      writeFileSync(join(folder, "app.json"), JSON.stringify(yours));
      const checkout = await readCheckout(folder);
      expect(checkout.app).toBeUndefined();
      expect(checkout.problem).toMatch(/does not compile: .*marked as its own/);
    } finally {
      rmSync(folder, { recursive: true, force: true });
    }
  });
});
