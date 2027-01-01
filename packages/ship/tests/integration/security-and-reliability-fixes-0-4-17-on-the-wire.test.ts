import { bindSchema, createSchema, defineApp, defineNode, Store, type AnySchema, type Operation, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { exportBundle } from "../../src/index.js";
import { wireOf } from "../../src/live/wire.js";

/*
 * Security and reliability fixes.
 */
const meeting = defineNode("meeting", { fields: z.object({ name: z.string(), where: z.string().optional() }) });
const schema = createSchema([meeting]);
const { defineMutation } = bindSchema(schema);
const add = defineMutation("add-meeting", {
  title: "Add a meeting",
  creates: ["meeting"],
  input: z.object({ name: z.string(), where: z.string() }),
  apply(ctx, args) {
    ctx.addNode({ id: "meeting:one", kind: "meeting", name: args.name, where: args.where });
  },
});
const app = defineApp({ name: "meetings", schema, mutations: [add], version: 1 });

const owner: Principal = { kind: "human", id: "nick", roles: ["owner"] };
const member: Principal = { kind: "human", id: "mia", roles: ["member"] };
const visitor: Principal = { kind: "human", id: "m_link", linkVisitor: true, roles: ["guest"] };
const SECRET = ["Dentist", "Clinic"];
const carries = (value: unknown) => SECRET.filter((word) => JSON.stringify(value).includes(word));

function cleared() {
  const store = new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, snapshot: { nodes: [], edges: [] } });
  store.apply({ name: "add-meeting", args: { name: "Dentist", where: "Clinic" } }, { author: owner });
  const node = store.graph.getNode("meeting:one") as unknown as Record<string, unknown>;
  store.applyPrimitives([{ op: "patch-node", id: "meeting:one", before: { name: node["name"], where: node["where"] }, after: { name: "Busy", where: "\u0000graview:unset" } }] as never, { author: { kind: "system", id: "google-calendar" } } as never);
  // As a connection's pass says it: the record, and what of it is kept as Busy.
  const log = store.log.all().map((op, at, all) => (at === all.length - 1 ? { ...op, keptBusy: { id: "meeting:one", fields: ["name", "where"] } } : op));
  return new Store<AnySchema>({ schema: app.schema, mutations: app.mutations as never, log });
}

describe("security and reliability fixes", () => {
  it("serves the wire's changes and an export as the record reads now, to every seat but the owner", () => {
    const store = cleared();
    expect(store.log.all().at(-1)!.keptBusy).toBeDefined();
    const wire = wireOf(store);
    for (const seat of [member, visitor]) {
      expect(carries(wire.since(seat, -1))).toEqual([]);
      expect(carries(wire.seenLog(seat))).toEqual([]);
      expect(carries(exportBundle(app as never, wire.seenFor(seat) as never, { log: wire.seenLog(seat) as Operation[] }))).toEqual([]);
    }
    // Nor the session that made a change it is served withheld.
    const batches = store.log.all().map((op) => op.batch);
    for (const seat of [member, visitor]) for (const op of [...wire.since(seat, -1), ...wire.seenLog(seat)]) if (op.withheld) expect(batches).not.toContain(op.batch);
    expect(carries(wire.since(owner, -1)).length).toBeGreaterThan(0);
    expect(carries(exportBundle(app as never, wire.seenFor(owner) as never, { log: wire.seenLog(owner) as Operation[] })).length).toBeGreaterThan(0);
  });
});
