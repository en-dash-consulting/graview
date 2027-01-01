import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { request as httpRequest } from "node:http";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openWindowed, type LiveSocketLike, type WindowHandle } from "../../src/index.js";
import { SERVE_KEY } from "../../src/seat-headers.js";
import { servePortPreview, type PortPreview } from "../../src/serve-port-preview.js";

/*
 * A PREVIEW THROUGH THE STORAGE PORT SERVES A PAGE ON WINDOWS (Graview HQ
 * feature:f-page-opens-on-windows, piece 7): `graview preview --port-store`
 * keeps the app in SQLite, opens it as a `PortStore` from its seed, and
 * serves the live socket on windows behind the preview's own door. A page
 * (`openWindowed`, here over Node's own WebSocket) opens a list, acts, and
 * is told; nothing answers the app whole.
 */
const ORG = JSON.parse(readFileSync(new URL("../../../core/tests/document/fixtures/org.gdd.json", import.meta.url), "utf8")) as { name: string };
const ORG_SEED = JSON.parse(readFileSync(new URL("../../../core/tests/document/fixtures/org.seed.json", import.meta.url), "utf8")) as { nodes: { kind: string }[] };
const KEY = "a-port-preview-key-for-one-run-0123456789abcdef";
const PEOPLE = ORG_SEED.nodes.filter((node) => node.kind === "person").length;

let page: string;
let preview: PortPreview;
beforeAll(async () => {
  page = mkdtempSync(join(tmpdir(), "graview-port-preview-"));
  writeFileSync(join(page, "index.html"), "<!doctype html><title>the page</title>");
  preview = await servePortPreview({ document: ORG, seed: ORG_SEED as never, page, key: KEY });
});
afterAll(async () => {
  await preview?.close();
  rmSync(page, { recursive: true, force: true });
});

/** Node's WebSocket, with this run's key and its own origin. */
const nodeSocket = (url: string): LiveSocketLike => {
  const Socket = (globalThis as unknown as { WebSocket: new (url: string, init?: unknown) => LiveSocketLike }).WebSocket;
  return new Socket(url, { headers: { origin: preview.url } });
};
async function until(ready: () => boolean, most = 10_000): Promise<void> {
  const began = Date.now();
  while (!ready()) {
    if (Date.now() - began > most) throw new Error("It never settled.");
    await new Promise((done) => setTimeout(done, 10));
  }
}
const answered = (handle: WindowHandle) => () => !handle.state().loading;

describe("a preview through the storage port", () => {
  it("opens the app from its seed, kept through the port, and answers nothing of it whole", async () => {
    expect(preview.store.countSeen(preview.principal, "person")).toMatchObject({ count: PEOPLE, exact: true });
    const headers = { [SERVE_KEY.header]: KEY };
    const document = await fetch(`${preview.url}/graview/document`, { headers });
    expect(document.status).toBe(200);
    expect(await document.json()).toMatchObject({ windowed: { path: "/graview/live" }, principal: { id: preview.principal.id } });
    for (const path of ["/graview/state", "/graview/since?seq=0", "/graview/log"]) {
      const whole = await fetch(`${preview.url}${path}`, { headers });
      expect(whole.status).toBe(404);
      expect(await whole.json()).toMatchObject({ error: expect.stringMatching(/served on windows/) });
    }
    // Without the run's key, nothing but health.
    expect((await fetch(`${preview.url}/graview/document`)).status).toBe(401);
    expect((await fetch(`${preview.url}/graview/health`)).status).toBe(200);
  });

  it("serves a page on windows over its live socket: a list, an act, and the change told before its ack", async () => {
    const page = openWindowed({ url: preview.url, key: KEY, socket: nodeSocket, principal: preview.principal });
    try {
      const people = page.open({ window: "list", kind: "person", limit: 10 });
      await until(answered(people));
      expect(people.state().count).toMatchObject({ count: PEOPLE, exact: true });
      expect(people.state().items).toHaveLength(Math.min(10, PEOPLE));
      const all = page.open({ window: "list", kind: "person", limit: 200 });
      await until(answered(all));
      let seenFirst = false;
      const told = all.subscribe(() => {
        if (all.state().items.some((node) => (node as { name?: string }).name === "Ada Lovelace")) seenFirst = true;
      });
      const acked = await page.send([{ name: "add-person", args: { name: "Ada Lovelace", role: "Analyst" } }]);
      // The window was told of the change before the ack came.
      expect(seenFirst).toBe(true);
      told();
      expect(acked.made).toHaveLength(1);
      expect(acked.batch).toMatch(/^served:named:/);
      expect(page.record(acked.made[0]!)).toMatchObject({ name: "Ada Lovelace" });
      // And what the page held stays in no store but the port's.
      expect(preview.store.countSeen(preview.principal, "person").count).toBe(PEOPLE + 1);
    } finally {
      page.close();
    }
  });

  it("refuses a socket from another site's page", async () => {
    // The upgrade itself, asked with the right key: switched for the preview's own page, refused for another site's.
    const address = new URL(preview.url);
    const upgrade = (origin?: string) =>
      new Promise<number | undefined>((done, failed) => {
        const asked = httpRequest({
          host: address.hostname,
          port: address.port,
          path: `/graview/live?${new URLSearchParams({ [SERVE_KEY.param]: KEY })}`,
          headers: { connection: "Upgrade", upgrade: "websocket", "sec-websocket-version": "13", "sec-websocket-key": "dGhlIHNhbXBsZSBub25jZQ==", ...(origin ? { origin } : {}) },
        });
        asked.on("upgrade", (_response, socket) => (socket.destroy(), done(101)));
        asked.on("response", (response) => (response.resume(), done(response.statusCode)));
        asked.on("error", failed);
        asked.end();
      });
    expect(await upgrade(address.origin)).toBe(101);
    expect(await upgrade("https://elsewhere.example")).toBe(403);
  });
});
