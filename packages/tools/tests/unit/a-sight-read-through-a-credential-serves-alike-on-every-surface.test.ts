import { findLinkedRecords, readLinkedRecord } from "@graview/core/linked";
import { logSeenBy, redact, seatLens, seenBy, Store, type AnySchema, type Operation, type Principal } from "@graview/core";
import { liveProtocol, type LivePeer, type LiveServerMessage } from "@graview/ship";
import { describe, expect, it } from "vitest";
import { credentialedHere, credentialedPolicy, credentialedWorld, CREDENTIALED_KINDS, CREDENTIALED_SCHEMA, T0, type CredentialedWorld } from "../../../core/tests/support/worlds/credentialed.js";
import { createToolRuntime } from "../../src/index.js";

/**
 * A SIGHT READ THROUGH A CREDENTIAL SERVES ALIKE ON EVERY SURFACE (Graview
 * HQ feature:f-principal-names-its-grant). Random worlds where two chats of
 * one person each come in on a grant of their own (`credentialedWorld`):
 * an app is reached from the chat's own grant, or held while that grant is
 * seen. After every step — a grant made, revoked, run out, set aside,
 * relinked or removed, the clock moved by a tick or only by the wall —
 * each chat's graph, its counts, the served log (kept, and served afresh
 * alike) and a page each has open on one live wire hold exactly the
 * records the oracle says for that chat; at the end, the agent's
 * `get_node` and `search_graph`, and another app's linked read and find,
 * answer each chat the same. Neither is served what the rule shows only
 * the other.
 */
const WORLDS = 1000;

type Held = Record<string, unknown> & { id: string; kind: string };

