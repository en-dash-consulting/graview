import { Graph, logSeenBy, redact, seatLens, seenBy, Store, type AnySchema, type GraphSnapshot, type Operation } from "@graview/core";
import { liveProtocol, type LivePeer, type LiveServerMessage } from "@graview/ship";
import { describe, expect, it } from "vitest";
import { seesEveryRecord } from "../../../core/src/seen.js";
import { foldHeld, HELD_KINDS, HELD_SCHEMA, heldHere, heldPolicy, heldWorld, type HeldState, type HeldWorld } from "../../../core/tests/support/worlds/held-in.js";
import { createToolRuntime } from "../../src/index.js";

/**
 * A SEAT SEES A WORLD HELD IN MEMBERSHIPS ALIKE ON EVERY SURFACE (Graview
 * HQ feature:f-sights-say-a-control-plane). A thousand seeded worlds whose
 * sights read a role the seat holds in a record — the record itself, or
 * the one its relation names — from membership records other people make,
 * change, repoint, set aside and remove. After every op, each surface a
 * seat reads by is held to an oracle written from the sentences a sight
 * says (`heldHere`):
 *
 *   - the seat's graph (`seenBy`) and its counts, and `store.sees` for
 *     every record;
 *   - whether the seat sees every record of a kind (`seesEveryRecord`),
 *     which may never say so of a kind it does not;
 *   - the served log, kept from op to op, as one served fresh;
 *   - what a page open on the live wire holds, with no reload;
 *   - and the agent's `get_node` and `search_graph`, at the end.
 *
 * The seat is a person, an account bound to a person's record, or an agent
 * acting for one. A failing world is named by its seed and comes back the
 * same.
 */
const WORLDS = 1000;

/** A page on a socket: the welcome's state and every op after it folded on. */
async function pageOn(store: Store<AnySchema>, viewer: HeldWorld["viewer"]) {
  const live = liveProtocol({ store });
  let held: GraphSnapshot = { nodes: [], edges: [] };
  const folded = (from: GraphSnapshot, ops: readonly Operation[]) => {
    const graph = Graph.from(HELD_SCHEMA, from as never);
    for (const op of ops) graph.applyPrimitives(op.primitives);
    return graph.snapshot();
  };
  const peer: LivePeer = {
    ...live.open(viewer, "web"),
    send: (text) => {
      const message = JSON.parse(text) as LiveServerMessage;
      if (message.t === "welcome") {
        const state = (message as { state?: { snapshot: GraphSnapshot } }).state;
        if (state) held = state.snapshot;
        held = folded(held, (message as unknown as { ops?: Operation[] }).ops ?? []);
      } else if (message.t === "ops") held = folded(held, message.ops as Operation[]);
    },
  };
  await live.receive(peer, JSON.stringify({ t: "hello" }));
  store.subscribe((_diff, ops) => live.publish(ops, [peer]));
  return () => held.nodes.map((node) => node.id).sort();
}

const settled = async () => {
  for (let i = 0; i < 4; i++) await Promise.resolve();
};

async function walk(w: HeldWorld): Promise<string | undefined> {
  const store = new Store<AnySchema>({ schema: HELD_SCHEMA, policy: heldPolicy(w) });
  const page = await pageOn(store, w.viewer);
  const state: HeldState & Parameters<typeof foldHeld>[0] = { records: new Map(), edges: [], creatorOf: new Map() };
  const everyId = new Set<string>();
  for (const [index, op] of w.ops.entries()) {
    const at = `seed ${w.seed}, op ${index}`;
    foldHeld(state, op);
    for (const primitive of op.primitives) if (primitive.op === "add-node") everyId.add(primitive.node.id);
    store.receive([op]);
    const seen = heldHere(w, state);
    const want = [...state.records.keys()].filter(seen).sort();

    const graph = seenBy(store, w.viewer).graph;
    const ids = graph.allNodes({ archived: "all" }).map((node) => node.id).sort();
    if (JSON.stringify(ids) !== JSON.stringify(want)) return `${at}: the seat's graph holds ${JSON.stringify(ids)}, the oracle ${JSON.stringify(want)}`;
    for (const kind of HELD_KINDS) {
      const counted = graph.allNodes().filter((node) => node.kind === kind).length;
      if (graph.count(kind) !== counted) return `${at}: the seat's graph counts ${graph.count(kind)} ${kind}, and holds ${counted}`;
    }
    for (const id of everyId) if (store.sees(w.viewer, id) !== (state.records.has(id) && seen(id))) return `${at}: store.sees says ${!seen(id)} of ${id}`;
    const whole = seesEveryRecord(store as never, w.viewer);
    for (const kind of HELD_KINDS) if (whole(kind) && [...state.records.values()].some((record) => record.kind === kind && !seen(record.id))) return `${at}: the seat is said to see every ${kind}, and does not`;
    const kept = logSeenBy(store, w.viewer);
    const fresh = redact(store.log.all(), seatLens(store, w.viewer));
    if (JSON.stringify(kept) !== JSON.stringify(fresh)) return `${at}: the served log kept differs from one served fresh`;

    await settled();
    const held = page();
    if (JSON.stringify(held) !== JSON.stringify(want)) return `${at}: the open page holds ${JSON.stringify(held)}, the oracle ${JSON.stringify(want)}`;
  }
  const seen = heldHere(w, state);
  const runtime = createToolRuntime(store, { author: w.viewer });
  for (const id of everyId) {
    const answer = await runtime.call("get_node", { id });
    const answered = answer.ok && (answer.data as { node?: { id?: string } } | undefined)?.node?.id === id;
    if (answered !== (state.records.has(id) && seen(id))) return `seed ${w.seed}: get_node ${answered ? "answers" : "refuses"} ${id}`;
  }
  // Every record is titled "T<n>": a search for each title finds the record only where the seat sees it.
  for (const record of state.records.values()) {
    const found = await runtime.call("search_graph", { query: String(record["title"]) });
    if (found.ok && !seen(record.id) && JSON.stringify(found.data).includes(`"${record.id}"`)) return `seed ${w.seed}: search_graph names ${record.id}`;
  }
  return undefined;
}

describe("a seat sees a world held in memberships alike on every surface", () => {
  it(`in ${WORLDS} worlds, after every op`, async () => {
    const wrong: string[] = [];
    for (let seed = 1; seed <= WORLDS && wrong.length < 5; seed++) {
      const said = await walk(heldWorld(seed));
      if (said) wrong.push(said);
    }
    expect(wrong).toEqual([]);
  }, 600_000);
});
