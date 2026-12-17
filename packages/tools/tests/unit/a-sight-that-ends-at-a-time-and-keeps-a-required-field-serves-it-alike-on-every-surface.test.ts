import "@graview/core/field-sight";
import { createSchema, defineNode, logSeenBy, redact, seatLens, seenBy, Store, z, type AnySchema, type Operation, type Sight } from "@graview/core";
import { liveProtocol, type LivePeer, type LiveServerMessage } from "@graview/ship";
import { describe, expect, it } from "vitest";
import { rng } from "../../../core/tests/support/unseen-worlds.js";
import { seenHere, T0, timedPolicy, timedWorld, type Step, type TimedWorld } from "../../../core/tests/support/worlds/timed.js";
import { createToolRuntime } from "../../src/index.js";

/**
 * A SIGHT THAT ENDS AT A TIME AND KEEPS A REQUIRED FIELD SERVES THE RECORD
 * WITHOUT IT, ALIKE ON EVERY SURFACE (Graview HQ
 * feature:f-sights-say-a-control-plane, where a sight that reads the clock
 * meets one that keeps a field its kind requires). The clock's worlds
 * (`timedWorld`), with every grant holding a required `holder` that some
 * of the grant's sights keep (`hide`, or `fields` that leave it out).
 * After every step the seat's graph, the served log, a page open on the
 * live wire and, at the end, the agent's `get_node` hold exactly the
 * records the oracle says — a sight keeping a field never withholds the
 * record — and a grant carries its holder exactly when some sight showing
 * it at that moment shows the field, so the holder appears and goes as the
 * clock moves which sight shows the grant.
 */
const WORLDS = 1000;

const ROOM = defineNode("room", { fields: z.object({ title: z.string(), open: z.boolean().optional(), closesAt: z.string().optional() }) });
const THREAD = defineNode("thread", { fields: z.object({ title: z.string(), room: z.string().optional() }) });
const NOTE = defineNode("note", { fields: z.object({ title: z.string(), thread: z.string().optional() }) });
const GRANT = defineNode("grant", { fields: z.object({ title: z.string(), holder: z.string(), expiresAt: z.string().optional(), revokedAt: z.string().optional(), startsOn: z.string().optional() }) });
const SCHEMA = createSchema([ROOM, THREAD, NOTE, GRANT]) as unknown as AnySchema;

type Held = Record<string, unknown> & { id: string; kind: string };

const keepsHolder = (sight: Sight) => (sight.hide ?? []).includes("holder") || (sight.fields !== undefined && !sight.fields.includes("holder"));

/** A clock world whose grants each hold a required holder, kept by some of the grant's sights. */
function holderWorld(seed: number): TimedWorld {
  const w = timedWorld(seed);
  const r = rng(seed * 7919 + 1);
  const sights = w.sights.map((sight): Sight => {
    if (!sight.kinds.includes("grant")) return sight;
    const roll = r();
    return roll < 0.45 ? { ...sight, hide: ["holder"] } : roll < 0.65 ? { ...sight, fields: ["title", "expiresAt"] } : sight;
  });
  const withHolder = (node: Held): Held => (node.kind === "grant" ? { ...node, holder: `holder of ${node.id}` } : node);
  const steps = w.steps.map((step): Step =>
    step.t !== "op"
      ? step
      : {
          t: "op",
          op: {
            ...step.op,
            primitives: step.op.primitives.map((primitive) => (primitive.op === "add-node" || primitive.op === "remove-node" ? { ...primitive, node: withHolder(primitive.node as Held) } : primitive)),
          } as Operation,
        },
  );
  return { ...w, sights, steps };
}

