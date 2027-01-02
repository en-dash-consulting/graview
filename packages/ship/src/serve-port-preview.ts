import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createMemoryAdapter, Store, type AnySchema, type GraviewApp, type Principal } from "@graview/core";
import { compileDocument } from "@graview/core/check";
import { sayFindings, serializeCompiled } from "@graview/core/compiled";
import { openPortStore, sqlitePort, type PortStore } from "@graview/core/storage";
import { arrangedLists } from "@graview/core/storage/arranged";
import { uniqueWithin } from "@graview/core/storage/unique-within";
import { portWindows } from "@graview/core/storage/windows";
import type { AppLimitsTier } from "@graview/core/limits";
import { seatFromHeaders, SEAT_HEADERS } from "./handler.js";
import { LIVE_PATH, type LiveConnection, type LiveSocket } from "./live.js";
import { serverBatchIds } from "./live/batches.js";
import { portLiveProtocol, type PortLiveProtocol, type PortPeer } from "./live/port-protocol.js";
import { keyedAddress, linkSeatHanded, LOOPBACK, previewPrincipal } from "./serve-preview.js";
import type { LinkSeat } from "@graview/core/rooms";
import { serveStore, type ServedStore } from "./serve.js";
import type { GraphSnapshot } from "./snapshot.js";

/*
 * `graview preview --port-store` — AN APP SERVED THROUGH ITS STORAGE PORT,
 * ON WINDOWS (Graview HQ feature:f-page-opens-on-windows, piece 7). The
 * app is kept in SQLite (`sqlitePort`, in memory or in a file) and opened
 * as a `PortStore`, which never holds it whole; a page reaches it over the
 * live socket on windows (`portLiveProtocol`), and is served only the
 * windows it opens, each judged for its seat. So a person can open a very
 * large app on this machine, and a harness can drive it, as Graview Cloud
 * serves one through its port.
 *
 * The store's routes that answer a page the whole app (`/graview/state`,
 * `/since`, a poll) are not served here: a page on windows asks for none.
 * The page is the preview's own, handed the document and told to open on
 * windows (`windowed`), behind the same door as `graview preview`: loopback,
 * this run's key, and its own origin.
 */

export interface PortPreviewOptions {
  /** The declaration document, as read from its file. Or `code`. */
  readonly document?: unknown;
  /** An app declared in code, and its module bundled for the page, as `graview preview` takes one. */
  readonly code?: { readonly app: GraviewApp<AnySchema>; readonly bundle: string };
  /** The graph a first open starts from, when the port holds nothing yet. */
  readonly seed?: GraphSnapshot;
  /** The built page's directory. */
  readonly page: string;
  /** The SQLite file the app is kept in; in memory, gone when the preview stops, unless said. */
  readonly sqlite?: string;
  readonly port?: number;
  readonly host?: string;
  /** Who the page sits as: the app's author, holding every role, unless said. */
  readonly principal?: Principal;
  /** Believe the page's seat on a host other machines reach (`--trust-seat-headers`). */
  readonly trustSeatHeaders?: boolean;
  /** The seats a person who opens the app's link is served as, handed to the page (`PreviewOptions.linkSeat`). */
  readonly linkSeat?: LinkSeat;
  /** This run's key: no request but health is answered without it. */
  readonly key?: string;
  /** The app's tier, over the store's own limits: what windows are held to. */
  readonly limits?: AppLimitsTier;
}

export interface PortPreview {
  readonly app: GraviewApp<AnySchema>;
  readonly store: PortStore<AnySchema>;
  readonly protocol: PortLiveProtocol<AnySchema>;
  readonly served: ServedStore<AnySchema>;
  readonly url: string;
  readonly address: string;
  readonly key?: string;
  readonly principal: Principal;
  /** Where the app is kept, in words. */
  readonly where: string;
  close(): Promise<void>;
}

const TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
};

/** What the store's whole-app routes answer here. */
const ON_WINDOWS = "This app is served on windows (graview preview --port-store): a page opens it over the live socket, a window at a time, and nothing answers it whole.";

/** Fills an empty port from a seed: its records and links as the first change in its log, made by the host. */
function seeded(store: PortStore<AnySchema>, app: GraviewApp<AnySchema>, seed: GraphSnapshot): void {
  const memory = new Store<AnySchema>({ schema: app.schema, ...(app.mutations ? { mutations: app.mutations as never } : {}), ...(app.policy ? { policy: app.policy as never } : {}), batchIds: serverBatchIds() });
  const made = memory.applyPrimitives([...seed.nodes.map((node) => ({ op: "add-node" as const, node })), ...seed.edges.map((edge) => ({ op: "add-edge" as const, edge }))] as never, { author: { kind: "system" }, intent: "Seed" });
  store.commitOps(made.ops);
}

