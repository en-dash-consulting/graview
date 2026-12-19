import { bindSchema, createMemoryAdapter, createSchema, defineApp, defineNode, memoryViews, type KeptViews, type Principal } from "@graview/core";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { frameViewCheck } from "../../../guest/src/frame-check.js";
import { boundSaid } from "../../src/seat-headers.js";
import { drawnFrameViews, fileFrameViews, fileViews, FRAME_VIEW_HEADERS, followRemovals, hostApi, memoryFrameViews, SEAT_HEADERS, serveStore, type FrameViewDoor, type ServedStore } from "../../src/index.js";

/**
 * A FRAME VIEW PUSHED TO A SERVED APP (HQ
 * feature:f-frame-view-delivered-whole): `POST /api/apps/{app}/views`, the
 * route Graview Cloud answers too. Who may add a view is who may hide and
 * delete one; the size is capped and the check is run whole here, whatever
 * the client checked; and the manifest's name decides what is replaced.
 */
const home = defineNode("house", { fields: z.object({ label: z.string() }), plural: "Houses" });
const schema = createSchema([home]);
const { defineMutation } = bindSchema(schema);
const add = defineMutation("add-house", { creates: ["house"], input: z.object({ label: z.string() }), apply: (ctx, args) => void ctx.addNode({ id: ctx.freshId(args.label, "house"), kind: "house", label: args.label } as never) });
const app = defineApp({ name: "homes", schema, mutations: [add], policy: { roles: ["owner", "guest"], grants: [{ roles: ["owner"], mutations: "*" }], sees: [{ roles: "*", kinds: "*" }] } as never, version: 1 });
const owner: Principal = { kind: "human", id: "ana", roles: ["owner"] };
const guest: Principal = { kind: "human", id: "ben", roles: ["guest"] };
const as = (seat: Principal) => ({ [SEAT_HEADERS.seat]: seat.id!, [SEAT_HEADERS.roles]: (seat.roles ?? []).join(",") });
const FRONT = { name: "front", attach: "home", cardinality: "many", bleed: "full" };
const PAGE = "<!doctype html><p>Front</p>";

let served: ServedStore<typeof schema> | undefined;
let dir: string | undefined;
afterEach(async () => {
  await served?.close({ grace: 10 });
  served = undefined;
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = undefined;
});

async function serve(door: Partial<FrameViewDoor> = {}, views: KeptViews = memoryViews(), more: { maxBodyBytes?: number; mayTidyViews?: () => { views: boolean; declared: boolean } } = {}) {
  const frames: FrameViewDoor = { store: memoryFrameViews(), check: (manifest, store, fonts) => frameViewCheck(manifest as never, store, fonts), ...door };
  served = await serveStore({ app, adapter: createMemoryAdapter(), trustSeatHeaders: true, host: "127.0.0.1", port: 0, views, ...more, hostApi: hostApi({ frameViews: frames }) });
  return frames;
}
async function push(seat: Principal | undefined, manifest: unknown, html: string | Uint8Array = PAGE, { query = "", headers = {} as Record<string, string>, to = "homes" } = {}) {
  const form = new FormData();
  form.set("html", new Blob([html as never], { type: "text/html" }), "front.html");
  form.set("manifest", typeof manifest === "string" ? manifest : JSON.stringify(manifest));
  const response = await fetch(`${served!.url}/api/apps/${encodeURIComponent(to)}/views${query}`, { method: "POST", headers: { ...(seat ? as(seat) : {}), ...headers }, body: form });
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
}

