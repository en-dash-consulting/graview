import { Store } from "@graview/core";
import { describe, expect, it } from "vitest";
import { erin, lin, offersApp, offersSeed } from "../../../../scripts/fixtures/offers-app.js";
import { workerViewPage, workerViewProps, type WorkerViewManifest } from "../../src/host/manifest.js";
import { createMorePages } from "../../src/host/more.js";
import { createGuestHost } from "../../src/host/session.js";
import { viewerOf } from "../../src/host/mine.js";
import type { GuestMorePage, GuestProps } from "../../src/protocol.js";
import type { Principal } from "@graview/core";

/**
 * A VIEW OF MANY IS TOLD THE CUT (Graview HQ
 * feature:f-guest-views-know-the-cut). Lin, of the client, sees three of
 * the four offers: "Internal margin review" is made to another firm. Erin,
 * of the staff, sees all four. A home view reading the offers, handed one
 * or two at a time, is told how many its seat's sight holds, whether it
 * was cut, the seq it is as of, and a cursor for the next page, and the
 * next page is read as its seat sees the app: never the offer Lin may not
 * see, whichever page it would fall on.
 */
const store = () => new Store({ schema: offersApp.schema, mutations: offersApp.mutations ?? [], policy: offersApp.policy!, snapshot: offersSeed as never });
const offers: WorkerViewManifest = { name: "offers", attach: "home", cardinality: "many", reads: { kinds: ["offer"] } };
const ids = (props: Pick<GuestProps, "nodes">) => (props.nodes ?? []).map((node) => node.id);

const pagesFor = (on: Store<never>, seat: Principal, records: number, moreRecords = records) =>
  createMorePages({
    seat: () => viewerOf(seat),
    seq: () => on.servedSeq,
    records,
    moreRecords,
    page: (most, from) => workerViewPage(on, seat, { manifest: offers, records: most, ...(from ? { from } : {}) }),
  });

const page = (answer: ReturnType<ReturnType<typeof createMorePages>["more"]>): GuestMorePage => {
  if (!answer.ok) throw new Error(answer.sentence);
  return answer.page;
};

describe("a view of many is told the cut", () => {
  it("is told it was cut, and how many its seat's sight holds, where fewer were handed", () => {
    const props = workerViewPage(store(), lin, { manifest: offers, records: 2 }).props;
    expect(ids(props)).toEqual(["offer:coaching", "offer:strategy"]);
    expect(props.total).toEqual({ count: 3, exact: true });
    expect(props.cut).toBe(true);
    expect(props.asOf).toBe(store().servedSeq);
  });

  it("is told it was not cut where every record its seat sees fits", () => {
    const props = workerViewProps(store(), lin, { manifest: offers });
    expect(ids(props)).toEqual(["offer:coaching", "offer:strategy", "offer:build"]);
    expect(props.total).toEqual({ count: 3, exact: true });
    expect(props.cut).toBe(false);
    expect(props.more).toBeUndefined();
    expect(workerViewProps(store(), erin, { manifest: offers }).total).toEqual({ count: 4, exact: true });
  });

  it("hands a cursor only where it was cut", () => {
    const on = store();
    expect(pagesFor(on as never, lin, 2).props().more).toEqual(expect.any(String));
    expect(pagesFor(on as never, lin, 3).props().more).toBeUndefined();
  });
});

describe("a view asks for more", () => {
  it("is handed the next page as its seat sees the app, and never a record its sight hides", () => {
    const on = store();
    const pages = pagesFor(on as never, lin, 1);
    const first = pages.props();
    expect(ids(first)).toEqual(["offer:coaching"]);
    const second = page(pages.more(first.more));
    expect(ids(second)).toEqual(["offer:strategy"]);
    expect(second.cut).toBe(true);
    const third = page(pages.more(second.more));
    expect(ids(third)).toEqual(["offer:build"]);
    expect(third.cut).toBe(false);
    expect(third.more).toBeUndefined();
    expect(third.total).toEqual({ count: 3, exact: true });
    const wire = JSON.stringify([first, second, third]);
    for (const word of ["offer:margin", "Internal margin review", "18500"]) expect(wire).not.toContain(word);
  });

  it("hands Erin, who may see it, the offer Lin is never handed", () => {
    const on = store();
    const pages = pagesFor(on as never, erin, 3);
    const first = pages.props();
    expect(page(pages.more(first.more)).nodes.map((node) => node.id)).toEqual(["offer:margin"]);
  });

  it("is bounded per ask", () => {
    const on = store();
    const pages = pagesFor(on as never, erin, 1, 2);
    const next = page(pages.more(pages.props().more));
    expect(ids(next)).toEqual(["offer:strategy", "offer:build"]);
    expect(next.more).toEqual(expect.any(String));
  });

  it("hands every page it asked for again on the next push", () => {
    const on = store();
    const pages = pagesFor(on as never, lin, 1);
    page(pages.more(pages.props().more));
    expect(ids(pages.props())).toEqual(["offer:coaching", "offer:strategy"]);
  });

  it("refuses a cursor minted for another seat's view", () => {
    const on = store();
    const erins = pagesFor(on as never, erin, 3);
    const lins = pagesFor(on as never, lin, 1);
    const answer = lins.more(erins.props().more);
    expect(answer.ok).toBe(false);
    expect(JSON.stringify(answer)).not.toContain("offer:margin");
  });

  it("refuses a cursor whose seat is no longer the one looking", () => {
    const on = store();
    let seat: Principal = erin;
    const pages = createMorePages({ seat: () => viewerOf(seat), seq: () => on.servedSeq, records: 3, page: (most, from) => workerViewPage(on, seat, { manifest: offers, records: most, ...(from ? { from } : {}) }) });
    const cursor = pages.props().more;
    seat = lin;
    expect(pages.more(cursor).ok).toBe(false);
  });

  it("refuses what it never minted", () => {
    const pages = pagesFor(store() as never, lin, 1);
    for (const cursor of [undefined, 3, "made-up", { at: 1 }]) expect(pages.more(cursor).ok).toBe(false);
  });

  it("answers from the new seq, said moved, where the app changed since the cursor", () => {
    const on = store();
    const pages = pagesFor(on as never, erin, 1);
    const first = pages.props();
    const was = first.asOf!;
    on.apply({ name: "set-standing", args: { packageId: "package:start", standing: "later" } } as never, { author: erin });
    const next = page(pages.more(first.more));
    expect(next.moved).toBe(true);
    expect(next.asOf).toBeGreaterThan(was);
    expect(ids(next)).toEqual(["offer:strategy"]);
  });

  it("carries on after the record its cursor named, though one before it is gone", () => {
    const on = store();
    const pages = pagesFor(on as never, erin, 2);
    const first = pages.props();
    expect(ids(first)).toEqual(["offer:coaching", "offer:strategy"]);
    const gone = on.graph.getNode("offer:coaching")!;
    const links = [...on.graph.outEdges("offer:coaching"), ...on.graph.inEdges("offer:coaching")];
    on.applyPrimitives([...links.map((edge) => ({ op: "remove-edge", edge })), { op: "remove-node", node: gone }] as never, { author: erin });
    const next = page(pages.more(first.more));
    expect(ids(next)).toEqual(["offer:build", "offer:margin"]);
    expect(next.moved).toBe(true);
  });
});

