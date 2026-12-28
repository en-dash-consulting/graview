// @vitest-environment jsdom
import { Store, type Principal } from "@graview/core";
import { describe, expect, it } from "vitest";
import { erin, lin, offersApp, offersSeed } from "../../../../scripts/fixtures/offers-app.js";
import { judgeKindAsk } from "@graview/core/kind-pages";
import { createKindReads, type CountAnswer, type KindAnswer } from "../../src/host/kind-reads.js";
import { handedAs, type WorkerViewManifest } from "../../src/host/manifest.js";
import { viewerOf } from "../../src/host/mine.js";
import { createGuestHost } from "../../src/host/session.js";
import type { GuestKindPage } from "../../src/protocol.js";
import { createViewRuntime } from "../../src/worker/view-global.js";

/**
 * A WORKER VIEW READS A KIND A PAGE AT A TIME, AS ITS SEAT SEES IT (Graview
 * HQ feature:f-page-opens-on-windows). `graview.kind` and `graview.count`
 * answer what `useKind` and `useCount` answer a React view. Lin, of the
 * client, sees three of the four offers ("Internal margin review" is made
 * to another firm); Erin, of the staff, sees all four. Neither is ever
 * handed or counted a record their sight hides, on whichever page it would
 * fall.
 */
const store = () => new Store({ schema: offersApp.schema, mutations: offersApp.mutations ?? [], policy: offersApp.policy!, snapshot: offersSeed as never });
const home: WorkerViewManifest = { name: "front", attach: "home", cardinality: "one", reads: { kinds: ["offer", "package"], edges: ["includes"] } };

const readsFor = (on: Store<never>, seat: () => Principal, manifest: WorkerViewManifest = home) =>
  createKindReads({ store: on, principal: seat, seat: () => viewerOf(seat()), manifest, plain: () => handedAs(on, seat(), {}) });

const page = (answer: KindAnswer): GuestKindPage => {
  if (!answer.ok) throw new Error(answer.sentence);
  return answer.page;
};
const counted = (answer: CountAnswer) => {
  if (!answer.ok) throw new Error(answer.sentence);
  return answer.count;
};
const ids = (one: GuestKindPage) => one.nodes.map((node) => node.id);
const HIDDEN = ["offer:margin", "Internal margin review", "18500"];

