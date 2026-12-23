import { createSchema, defineApp, defineNode, Store, type AnySchema, type Principal } from "@graview/core";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createStoreHandler, heldDigestOf, SEAT_HEADERS } from "../../src/index.js";

/**
 * A REPEAT OPEN OF A LARGE APP SENDS A SMALL PART OF ITS BYTES (Graview HQ
 * feature:f-page-keeps-its-copy, part 3).
 *
 * Shaped like Graview HQ: a few hundred records with long summaries, a
 * conversation sight that follows what it is about, and a day's changes —
 * a hundred and fifty ops, most of them a status or a line moved. A page
 * that kept its copy opens again on the ops of that day alone, and those
 * bring it to exactly what a whole open would.
 */
const feature = defineNode("feature", { fields: z.object({ name: z.string(), stage: z.string(), summary: z.string(), area: z.string().optional() }), plural: "Features" });
const brief = defineNode("brief", { fields: z.object({ title: z.string(), body: z.string(), about: z.string().optional() }), plural: "Briefs" });
const schema = createSchema([feature, brief]);
const app = defineApp({
  name: "hq",
  schema,
  mutations: [],
  rooms: { team: { title: "Team" } },
  policy: { grants: [{ roles: "*", mutations: "*" }], sees: [{ roles: ["member"], kinds: ["feature"] }, { roles: ["member"], kinds: ["brief"], follows: "about" }] },
  version: 7,
} as never);
const host: Principal = { kind: "system", id: "host" };
/** Words that do not repeat as a pattern, so a gzipped answer weighs what prose would: a fixed seed, the same every run. */
const VOCABULARY = "page copy keeps asks changed since open draw record field host seat sight state ops delta whole phone cloud store graph view list board release brief feature build test harness review budget lease batch nightly publish green frozen worker runner slot agent model".split(" ");
const words = (at: number, count: number) => Array.from({ length: count }, (_, word) => VOCABULARY[((at + 1) * 7919 + word * 104729 + ((at * word) % 97) * 31) % VOCABULARY.length]! + ((at * 13 + word) % 11 === 0 ? `-${(at * 31 + word * 17) % 997}` : "")).join(" ");

function hq(): Store<AnySchema> {
  const nodes = [
    ...Array.from({ length: 260 }, (_, at) => ({ id: `feature:f-${at}`, kind: "feature", name: `Feature ${at}: ${words(at, 8)}`, stage: at % 3 === 0 ? "shipped" : "planned", summary: words(at, 120), area: `area-${at % 9}` })),
    ...Array.from({ length: 140 }, (_, at) => ({ id: `brief:b-${at}`, kind: "brief", title: `Brief ${at}`, body: words(at, 90), about: `feature:f-${at}` })),
  ];
  return new Store<AnySchema>({ schema: app.schema as AnySchema, mutations: app.mutations as never, policy: app.policy, snapshot: { nodes, edges: [] } as never });
}

describe("a repeat open of an app shaped like HQ", () => {
  it("is sent the day's ops alone, a small part of what a whole open is", async () => {
    const store = hq();
    const handler = await createStoreHandler({ app, store, trustSeatHeaders: true } as never);
    const headers = { [SEAT_HEADERS.seat]: "nick", [SEAT_HEADERS.roles]: "member" };
    const first = await (await handler.handle(new Request("http://hq/graview/state?opFormat=3", { headers }))).text();
    const kept = JSON.parse(first) as { cursor: string; sight: string; version: number; snapshot: never };
    // A day: 150 ops, a stage moved or a line added to a summary, now and then a brief.
    for (let at = 0; at < 150; at++) {
      if (at % 10 === 9) {
        store.applyPrimitives([{ op: "add-node", node: { id: `brief:new-${at}`, kind: "brief", title: `New brief ${at}`, body: words(at, 60), about: `feature:f-${at}` } }] as never, { author: host });
        continue;
      }
      const id = `feature:f-${(at * 7) % 260}`;
      const was = store.graph.getNode(id) as unknown as { stage: string };
      store.applyPrimitives([{ op: "patch-node", id, before: { stage: was.stage }, after: { stage: was.stage === "planned" ? "building" : "planned" } }] as never, { author: host });
    }
    const whole = await (await handler.handle(new Request("http://hq/graview/state?opFormat=3", { headers }))).text();
    const delta = await (await handler.handle(new Request(`http://hq/graview/state?opFormat=3&since=${kept.cursor}&doc=${kept.version}&sight=${kept.sight}&held=${heldDigestOf(kept.snapshot)}`, { headers }))).text();
    const answer = JSON.parse(delta) as { since?: unknown[]; dropped?: string };
    expect(answer.dropped).toBeUndefined();
    expect(answer.since).toHaveLength(150);
    const bytes = { whole: new TextEncoder().encode(whole).length, delta: new TextEncoder().encode(delta).length };
    if (process.env.GRAVIEW_SAY_BYTES) console.info(`a repeat open of an app shaped like HQ: whole ${bytes.whole} bytes (${gzipSync(whole).length} gzipped), the day's ops ${bytes.delta} bytes (${gzipSync(delta).length} gzipped)`);
    expect(bytes.delta).toBeLessThan(bytes.whole / 5);
    await handler.close();
  });
});