describe("a frame view pushed to a served app", () => {
  it("is kept under its manifest's name, and the same name again replaces it", async () => {
    const { store } = await serve();
    const first = await push(owner, FRONT);
    expect(first).toEqual({ status: 200, body: { ok: true, app: { id: "homes", name: "homes", url: expect.stringMatching(/^http:/) as string }, view: "front", replaced: false, bytes: PAGE.length, max: 2_097_152 } });
    const again = await push(owner, { ...FRONT, bleed: true }, "<p>Second</p>", { to: (first.body["app"] as { url: string }).url });
    expect(again.body).toMatchObject({ ok: true, replaced: true });
    expect(store.list().map((one) => one.manifest["bleed"])).toEqual([true]);
    expect(store.html("front")).toBe("<p>Second</p>");
  });

  it("is checked with its page, so what the page does is warned of as `graview view check` warns", async () => {
    const pages: (string | undefined)[] = [];
    await serve({ check: (_manifest, _store, _fonts, page) => (pages.push(page), { problems: [], warnings: [{ message: "The person confirms each act." }] }) });
    expect((await push(owner, FRONT)).body).toMatchObject({ ok: true, findings: [{ severity: "warning", message: "The person confirms each act." }] });
    expect(pages).toEqual([PAGE]);
  });

  it("is checked and not kept with ?check=1", async () => {
    const { store } = await serve();
    expect((await push(owner, FRONT, PAGE, { query: "?check=1" })).body).toMatchObject({ ok: true, replaced: false });
    expect(store.list()).toEqual([]);
  });

  it("is taken only from a seat that may tidy the app's views", async () => {
    const { store } = await serve();
    expect((await push(guest, FRONT)).status).toBe(403);
    expect((await push(undefined, FRONT)).status).toBe(403);
    // An owner's agent may; one bounded by a guest's sight may not.
    expect((await push(owner, FRONT, PAGE, { headers: { [SEAT_HEADERS.within]: boundSaid(guest as never) } })).status).toBe(403);
    expect(store.list()).toEqual([]);
    expect((await push(owner, FRONT)).status).toBe(200);
    // Nor where the host lets every seat tidy them.
    await served!.close({ grace: 10 });
    await serve({}, memoryViews(), { mayTidyViews: () => ({ views: true, declared: true }) });
    expect((await push(guest, FRONT)).status).toBe(200);
    expect((await push(owner, FRONT, PAGE, { headers: { [SEAT_HEADERS.within]: boundSaid(guest as never) } })).status).toBe(403);
  });

  it("is refused from another site's page, whose browser would carry its reader's cookies", async () => {
    const { store } = await serve();
    for (const headers of [{ "sec-fetch-site": "cross-site" }, { "sec-fetch-site": "same-site" }, { origin: "null" }] as Record<string, string>[]) {
      const request = new Request("http://localhost/api/apps/homes/views", { method: "POST", headers: { ...as(owner), ...headers }, body: new FormData() });
      expect((await served!.handle(request)).status).toBe(403);
    }
    expect(store.list()).toEqual([]);
  });

  it("is refused over the cap with the cap, and kept at it", async () => {
    const { store } = await serve({ max: 1000 });
    expect(await push(owner, FRONT, "x".repeat(1001))).toMatchObject({ status: 413, body: { error: "too_large", max: 1000 } });
    // So much more that the form is refused by what it says it weighs.
    expect(await push(owner, FRONT, "x".repeat(400_000))).toMatchObject({ status: 413, body: { max: 1000 } });
    expect(store.list()).toEqual([]);
    expect((await push(owner, FRONT, "x".repeat(1000))).status).toBe(200);
  });

  it("is refused by what it says it weighs before any of it is read, and told the cap by a server that reads no body so large", async () => {
    const { store } = await serve({ max: 1000 });
    let read = false;
    const body = new ReadableStream({ pull: (stream) => { read = true; stream.close(); } }, { highWaterMark: 0 });
    const said = await served!.handle(new Request("http://localhost/api/apps/homes/views", { method: "POST", headers: { ...as(owner), "content-type": "multipart/form-data; boundary=x", "content-length": "5000000" }, body, duplex: "half" } as RequestInit));
    expect([said.status, read]).toEqual([413, false]);
    await served!.close({ grace: 10 });
    await serve({ store, max: 1000 }, memoryViews(), { maxBodyBytes: 2000 });
    expect(await push(owner, FRONT, "x".repeat(3000))).toMatchObject({ status: 413, body: { error: "too_large", max: 1000 } });
    expect(store.list()).toEqual([]);
  });

  it("is checked whole against the app served, whatever the client checked", async () => {
    const { store } = await serve();
    const refused = await push(owner, { ...FRONT, attach: "castle", roles: ["pilot"] });
    expect(refused.status).toBe(422);
    expect((refused.body["findings"] as { message: string }[]).map((one) => one.message).join(" ")).toMatch(/castle[\s\S]*pilot/);
    for (const bad of ["{", "null", "5", { ...FRONT, name: "../../etc" }, { ...FRONT, reads: 5 }, { ...FRONT, name: { toString: 1 } }, { ...FRONT, attach: { toString: 1 }, cardinality: { toString: 1 }, flows: { toString: 1 }, heading: { toString: 1 } }]) expect((await push(owner, bad)).status, JSON.stringify(bad)).toSatisfy((status: number) => status >= 400 && status < 500);
    expect((await push(owner, FRONT, new Uint8Array([0xff, 0xfe, 0x00]))).status).toBe(400);
    expect((await push(owner, FRONT, "")).status).toBe(400);
    expect(store.list()).toEqual([]);
  });

  it("is kept in a folder beside the store, and never written outside it", async () => {
    dir = mkdtempSync(join(tmpdir(), "graview-frames-"));
    const folder = join(dir, "frame-views");
    await serve({ store: fileFrameViews(folder), check: () => ({ problems: [], warnings: [] }) });
    expect((await push(owner, FRONT, "<p>é</p>")).status).toBe(200);
    // Even where the check lent says nothing, a name that is no name is no file.
    expect((await push(owner, { ...FRONT, name: "../up" })).status).toBe(422);
    expect(readdirSync(dir)).toEqual(["frame-views"]);
    const read = fileFrameViews(folder);
    expect(read.list().map((one) => one.name)).toEqual(["front"]);
    expect(read.html("front")).toBe("<p>é</p>");
  });

  it("deleted from the place menu is restored or gone with its thirty days, and pushed again is back", async () => {
    let now = Date.parse("2026-12-19T00:00:00Z");
    const views = memoryViews({ now: () => now });
    const { store } = await serve({}, views);
    const step = followRemovals(store, views, () => now);
    await push(owner, FRONT);
    await views.remove("front", { title: "Front", kind: "house" });
    expect(store.list().map((one) => one.removed?.name)).toEqual(["front"]);
    expect((await push(owner, FRONT)).body).toMatchObject({ replaced: false });
    expect([views.current().removed, store.list().map((one) => one.removed)]).toEqual([[], [undefined]]);
    await views.remove("front");
    await views.restore("front");
    expect(step().map((one) => one.removed)).toEqual([undefined]);
    await views.remove("front");
    now += 31 * 86_400_000;
    expect(step()).toEqual([]);
  });

  it("deleted under graview serve and restored under graview preview, or the other way round, is the same view to both", async () => {
    dir = mkdtempSync(join(tmpdir(), "graview-frames-"));
    const [folder, file] = [join(dir, "frame-views"), join(dir, "views.json")];
    const lens = { name: "board", title: "Board", at: "2026-12-19T00:00:00Z", until: "2099-01-18T00:00:00Z", lens: { name: "board" } };
    const store = fileFrameViews(folder);
    store.put({ name: "front", manifest: FRONT, bytes: PAGE.length, at: "2026-12-19T00:00:00Z" }, PAGE);
    writeFileSync(file, JSON.stringify({ hidden: [], removed: [lens] }));
    const start = (lenses?: false) => {
      const views = fileViews(file, { may: { views: true, declared: true }, ...(lenses === false ? { lenses } : {}) });
      const frames = fileFrameViews(folder);
      return { views, frames, step: followRemovals(frames, views) };
    };
    await start().views.remove("front");
    const preview = start(false);
    expect(preview.step().map((one) => one.removed?.name)).toEqual(["front"]);
    await preview.views.restore("front");
    expect(start().step().map((one) => one.removed)).toEqual([undefined]);
    await start(false).views.remove("front");
    expect(start().step().map((one) => one.removed?.name)).toEqual(["front"]);
    // The lens deleted under serve is left as it was by a preview that follows none.
    expect((JSON.parse(readFileSync(file, "utf8")) as { removed: { name: string }[] }).removed.map((one) => one.name)).toContain("board");
  });

  it("is drawn only while the app has what it attaches to, and its page is sandboxed by its own answer", async () => {
    const door = await serve();
    await push(owner, { name: "houses", title: "Houses drawn", attach: "house", cardinality: "many" });
    expect(drawnFrameViews(door, door.store.list(), { schema: schema as never, policy: undefined }).length).toBe(1);
    const other = createSchema([defineNode("boat", { fields: z.object({ label: z.string() }) })]);
    expect(drawnFrameViews(door, door.store.list(), { schema: other as never, policy: undefined })).toEqual([]);
    expect(FRAME_VIEW_HEADERS["content-security-policy"]).toMatch(/^sandbox allow-scripts; default-src 'none'/);
    expect(FRAME_VIEW_HEADERS["content-security-policy"]).not.toContain("allow-same-origin");
  });
});