describe("graview.kind", () => {
  it("hands a page at a time as the seat sees it, with a cursor for the next, and never a record its sight hides", () => {
    const reads = readsFor(store() as never, () => lin);
    const first = page(reads.kind("offer", { page: 1 }));
    expect(ids(first)).toEqual(["offer:coaching"]);
    expect(first).toMatchObject({ total: { count: 3, exact: true }, cut: true, more: expect.any(String) });
    const second = page(reads.kind("offer", { page: 1, after: first.more }));
    expect(ids(second)).toEqual(["offer:strategy"]);
    const third = page(reads.kind("offer", { page: 1, after: second.more }));
    expect(ids(third)).toEqual(["offer:build"]);
    expect(third.cut).toBe(false);
    expect(third.more).toBeUndefined();
    const wire = JSON.stringify([first, second, third]);
    for (const word of HIDDEN) expect(wire).not.toContain(word);
  });

  it("hands Erin, who may see it, the offer Lin is never handed", () => {
    const reads = readsFor(store() as never, () => erin);
    const all = page(reads.kind("offer"));
    expect(ids(all)).toEqual(["offer:coaching", "offer:strategy", "offer:build", "offer:margin"]);
    expect(all.total).toEqual({ count: 4, exact: true });
  });

  it("holds a page to 200 however many are asked", () => {
    const on = store();
    on.applyPrimitives(Array.from({ length: 450 }, (_, at) => ({ op: "add-node", node: { id: `signal:${at}`, kind: "signal", label: `Note ${at}` } })) as never, { author: erin });
    const reads = readsFor(on as never, () => lin, { ...home, reads: { kinds: ["signal"] } });
    const first = page(reads.kind("signal", { page: 5000 }));
    expect(first.nodes).toHaveLength(200);
    expect(first.total).toEqual({ count: 451, exact: true });
    const second = page(reads.kind("signal", { page: 5000, after: first.more }));
    expect(second.nodes).toHaveLength(200);
    expect(new Set([...ids(first), ...ids(second)]).size).toBe(400);
    expect(page(reads.kind("signal", { page: 5000, after: second.more })).nodes).toHaveLength(51);
  });

  it("narrows by a field and by a relation, puts the records in order, and hands the links it reads", () => {
    const reads = readsFor(store() as never, () => lin);
    expect(ids(page(reads.kind("offer", { where: { stage: "later" } })))).toEqual(["offer:build"]);
    expect(ids(page(reads.kind("offer", { order: "-list" })))).toEqual(["offer:strategy", "offer:coaching", "offer:build"]);
    // The offers a package includes, through a relation another kind declares.
    expect(ids(page(reads.kind("offer", { where: { includes: "package:later" } })))).toEqual(["offer:build"]);
    const packages = page(reads.kind("package", { where: { standing: "recommended" } }));
    expect(ids(packages)).toEqual(["package:start"]);
    // Its links to what the seat sees, and none to the offer it may not.
    expect(packages.edges).toEqual([
      { kind: "includes", from: "package:start", to: "offer:coaching" },
      { kind: "includes", from: "package:start", to: "offer:strategy" },
    ]);
  });

  it("answers again after a change, and says a page asked with an older cursor moved", () => {
    const on = store();
    const reads = readsFor(on as never, () => erin);
    const first = page(reads.kind("package", { where: { standing: "later" }, page: 1 }));
    expect(ids(first)).toEqual(["package:later"]);
    expect(first.cut).toBe(false);
    on.apply({ name: "set-standing", args: { packageId: "package:full", standing: "later" } } as never, { author: erin });
    const again = page(reads.kind("package", { where: { standing: "later" }, page: 1 }));
    expect(ids(again)).toEqual(["package:full"]);
    expect(again.total.count).toBe(2);
    const next = page(reads.kind("package", { where: { standing: "later" }, page: 1, after: again.more }));
    expect(ids(next)).toEqual(["package:later"]);
    expect(next.moved).toBeUndefined();
    on.apply({ name: "set-standing", args: { packageId: "package:start", standing: "later" } } as never, { author: erin });
    expect(page(reads.kind("package", { where: { standing: "later" }, page: 1, after: again.more })).moved).toBe(true);
  });

  it("refuses a kind its manifest does not read, a field the kind does not have, and a cursor not minted for this seat and this ask", () => {
    let seat: Principal = erin;
    const reads = readsFor(store() as never, () => seat);
    expect(reads.kind("signal")).toMatchObject({ ok: false, sentence: expect.stringContaining('This view reads no "signal"') });
    expect(reads.kind("offer", { where: { color: "red" } })).toMatchObject({ ok: false, sentence: expect.stringContaining('Offers have no field or relation "color"') });
    const first = page(reads.kind("offer", { page: 1 }));
    expect(reads.kind("offer", { page: 2, after: first.more }).ok).toBe(false);
    expect(reads.kind("offer", { page: 1, after: "made-up" }).ok).toBe(false);
    seat = lin;
    const refused = reads.kind("offer", { page: 1, after: first.more });
    expect(refused.ok).toBe(false);
    expect(JSON.stringify(refused)).not.toContain("offer:margin");
  });
});

describe("what a page hands beyond its records", () => {
  it("hands no link to a record of a kind the view does not read", () => {
    const reads = readsFor(store() as never, () => erin, { name: "offers", attach: "home", cardinality: "one", reads: { kinds: ["offer"], edges: ["includes", "for"] } });
    const offers = page(reads.kind("offer"));
    expect(offers.edges).toEqual([]);
  });

  it("says it was cut only where it hands a cursor for the rest", () => {
    const reads = readsFor(store() as never, () => erin);
    let at = page(reads.kind("offer", { page: 3 }));
    const seen = [...ids(at)];
    while (at.cut) {
      expect(at.more).toEqual(expect.any(String));
      at = page(reads.kind("offer", { page: 3, after: at.more }));
      seen.push(...ids(at));
    }
    expect(seen).toEqual(["offer:coaching", "offer:strategy", "offer:build", "offer:margin"]);
  });
});

describe("a kind kept from the seat", () => {
  it("lends no relation of its own to another kind's where, as a kind the app does not have", () => {
    const schema = offersApp.schema;
    const kept = new Set(["package"]);
    expect(judgeKindAsk(schema, "offer", { where: { includes: "package:start" } }, kept)).toMatchObject({ ok: false });
    const said = judgeKindAsk(schema, "offer", { where: { nope: 1 } }, kept);
    expect(said.ok).toBe(false);
    expect(JSON.stringify(said)).not.toContain("includes");
    expect(judgeKindAsk(schema, "offer", { where: { includes: "package:start" } })).toMatchObject({ ok: true });
  });

  it("lends no relation that leads only to it", () => {
    const kept = new Set(["party"]);
    expect(judgeKindAsk(offersApp.schema, "offer", { where: { for: "party:lifelogics" } }, kept)).toMatchObject({ ok: false });
    expect(JSON.stringify(judgeKindAsk(offersApp.schema, "offer", { where: { nope: 1 } }, kept))).not.toMatch(/\bfor\b/);
  });

  it("refuses a page of no records, and counts with graview.count", () => {
    expect(readsFor(store() as never, () => erin).kind("offer", { page: 0 })).toMatchObject({ ok: false });
  });
});

