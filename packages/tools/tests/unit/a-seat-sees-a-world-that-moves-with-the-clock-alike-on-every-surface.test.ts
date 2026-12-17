import { Graph, logSeenBy, redact, seatLens, seenBy, Store, type AnySchema, type GraphSnapshot, type Operation } from "@graview/core";
import { liveProtocol, type LivePeer, type LiveServerMessage } from "@graview/ship";
import { describe, expect, it } from "vitest";
import { seesEveryRecord } from "../../../core/src/seen.js";
import { seenHere, T0, TIMED_KINDS, TIMED_SCHEMA, timedPolicy, timedWorld, type TimedWorld } from "../../../core/tests/support/worlds/timed.js";
import { createToolRuntime } from "../../src/index.js";

/**
 * A SEAT SEES A WORLD THAT MOVES WITH THE CLOCK ALIKE ON EVERY SURFACE
 * (Graview HQ feature:f-sights-say-a-control-plane). A thousand seeded
 * worlds whose sights read the clock, a record's fields, and what a record
 * follows two hops away; their histories write, point, remove, tick the
 * sight clock and let the wall clock run on with no tick. After every
 * step, each surface a seat reads by is held to an oracle written from
 * the sentences a sight says (`seenHere`):
 *
 *   - the seat's graph (`seenBy`), and `store.sees` for every record;
 *   - whether the seat sees every record of a kind (`seesEveryRecord`),
 *     which may never say so of a kind it does not;
 *   - the served log, kept from step to step, as one served fresh;
 *   - what a page open on the live wire holds, with no reload;
 *   - and the agent's `get_node`, at the end.
 *
 * A failing world is named by its seed and comes back the same.
 */
const WORLDS = 1000;

type Held = Record<string, unknown> & { id: string; kind: string };

/** A page on a socket, as `an-open-page-loses-a-record…` keeps one: the welcome's state and every op after it folded on. */
async function pageOn(store: Store<AnySchema>, viewer: TimedWorld["viewer"]) {
  const live = liveProtocol({ store });
  let held: GraphSnapshot = { nodes: [], edges: [] };
  const folded = (from: GraphSnapshot, ops: readonly Operation[]) => {
    const graph = Graph.from(TIMED_SCHEMA, from as never);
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
  // As a served handler does: every commit and every move of the sight clock published to the open sockets.
  store.subscribe((_diff, ops) => live.publish(ops, [peer]));
  return () => held.nodes.map((node) => node.id).sort();
}

/** Every microtask that is due run: what a store's move found on a read tells its subscribers in. */
const settled = async () => {
  for (let i = 0; i < 4; i++) await Promise.resolve();
};

async function walk(w: TimedWorld): Promise<string | undefined> {
  const clock = { wall: T0 };
  const store = new Store<AnySchema>({ schema: TIMED_SCHEMA, policy: timedPolicy(w), sightClock: () => clock.wall });
  const page = await pageOn(store, w.viewer);
  const records = new Map<string, Held>();
  const creatorOf = new Map<string, string>();
  const everyId = new Set<string>();
  let judgedAt = T0;
  for (const [index, step] of w.steps.entries()) {
    const at = `seed ${w.seed}, step ${index} (${step.t})`;
    if (step.t === "op") {
      const { op } = step;
      for (const primitive of op.primitives) {
        if (primitive.op === "add-node") {
          records.set(primitive.node.id, { ...(primitive.node as Held) });
          creatorOf.set(primitive.node.id, op.author.id!);
          everyId.add(primitive.node.id);
        } else if (primitive.op === "patch-node") records.set(primitive.id, { ...records.get(primitive.id)!, ...(primitive.after as Record<string, unknown>) });
        else if (primitive.op === "remove-node") records.delete(primitive.node.id);
      }
      store.receive([op]);
    } else if (step.t === "tick") {
      clock.wall = step.at;
      store.tickSight(step.at);
      judgedAt = step.at;
    } else {
      clock.wall = step.at;
      judgedAt = step.at;
    }
    const seen = seenHere(w, records, creatorOf, judgedAt);
    const want = [...records.keys()].filter(seen).sort();

    const graph = seenBy(store, w.viewer).graph.allNodes().map((node) => node.id).sort();
    if (JSON.stringify(graph) !== JSON.stringify(want)) return `${at}: the seat's graph holds ${JSON.stringify(graph)}, the oracle ${JSON.stringify(want)}`;
    for (const id of everyId) if (store.sees(w.viewer, id) !== (records.has(id) && seen(id))) return `${at}: store.sees says ${!seen(id)} of ${id}`;
    const whole = seesEveryRecord(store as never, w.viewer);
    for (const kind of TIMED_KINDS) if (whole(kind) && [...records.values()].some((record) => record.kind === kind && !seen(record.id))) return `${at}: the seat is said to see every ${kind}, and does not`;
    const kept = logSeenBy(store, w.viewer);
    const fresh = redact(store.log.all(), seatLens(store, w.viewer));
    if (JSON.stringify(kept) !== JSON.stringify(fresh)) return `${at}: the served log kept differs from one served fresh`;

    await settled();
    const held = page();
    if (JSON.stringify(held) !== JSON.stringify(want)) return `${at}: the open page holds ${JSON.stringify(held)}, the oracle ${JSON.stringify(want)}`;
  }
  // The agent's reads, as the seat: a record it may not see is not there.
  const seen = seenHere(w, records, creatorOf, judgedAt);
  const runtime = createToolRuntime(store, { author: w.viewer });
  for (const id of everyId) {
    const answer = await runtime.call("get_node", { id });
    // An id it may not see may still be read as a name, and answer a record it may see that begins with it ("room:n1" finds "room:n11"): never the record itself.
    const answered = answer.ok && (answer.data as { node?: { id?: string } } | undefined)?.node?.id === id;
    if (answered !== (records.has(id) && seen(id))) return `seed ${w.seed}: get_node ${answered ? "answers" : "refuses"} ${id}`;
  }
  return undefined;
}

describe("a seat sees a world that moves with the clock alike on every surface", () => {
  it(`in ${WORLDS} worlds, after every step`, async () => {
    const wrong: string[] = [];
    for (let seed = 1; seed <= WORLDS && wrong.length < 5; seed++) {
      const said = await walk(timedWorld(seed));
      if (said) wrong.push(said);
    }
    expect(wrong).toEqual([]);
  }, 300_000);
});