/** A page on a socket: the welcome's state and every op after it folded on. */
async function pageOn(store: Store<AnySchema>, live: ReturnType<typeof liveProtocol>, viewer: Principal) {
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

async function walk(w: CredentialedWorld): Promise<string | undefined> {
  const clock = { wall: T0 };
  const store = new Store<AnySchema>({ schema: CREDENTIALED_SCHEMA, policy: credentialedPolicy(w), sightClock: () => clock.wall });
  // Two sockets of one person on one wire, each on its own credential.
  const live = liveProtocol({ store });
  const pages = [await pageOn(store, live, w.viewers[0]), await pageOn(store, live, w.viewers[1])];
  const records = new Map<string, Held>();
  const links = new Map<string, { id: string; kind: string; from: string; to: string }>();
  const everyId = new Set<string>();
  let judgedAt = T0;
  const oracle = (viewer: Principal) => {
    const seen = credentialedHere(w, viewer, { records, links }, judgedAt);
    return sorted([...records.keys()].filter(seen));
  };
  for (const [index, step] of w.steps.entries()) {
    const at = `seed ${w.seed}, step ${index} (${step.t})`;
    if (step.t === "op") {
      for (const primitive of step.op.primitives) {
        if (primitive.op === "add-node") {
          records.set(primitive.node.id, { ...(primitive.node as Held) });
          everyId.add(primitive.node.id);
        } else if (primitive.op === "patch-node") records.set(primitive.id, { ...records.get(primitive.id)!, ...(primitive.after as Record<string, unknown>) });
        else if (primitive.op === "remove-node") records.delete(primitive.node.id);
        else if (primitive.op === "add-edge") links.set(primitive.edge.id!, { ...primitive.edge, id: primitive.edge.id! });
        else if (primitive.op === "remove-edge") links.delete(primitive.edge.id!);
      }
      store.receive([step.op]);
    } else {
      clock.wall = step.at;
      if (step.t === "tick") store.tickSight(step.at);
      judgedAt = step.at;
    }
    for (const [which, viewer] of w.viewers.entries()) {
      const who = `${at}, chat ${which + 1} on ${viewer.credential ?? "nothing"} as ${(viewer.roles ?? []).join("+")}`;
      const want = oracle(viewer);
      const seen = seenBy(store, viewer);
      const graph = sorted(seen.graph.allNodes({ archived: "all" }).map((node) => node.id));
      if (JSON.stringify(graph) !== JSON.stringify(want)) return `${who}: the seat's graph holds ${JSON.stringify(graph)}, the oracle ${JSON.stringify(want)}`;
      for (const kind of CREDENTIALED_KINDS) {
        const counted = seen.graph.count(kind, { archived: "all" });
        const wanted = want.filter((id) => id.startsWith(`${kind}:`)).length;
        if (counted !== wanted) return `${who}: the seat counts ${counted} ${kind}, the oracle ${wanted}`;
      }
      const kept = logSeenBy(store, viewer);
      const fresh = redact(store.log.all(), seatLens(store, viewer));
      if (JSON.stringify(kept) !== JSON.stringify(fresh)) return `${who}: the served log kept differs from one served fresh`;
      for (const op of kept)
        for (const primitive of op.primitives) {
          const named = primitive.op === "add-node" || primitive.op === "remove-node" ? [primitive.node.id] : primitive.op === "patch-node" || primitive.op === "splice-text" ? [primitive.id] : [primitive.edge.from, primitive.edge.to];
          const leaked = named.find((id) => records.has(id) && !want.includes(id));
          if (leaked) return `${who}: the served log ${primitive.op}s ${leaked}, which the oracle keeps`;
        }
    }
    await settled();
    for (const [which, viewer] of w.viewers.entries()) {
      const want = oracle(viewer);
      const page = sorted(pages[which]!().keys());
      if (JSON.stringify(page) !== JSON.stringify(want)) return `${at}, chat ${which + 1} on ${viewer.credential ?? "nothing"}: the open page holds ${JSON.stringify(page)}, the oracle ${JSON.stringify(want)}`;
    }
  }
  for (const [which, viewer] of w.viewers.entries()) {
    const want = new Set(oracle(viewer));
    const who = `seed ${w.seed}, chat ${which + 1}`;
    const runtime = createToolRuntime(store, { author: viewer });
    for (const id of everyId) {
      const record = records.get(id);
      const answer = await runtime.call("get_node", { id });
      const node = answer.ok ? (answer.data as { node?: Held } | undefined)?.node : undefined;
      if ((node?.id === id) !== want.has(id)) return `${who}: get_node answers ${node?.id ?? "nothing"} for ${id}, the oracle ${want.has(id) ? id : "nothing"}`;
      if (record) {
        const found = await runtime.call("search_graph", { query: String(record["title"]), archived: "all" });
        const hit = JSON.stringify(found.ok ? found.data : found).includes(`"${id}"`);
        if (hit !== want.has(id)) return `${who}: search_graph ${hit ? "finds" : "misses"} ${id}, the oracle ${want.has(id) ? "shows" : "keeps"} it`;
        const linked = readLinkedRecord(store, { address: "here", kind: record.kind, id }, viewer);
        if ((linked !== null) !== want.has(id)) return `${who}: a linked read ${linked ? "is told" : "is not told"} ${id}, the oracle ${want.has(id) ? "shows" : "keeps"} it`;
      }
    }
    for (const kind of CREDENTIALED_KINDS) {
      const found = findLinkedRecords(store, { address: "here", kinds: [kind], query: "", limit: 1000 }, viewer).map((one) => (one as { ref?: { id?: string }; id?: string }).ref?.id ?? (one as { id?: string }).id);
      for (const id of found) if (id !== undefined && !want.has(id)) return `${who}: a linked find is told ${id}, which the oracle keeps`;
    }
  }
  return undefined;
}

describe("a sight read through a credential serves alike on every surface", () => {
  it(`in ${WORLDS} worlds, after every step`, async () => {
    const wrong: string[] = [];
    let apart = 0;
    let lost = 0;
    for (let seed = 1; seed <= WORLDS && wrong.length < 5; seed++) {
      const w = credentialedWorld(seed);
      const answer = await walk(w);
      if (answer) wrong.push(answer);
      if (w.viewers[0].credential !== w.viewers[1].credential && w.sights.some((sight) => sight.reachedFrom?.credential || sight.whileCredential)) apart++;
      if (w.steps.some((step) => step.t === "op" && step.op.primitives.some((one) => one.op === "patch-node" && "revokedAt" in (one.after as object)))) lost++;
    }
    expect(wrong).toEqual([]);
    // The worlds reach what they are for: two chats on different grants read through them, and grants revoked while pages are open.
    expect(apart).toBeGreaterThan(WORLDS / 3);
    expect(lost).toBeGreaterThan(WORLDS / 3);
  }, 600_000);
});