/** A page on a socket: the welcome's state and every op after it folded on, as records (a served grant may lack its holder). */
async function pageOn(store: Store<AnySchema>, viewer: TimedWorld["viewer"]) {
  const live = liveProtocol({ store });
  let held = new Map<string, Held>();
  const fold = (ops: readonly Operation[]) => {
    for (const op of ops)
      for (const primitive of op.primitives) {
        if (primitive.op === "add-node") held.set(primitive.node.id, { ...(primitive.node as Held) });
        else if (primitive.op === "remove-node") held.delete(primitive.node.id);
        else if (primitive.op === "patch-node") {
          const next = { ...held.get(primitive.id)! } as Held;
          for (const [field, value] of Object.entries(primitive.after)) {
            if (value === "\u0000graview:unset") delete next[field];
            else next[field] = value;
          }
          held.set(primitive.id, next);
        }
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

/** What the seat holds: each record's id, and for a grant whether its holder came with it. */
const said = (nodes: Iterable<Held>) =>
  [...nodes].map((node) => (node.kind === "grant" ? `${node.id}${Object.hasOwn(node, "holder") ? "+holder" : ""}` : node.id)).sort();

async function walk(w: TimedWorld): Promise<string | undefined> {
  const clock = { wall: T0 };
  const store = new Store<AnySchema>({ schema: SCHEMA, policy: timedPolicy(w), sightClock: () => clock.wall });
  const page = await pageOn(store, w.viewer);
  const records = new Map<string, Held>();
  const creatorOf = new Map<string, string>();
  const everyId = new Set<string>();
  const showing = { ...w, sights: w.sights.filter((sight) => !keepsHolder(sight)) };
  let judgedAt = T0;
  const oracle = () => {
    const seen = seenHere(w, records, creatorOf, judgedAt);
    const holderShown = seenHere(showing, records, creatorOf, judgedAt);
    return [...records.values()].filter((record) => seen(record.id)).map((record) => (record.kind === "grant" ? `${record.id}${holderShown(record.id) ? "+holder" : ""}` : record.id)).sort();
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
    const want = oracle();
    const graph = said(seenBy(store, w.viewer).graph.allNodes() as Held[]);
    if (JSON.stringify(graph) !== JSON.stringify(want)) return `${at}: the seat's graph holds ${JSON.stringify(graph)}, the oracle ${JSON.stringify(want)}`;
    const kept = logSeenBy(store, w.viewer);
    const fresh = redact(store.log.all(), seatLens(store, w.viewer));
    if (JSON.stringify(kept) !== JSON.stringify(fresh)) return `${at}: the served log kept differs from one served fresh`;
    await settled();
    const held = said(page().values());
    if (JSON.stringify(held) !== JSON.stringify(want)) return `${at}: the open page holds ${JSON.stringify(held)}, the oracle ${JSON.stringify(want)}`;
  }
  const want = new Set(oracle());
  const runtime = createToolRuntime(store, { author: w.viewer });
  for (const id of everyId) {
    const answer = await runtime.call("get_node", { id });
    const node = answer.ok ? (answer.data as { node?: Held } | undefined)?.node : undefined;
    const answered = node?.id === id ? said([node])[0] : undefined;
    const expected = [...want].find((one) => one === id || one === `${id}+holder`);
    if (answered !== expected) return `seed ${w.seed}: get_node answers ${answered ?? "nothing"} for ${id}, the oracle ${expected ?? "nothing"}`;
  }
  return undefined;
}

describe("a sight that ends at a time and keeps a required field serves it alike on every surface", () => {
  it(`in ${WORLDS} worlds, after every step`, async () => {
    const wrong: string[] = [];
    let kept = 0;
    for (let seed = 1; seed <= WORLDS && wrong.length < 5; seed++) {
      const w = holderWorld(seed);
      if (w.sights.some((sight) => sight.kinds.includes("grant") && keepsHolder(sight))) kept++;
      const answer = await walk(w);
      if (answer) wrong.push(answer);
    }
    expect(wrong).toEqual([]);
    // The worlds reach the meeting: many keep the holder from some sight of a grant.
    expect(kept).toBeGreaterThan(WORLDS / 10);
  }, 300_000);
});
