import { findLinkedRecords, readLinkedRecord } from "@graview/core/linked";
import { logSeenBy, redact, seatLens, seenBy, Store, type AnySchema, type Operation } from "@graview/core";
import { liveProtocol, type LivePeer, type LiveServerMessage } from "@graview/ship";
import { describe, expect, it } from "vitest";
import { reachedHere, reachedModules, reachedPolicy, reachedWorld, REACHED_KINDS, REACHED_SCHEMA, T0, type ReachedWorld } from "../../../core/tests/support/worlds/reached.js";
import { createToolRuntime } from "../../src/index.js";

/**
 * A SIGHT READ THROUGH ANOTHER RECORD SERVES ALIKE ON EVERY SURFACE (Graview
 * HQ feature:f-sights-say-a-control-plane). Random worlds where an app
 * follows its workspace by the sights it names, and is reached from a grant
 * that names it while the grant is seen (`reachedWorld`). After every step
 * — an op on any record, a link made or taken away, a grant set aside, the
 * clock moved by a tick or only by the wall — the seat's graph, its counts,
 * the served log (kept, and served afresh alike), and a page open on the
 * live wire hold exactly the records the oracle says; at the end, the
 * agent's `get_node` and `search_graph`, and another app's linked read and
 * find, answer the same. Nothing is served that the rule does not show.
 * In a third of the worlds a module is off: its kind is seen by nobody,
 * and lends no sight to a record that follows it or is reached from it
 * (Graview HQ feature:f-sight-sharp-edges-after-0-3-4).
 */
const WORLDS = 1000;

type Held = Record<string, unknown> & { id: string; kind: string };

/** A page on a socket: the welcome's state and every op after it folded on. */
async function pageOn(store: Store<AnySchema>, viewer: ReachedWorld["viewer"]) {
  const live = liveProtocol({ store });
  let held = new Map<string, Held>();
  const fold = (ops: readonly Operation[]) => {
    for (const op of ops)
      for (const primitive of op.primitives) {
        if (primitive.op === "add-node") held.set(primitive.node.id, { ...(primitive.node as Held) });
        else if (primitive.op === "remove-node") held.delete(primitive.node.id);
      }
  };
  const peer: LivePeer = {
    ...live.open(viewer, "web"),
    send: (text) => {
      const message = JSON.parse(text) as LiveServerMessage;
      if (message.t === "welcome") {
        const state = (message as { state?: { snapshot: { nodes: Held[] } } }).state;
        if (state) held = new Map(state.snapshot.nodes.map((node) => [node.id, { ...node }]));
        fold((message as unknown as { ops?: Operation[] }).ops ?? []);
      } else if (message.t === "ops") fold(message.ops as Operation[]);
    },
  };
  await live.receive(peer, JSON.stringify({ t: "hello" }));
  store.subscribe((_diff, ops) => live.publish(ops, [peer]));
  return () => held;
}

const settled = async () => {
  for (let i = 0; i < 4; i++) await Promise.resolve();
};

const sorted = (ids: Iterable<string>) => [...ids].sort();