describe("graview.count", () => {
  it("counts only what the seat sees, narrowed or not", () => {
    const on = store();
    expect(counted(readsFor(on as never, () => lin).count("offer", undefined))).toMatchObject({ count: 3, exact: true });
    expect(counted(readsFor(on as never, () => erin).count("offer", undefined))).toMatchObject({ count: 4, exact: true });
    // Three offers of Erin's at the start, and two of Lin's: the margin review is not hers to count.
    expect(counted(readsFor(on as never, () => erin).count("offer", { where: { stage: "start" } })).count).toBe(3);
    expect(counted(readsFor(on as never, () => lin).count("offer", { where: { stage: "start" } })).count).toBe(2);
    expect(counted(readsFor(on as never, () => lin).count("offer", { where: { includes: "package:start" } })).count).toBe(2);
  });
});

describe("a view's host and its runtime", () => {
  it("answers a kind and a count over the port, and counts a page's records as handed", () => {
    const on = store();
    const reads = readsFor(on as never, () => lin);
    const said: { type: string; [key: string]: unknown }[] = [];
    const host = createGuestHost({ store: on, principal: lin, view: "front", nonce: "n", send: (message) => said.push(message as never), props: () => ({ view: "front", edges: [], acts: [] }), kind: (kind, ask) => reads.kind(kind, ask), count: (kind, ask) => reads.count(kind, ask) });
    host.receive({ type: "kind", nonce: "n", id: 1, kind: "offer", ask: { page: 2 } });
    expect(said.at(-1)).toMatchObject({ type: "kind-answer", id: 1, ok: true, page: { nodes: [{ id: "offer:coaching" }, { id: "offer:strategy" }], cut: true } });
    expect(host.handed.has("offer:strategy")).toBe(true);
    host.receive({ type: "count", nonce: "n", id: 2, kind: "offer" });
    expect(said.at(-1)).toMatchObject({ type: "count-answer", id: 2, ok: true, count: { count: 3, exact: true } });
    host.receive({ type: "kind", nonce: "n", id: 3, kind: "party" });
    expect(said.at(-1)).toMatchObject({ type: "kind-answer", id: 3, ok: false });
    host.dispose();
  });

  it("asks over the port from graview.kind and graview.count, and resolves with what the host answers", async () => {
    const sent: { type: string; id: number; [key: string]: unknown }[] = [];
    const { view, hear } = createViewRuntime({
      send: (request) => sent.push(request as never),
      act: () => Promise.resolve({ type: "answer", id: 1, ok: true, intent: "" }),
      navigate: () => {},
      microtask: (task) => queueMicrotask(task),
      now: () => 0,
      threw: (error) => {
        throw error;
      },
      warn: () => {},
      hardening: () => ({ removed: [], stuck: [], sealed: false }),
    });
    const pageAsked = view.kind("offer", { where: { stage: "start" }, order: "label", page: 10 });
    const countAsked = view.count("offer");
    const refusedAsked = view.kind("party");
    expect(sent.map(({ id: _id, ...rest }) => rest)).toEqual([
      { type: "kind", kind: "offer", ask: { where: { stage: "start" }, order: "label", page: 10 } },
      { type: "count", kind: "offer" },
      { type: "kind", kind: "party" },
    ]);
    hear({ type: "kind-answer", id: sent[0]!.id, ok: true, page: { nodes: [{ id: "offer:coaching", kind: "offer", label: "Team coaching" }], edges: [], total: { count: 1, exact: true }, cut: false, asOf: 3 } });
    hear({ type: "count-answer", id: sent[1]!.id, ok: true, count: { count: 3, exact: true, asOf: 3 } });
    hear({ type: "kind-answer", id: sent[2]!.id, ok: false, sentence: 'This view reads no "party".' });
    expect((await pageAsked).nodes.map((node) => node.id)).toEqual(["offer:coaching"]);
    expect(await countAsked).toEqual({ count: 3, exact: true, asOf: 3 });
    await expect(refusedAsked).rejects.toThrow('This view reads no "party".');
  });
});