export async function servePortPreview(options: PortPreviewOptions): Promise<PortPreview> {
  const host = options.host ?? "127.0.0.1";
  if (!LOOPBACK.has(host) && options.trustSeatHeaders !== true) {
    throw new Error(`refusing to listen on ${host} while believing seat headers: anyone who can reach it could claim any seat. Preview on 127.0.0.1 (the default), or say the network in front of it is trusted (trustSeatHeaders, --trust-seat-headers).`);
  }
  const index = join(options.page, "index.html");
  if (!existsSync(index)) throw new Error(`The preview page is not at ${options.page}: build the framework (pnpm build) or reinstall graview.`);
  const code = options.code;
  if ((code === undefined) === (options.document === undefined)) throw new Error("A preview is of a declaration document or of an app in code: hand it one of them.");
  const compiled = code ? undefined : compileDocument(options.document);
  if (compiled && !compiled.ok) throw new Error(`The document does not compile:\n${sayFindings(compiled.findings)}`);
  const app = code ? code.app : (compiled!.app as GraviewApp<AnySchema>);
  const principal = options.principal ?? previewPrincipal(code ? code.app : options.document);

  const database = new DatabaseSync(options.sqlite ?? ":memory:");
  // Every part a store is handed apart: a preview serves whatever the app declares.
  const open = () => openPortStore<AnySchema>({ port: sqlitePort({ database }), app: app as never, parts: [arrangedLists, uniqueWithin], batchIds: serverBatchIds(), ...(options.limits ? { limits: options.limits as never } : {}) });
  const store = open();
  if (store.head === 0 && options.seed && options.seed.nodes.length > 0) {
    seeded(store, app, options.seed);
  }
  const protocol = portLiveProtocol({ store, ...(options.limits ? { limits: options.limits } : {}), onError: (error) => console.error(error) });
  // Every clock-held sight turned on a timer, as a host calls it.
  const clock = setInterval(() => {
    try {
      portWindows(store).followClock();
    } catch (error) {
      console.error(error);
    }
  }, 30_000);
  clock.unref?.();

  /*
   * THE SOCKET'S SEAT, from its upgrade: a page cannot set a header on a
   * WebSocket, so on loopback it names its seat in the address, under the
   * seat headers' names, as `graview preview` reads it. Fixed for the
   * socket's life: nothing a message says names a seat.
   */
  const seatOf = (request: Request): Principal => {
    // A seat the request's headers name is read from them alone; else the address's, whole, and only where it names a seat: the preview's own otherwise.
    if (request.headers.has(SEAT_HEADERS.seat)) return seatFromHeaders(request);
    const query = new URL(request.url, "http://localhost").searchParams;
    if (query.get(SEAT_HEADERS.seat) === null) return principal;
    const headers = new Headers();
    for (const name of Object.values(SEAT_HEADERS)) {
      const value = query.get(name);
      if (value !== null) headers.set(name, value);
    }
    return seatFromHeaders(new Request(request.url, { headers }));
  };
  const peers = new Set<PortPeer>();
  const live = (request: Request, socket: LiveSocket): LiveConnection => {
    const peer: PortPeer = { ...protocol.open(seatOf(request), "web"), send: (text) => socket.send(text), close: (code, reason) => socket.close?.(code, reason) };
    peers.add(peer);
    // One message at a time, in the order they came.
    let answering = Promise.resolve();
    return {
      receive: (text) => {
        answering = answering.then(() => protocol.receive(peer, text)).then(
          () => undefined,
          (error: unknown) => console.error(error),
        );
      },
      close: () => {
        peers.delete(peer);
        protocol.gone(peer);
      },
    };
  };

  const root = resolve(options.page);
  const json = (status: number, body: unknown): Response => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
  const link = linkSeatHanded(options);
  const handed = JSON.stringify(code ? { module: "/graview/app.js", principal, windowed: { path: LIVE_PATH }, ...link } : { document: options.document, compiled: serializeCompiled(compiled!), principal, windowed: { path: LIVE_PATH }, ...link });
  const answer = (request: Request): Response | undefined => {
    const url = new URL(request.url);
    let path: string;
    try {
      path = decodeURIComponent(url.pathname);
    } catch {
      return json(400, { error: "That address does not read." });
    }
    if (path === "/graview/health") return json(200, { ok: true, windowed: true });
    if (request.method !== "GET" && request.method !== "HEAD") return json(405, { error: ON_WINDOWS, reason: "invalid" });
    if (path === "/graview/document") return new Response(handed, { headers: { "content-type": "application/json", "cache-control": "no-store" } });
    if (code && path === "/graview/app.js") return new Response(code.bundle, { headers: { "content-type": TYPES[".js"]!, "cache-control": "no-store" } });
    // Nothing of the store answers the app whole: no state, no log, no poll.
    if (path.startsWith("/graview/") || path.startsWith("/api/")) return json(404, { error: ON_WINDOWS, reason: "invalid" });
    const file = normalize(join(root, path));
    const served = file.startsWith(root + sep) && extname(file) !== "" && existsSync(file) && statSync(file).isFile() ? file : index;
    return new Response(readFileSync(served), { headers: { "content-type": TYPES[extname(served)] ?? "application/octet-stream", "cache-control": served === index ? "no-store" : "max-age=31536000, immutable" } });
  };

  const served = await serveStore<AnySchema>({
    app: app as never,
    // The store's own routes are never reached: every request is answered above, and the live wire by the port's protocol.
    adapter: createMemoryAdapter() as never,
    port: options.port ?? 0,
    host,
    trustSeatHeaders: true,
    ownOrigin: true,
    where: options.sqlite ?? "memory (gone when the preview stops)",
    answer,
    live,
    ...(options.key !== undefined ? { key: options.key } : {}),
  });
  const url = `http://${host === "::1" ? "[::1]" : host === "0.0.0.0" ? "localhost" : host}:${served.port}`;
  return {
    app,
    store,
    protocol,
    served,
    url,
    address: keyedAddress(`${url}/`, options.key),
    ...(options.key !== undefined ? { key: options.key } : {}),
    principal,
    where: options.sqlite ?? "memory, gone when the preview stops",
    close: async () => {
      clearInterval(clock);
      protocol.close();
      await served.close();
      try {
        database.close();
      } catch {
        // Closed already.
      }
    },
  };
}