async function walk(w: ReachedWorld): Promise<string | undefined> {
  const clock = { wall: T0 };
  const store = new Store<AnySchema>({ schema: REACHED_SCHEMA, policy: reachedPolicy(w), sightClock: () => clock.wall, ...reachedModules(w) });
  const page = await pageOn(store, w.viewer);
  const records = new Map<string, Held>();
  const links = new Map<string, { id: string; kind: string; from: string; to: string }>();
  const creatorOf = new Map<string, string>();
  const everyId = new Set<string>();
  let judgedAt = T0;
  const oracle = () => {
    const seen = reachedHere(w, { records, links, creatorOf }, judgedAt);
    return sorted([...records.keys()].filter(seen));
  };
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
        else if (primitive.op === "add-edge") links.set(primitive.edge.id!, { ...primitive.edge, id: primitive.edge.id! });
        else if (primitive.op === "remove-edge") links.delete(primitive.edge.id!);
      }
      store.receive([op]);
    } else {
      clock.wall = step.at;
      if (step.t === "tick") store.tickSight(step.at);
      judgedAt = step.at;
    }
    const want = oracle();
    const seen = seenBy(store, w.viewer);
    const graph = sorted(seen.graph.allNodes({ archived: "all" }).map((node) => node.id));
    if (JSON.stringify(graph) !== JSON.stringify(want)) return `${at}: the seat's graph holds ${JSON.stringify(graph)}, the oracle ${JSON.stringify(want)}`;
    for (const kind of REACHED_KINDS) {
      const counted = seen.graph.count(kind, { archived: "all" });
      const wanted = want.filter((id) => id.startsWith(`${kind}:`)).length;
      if (counted !== wanted) return `${at}: the seat counts ${counted} ${kind}, the oracle ${wanted}`;
    }
    const kept = logSeenBy(store, w.viewer);
    const fresh = redact(store.log.all(), seatLens(store, w.viewer));
    if (JSON.stringify(kept) !== JSON.stringify(fresh)) return `${at}: the served log kept differs from one served fresh`;
    // No record still here that the oracle keeps is made, changed or linked in it (one removed is judged as its kind alone; a plain string field is a string).
    for (const op of kept)
      for (const primitive of op.primitives) {
        const named = primitive.op === "add-node" || primitive.op === "remove-node" ? [primitive.node.id] : primitive.op === "patch-node" || primitive.op === "splice-text" ? [primitive.id] : [primitive.edge.from, primitive.edge.to];
        const kept_ = named.find((id) => records.has(id) && !want.includes(id));
        if (kept_) return `${at}: the served log ${primitive.op}s ${kept_}, which the oracle keeps`;
      }
    await settled();
    const held = sorted(page().keys());
    if (JSON.stringify(held) !== JSON.stringify(want)) return `${at}: the open page holds ${JSON.stringify(held)}, the oracle ${JSON.stringify(want)}`;
  }
  const want = new Set(oracle());
  const runtime = createToolRuntime(store, { author: w.viewer });
  for (const id of everyId) {
    const record = records.get(id);
    const answer = await runtime.call("get_node", { id });
    const node = answer.ok ? (answer.data as { node?: Held } | undefined)?.node : undefined;
    if ((node?.id === id) !== want.has(id)) return `seed ${w.seed}: get_node answers ${node?.id ?? "nothing"} for ${id}, the oracle ${want.has(id) ? id : "nothing"}`;
    if (record) {
      const found = await runtime.call("search_graph", { query: String(record["title"]), archived: "all" });
      const hit = JSON.stringify(found.ok ? found.data : found).includes(`"${id}"`);
      if (hit !== want.has(id)) return `seed ${w.seed}: search_graph ${hit ? "finds" : "misses"} ${id}, the oracle ${want.has(id) ? "shows" : "keeps"} it`;
      const linked = readLinkedRecord(store, { address: "here", kind: record.kind, id }, w.viewer);
      if ((linked !== null) !== want.has(id)) return `seed ${w.seed}: a linked read ${linked ? "is told" : "is not told"} ${id}, the oracle ${want.has(id) ? "shows" : "keeps"} it`;
    }
  }
  for (const kind of REACHED_KINDS) {
    const found = findLinkedRecords(store, { address: "here", kinds: [kind], query: "", limit: 1000 }, w.viewer).map((one) => (one as { ref?: { id?: string }; id?: string }).ref?.id ?? (one as { id?: string }).id);
    for (const id of found) if (id !== undefined && !want.has(id)) return `seed ${w.seed}: a linked find is told ${id}, which the oracle keeps`;
  }
  return undefined;
}

describe("a sight read through another record serves alike on every surface", () => {
  it(`in ${WORLDS} worlds, after every step`, async () => {
    const wrong: string[] = [];
    let reached = 0;
    let named = 0;
    let off = 0;
    for (let seed = 1; seed <= WORLDS && wrong.length < 5; seed++) {
      const w = reachedWorld(seed);
      if (w.sights.some((sight) => sight.reachedFrom !== undefined)) reached++;
      if (w.sights.some((sight) => typeof sight.follows === "object")) named++;
      if (w.off.length > 0) off++;
      const answer = await walk(w);
      if (answer) wrong.push(answer);
    }
    expect(wrong).toEqual([]);
    // The worlds reach what they are for: many read a sight through a record that names theirs, and many follow by name.
    expect(reached).toBeGreaterThan(WORLDS / 4);
    expect(named).toBeGreaterThan(WORLDS / 10);
    expect(off).toBeGreaterThan(WORLDS / 4);
  }, 600_000);
});
