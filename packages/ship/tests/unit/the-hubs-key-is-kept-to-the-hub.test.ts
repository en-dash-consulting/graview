import { mkdtempSync, realpathSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { askLocalHub, hubLockFile, localHub, provenHub } from "../../src/index.js";
import { DOOR_COOKIE, DOOR_KEY_PARAM, doorCookie, doorCookieValue, doorKey, doorLogin, fromThisApp, hubKey, hubProof } from "../../src/dev.js";

/*
 * THE HUB'S KEY IS KEPT TO THE HUB. An app's own server finds the local hub
 * by its lock and sends it the hub's key; a lock is not trusted on its word,
 * and the key goes only to a listener that has proved it already holds it.
 * The dev doors' cookie holds a value made from the door's key, and opens
 * the doors alone. Every test here runs under a temporary GRAVIEW_HOME.
 */

const KEY = "the-hubs-key-test-door-key-0123456789";
const scratch = realpathSync(mkdtempSync(join(tmpdir(), "graview-hub-key-test-")));
const home = join(scratch, "home");
const before = { home: process.env["GRAVIEW_HOME"], key: process.env["GRAVIEW_DOOR_KEY"] };

beforeAll(() => {
  process.env["GRAVIEW_HOME"] = home;
  process.env["GRAVIEW_DOOR_KEY"] = KEY;
  mkdirSync(home, { recursive: true });
});

afterEach(() => {
  vi.restoreAllMocks();
});

afterAll(() => {
  if (before.home === undefined) delete process.env["GRAVIEW_HOME"];
  else process.env["GRAVIEW_HOME"] = before.home;
  if (before.key === undefined) delete process.env["GRAVIEW_DOOR_KEY"];
  else process.env["GRAVIEW_DOOR_KEY"] = before.key;
  rmSync(scratch, { recursive: true, force: true });
});

/** A listener on loopback that records every request it is sent, answering each with `answer`. */
async function listener(answer: (req: IncomingMessage) => { status: number; body: unknown }): Promise<{ url: string; seen: { url: string; authorization?: string; cookie?: string }[]; server: Server }> {
  const seen: { url: string; authorization?: string; cookie?: string }[] = [];
  const server = createServer((req, res) => {
    seen.push({ url: req.url ?? "/", ...(req.headers.authorization ? { authorization: req.headers.authorization } : {}), ...(req.headers.cookie ? { cookie: req.headers.cookie } : {}) });
    req.resume();
    req.on("end", () => {
      const { status, body } = answer(req);
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", () => done()));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, seen, server };
}

const close = (server: Server) => new Promise<void>((done) => server.close(() => done()));
const lockAt = (url: string, pid: number) => writeFileSync(hubLockFile(home), JSON.stringify({ command: "hub", pid, url, since: new Date().toISOString() }));

describe("a lock is checked before it is trusted", () => {
  it("a lock whose process this user may not signal is not the hub", () => {
    lockAt("http://127.0.0.1:4977", 424242);
    vi.spyOn(process, "kill").mockImplementation(() => {
      throw Object.assign(new Error("operation not permitted"), { code: "EPERM" });
    });
    expect(localHub(home)).toBeNull();
  });

  it("a lock whose process is gone is not the hub, and one of this user's is", () => {
    lockAt("http://127.0.0.1:4977", 424242);
    vi.spyOn(process, "kill").mockImplementation(() => {
      throw Object.assign(new Error("no such process"), { code: "ESRCH" });
    });
    expect(localHub(home)).toBeNull();
    vi.restoreAllMocks();
    lockAt("http://127.0.0.1:4977", process.pid);
    expect(localHub(home)).toEqual({ url: "http://127.0.0.1:4977", pid: process.pid });
  });

  it("a lock that names a pid that is not a process is not the hub", () => {
    lockAt("http://127.0.0.1:4977", 0);
    expect(localHub(home)).toBeNull();
  });
});

describe("the hub's key goes only to a listener that has proved it holds it", () => {
  it("a listener at the lock's address that cannot answer the challenge is never sent a credential", async () => {
    const unproven = await listener(() => ({ status: 200, body: { ok: true, proof: "a-guess" } }));
    try {
      lockAt(unproven.url, process.pid);
      expect(await askLocalHub("GET", "/hub/apps?path=/somewhere", undefined, { home })).toBeNull();
      expect(await askLocalHub("POST", "/hub/apps", { path: "/somewhere", holder: { command: "serve", url: "http://127.0.0.1:1", key: "a-run-key-0123456789", pid: 1 } }, { home })).toBeNull();
      expect(unproven.seen.length).toBe(2);
      for (const one of unproven.seen) {
        expect(one.url).toMatch(/^\/hub\/health\?nonce=[\w-]{16,}$/);
        expect(one.authorization).toBeUndefined();
        expect(one.cookie).toBeUndefined();
      }
    } finally {
      await close(unproven.server);
    }
  });

  it("a proof for another nonce, or for another port, is not the hub's", async () => {
    const misdirected = await listener(() => ({ status: 200, body: { proof: hubProof("a-nonce-somebody-else-chose-0123", 4977, hubKey()) } }));
    try {
      expect(await provenHub(misdirected.url)).toBe(false);
      const port = Number(new URL(misdirected.url).port);
      const elsewhere = await listener((req) => ({ status: 200, body: { proof: hubProof(new URL(req.url ?? "/", "http://hub.invalid").searchParams.get("nonce") ?? "", port + 1, hubKey()) } }));
      try {
        expect(await provenHub(elsewhere.url)).toBe(false);
      } finally {
        await close(elsewhere.server);
      }
      lockAt(misdirected.url, process.pid);
      expect(await askLocalHub("GET", "/hub/apps", undefined, { home })).toBeNull();
      expect(misdirected.seen.every((one) => one.authorization === undefined)).toBe(true);
    } finally {
      await close(misdirected.server);
    }
  });

  it("a hub that proves itself is sent the hub's key, never the door's", async () => {
    const hub = await listener((req) => {
      const nonce = new URL(req.url ?? "/", "http://hub.invalid").searchParams.get("nonce");
      return nonce !== null ? { status: 200, body: { proof: hubProof(nonce, Number(req.socket.localPort), hubKey()) } } : { status: 200, body: { registered: true } };
    });
    try {
      lockAt(hub.url, process.pid);
      const answered = await askLocalHub("GET", "/hub/apps?path=/somewhere", undefined, { home });
      expect(answered).toEqual({ status: 200, body: { registered: true } });
      expect(hub.seen.map((one) => one.authorization)).toEqual([undefined, `Bearer ${hubKey()}`]);
      expect(hubKey()).not.toBe(doorKey());
    } finally {
      await close(hub.server);
    }
  });
});

describe("the door's cookie is made from the key, never the key", () => {
  const page = (cookie: string) => ({ method: "GET", headers: { host: "localhost:5173", cookie } }) as unknown as IncomingMessage;

  it("the cookie a page is given holds a value made from the key, and still lets the page in", () => {
    expect(doorCookieValue()).not.toBe(doorKey());
    expect(doorCookie()).toBe(`${DOOR_COOKIE}=${doorCookieValue()}`);
    expect(fromThisApp(page(doorCookie()))).toBe(true);
    // The key itself in the cookie is not what the doors take.
    expect(fromThisApp(page(`${DOOR_COOKIE}=${doorKey()}`))).toBe(false);
    // Nor does the door's cookie hold the hub's key.
    expect(doorCookieValue()).not.toBe(hubKey());
  });

  it("the trade at the printed address writes the value made from the key", () => {
    const headers: Record<string, string> = {};
    const res = { statusCode: 0, setHeader: (name: string, value: string) => (headers[name] = value), end: () => {} };
    doorLogin({ method: "GET", url: `/?${DOOR_KEY_PARAM}=${KEY}`, headers: { host: "localhost:5173" } } as unknown as IncomingMessage, res as never, () => {
      throw new Error("the trade passed the request on");
    });
    expect(res.statusCode).toBe(303);
    expect(headers["set-cookie"]).toContain(`${DOOR_COOKIE}=${doorCookieValue()};`);
    expect(headers["set-cookie"]).not.toContain(KEY);
  });
});