describe("a view's host answers `more`", () => {
  it("answers the page, and counts its records as handed", () => {
    const on = store();
    const pages = pagesFor(on as never, lin, 1);
    const said: unknown[] = [];
    const host = createGuestHost({ store: on, principal: lin, view: "offers", nonce: "n", send: (message) => said.push(message), props: () => pages.props(), more: (cursor) => pages.more(cursor) });
    host.push();
    const props = (said[0] as { props: GuestProps }).props;
    expect(props.cut).toBe(true);
    host.receive({ type: "more", nonce: "n", id: 1, cursor: props.more });
    expect(said[1]).toMatchObject({ type: "more-answer", id: 1, ok: true, page: { nodes: [{ id: "offer:strategy" }] } });
    expect(host.handed.has("offer:strategy")).toBe(true);
    host.dispose();
  });

  it("says a view is handed no more where its host pages nothing", () => {
    const said: unknown[] = [];
    const host = createGuestHost({ store: store(), principal: lin, view: "frame", nonce: "n", send: (message) => said.push(message), input: () => ({ nodes: [{ id: "offer:coaching" }] }) });
    host.push();
    expect((said[0] as { props: GuestProps }).props).toMatchObject({ total: { count: 1, exact: true }, cut: false });
    host.receive({ type: "more", nonce: "n", id: 2, cursor: "anything" });
    expect(said[1]).toMatchObject({ type: "more-answer", id: 2, ok: false });
    host.dispose();
  });
});

describe("a page after a change", () => {
  it("skips no record that did not change, though the last one handed is gone", () => {
    const on = store();
    const pages = pagesFor(on as never, erin, 2);
    const first = pages.props();
    expect(ids(first)).toEqual(["offer:coaching", "offer:strategy"]);
    const gone = on.graph.getNode("offer:strategy")!;
    const links = [...on.graph.outEdges("offer:strategy"), ...on.graph.inEdges("offer:strategy")];
    on.applyPrimitives([...links.map((edge) => ({ op: "remove-edge", edge })), { op: "remove-node", node: gone }] as never, { author: erin });
    expect(ids(page(pages.more(first.more)))).toEqual(["offer:build", "offer:margin"]);
  });

  it("hands no edge to a record the view was never handed", () => {
    const on = store();
    const manifest: WorkerViewManifest = { name: "packages", attach: "home", cardinality: "many", reads: { kinds: ["package", "offer"], edges: ["includes"] } };
    const first = workerViewPage(on, erin, { manifest, records: 2 });
    const held = new Set(ids(first.props));
    for (const edge of first.props.edges) expect(held.has(edge.from) && held.has(edge.to)).toBe(true);
    const next = workerViewPage(on, erin, { manifest, records: 2, from: { handed: held } });
    const now = new Set([...held, ...ids(next.props)]);
    for (const edge of next.props.edges) expect(now.has(edge.from) && now.has(edge.to)).toBe(true);
  });
});

describe("a read that pushes nothing", () => {
  it("mints nothing and moves nothing of the pages asked for", () => {
    const on = store();
    const pages = pagesFor(on as never, erin, 1);
    const first = pages.props();
    const second = page(pages.more(first.more));
    const read = pages.props(true);
    expect(read.more).toBe(first.more);
    expect(ids(read)).toEqual(["offer:coaching", "offer:strategy"]);
    expect(ids(page(pages.more(second.more)))).toEqual(["offer:build"]);
  });
});
