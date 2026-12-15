import { createHmac, randomBytes } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { homedir } from "node:os";
import { dirname, extname, resolve, sep } from "node:path";
import { createMemoryAdapter, unseatedSnapshot, type AnySchema, type GraviewApp, type Principal, type Store } from "@graview/core";
import { readSnapshot } from "@graview/core/snapshot";
import { cookieOf, HUB_KEY_PARAM, hubKey, hubKeyFile, hubProof, loopbackHost, sameKey, sameOrigin, tradeKey } from "@graview/ship/dev";
import {
  bundleAppForPage,
  createFileAdapter,
  HUB_HEALTH_PATH,
  HUB_LINKED_PATH,
  linkedQuestionOf,
  heldBy,
  holdStore,
  keyedAddress,
  servePreview,
  type GraphSnapshot,
  type LocalHubHolder,
  type Preview,
  type SplashPageRenderer,
  type StoreHold,
  type StoreHolder,
} from "@graview/ship";
import { createToolRuntime, mcpFetchHandler, type McpTool, type McpToolResult } from "@graview/tools";
import { instructionsFor, openHost, settledAdapter, type Host } from "@graview/tools/cli";
import { parseAddress, type AppAddress } from "./address.js";
import { currentCheckout, currentOf, hubPathOf, listApps, type ListedApp } from "./apps.js";
import { stateOf, storeOf } from "./checkout.js";
import { hubFiles } from "./home.js";
import { registerFolder, unregister, useFolder } from "./register.js";
import { addressOfPath, readRegistry, realOf, type Registry } from "./registry.js";
import { describeUniverse } from "./runtime/describe.js";
import { folderAsked, lookAtFolder, scanForApps } from "./scan.js";
import { findEverywhere, findEverywhereStream } from "./runtime/find.js";
import { appCloud } from "./runtime/cloud.js";
import { answerInApp } from "./runtime/in-app.js";
import { route as routeSaid } from "./runtime/route.js";
import { universeTools } from "./runtime/tools.js";
import { graverseTools } from "./runtime/graverse-tools.js";
import { actInApp } from "./runtime/far.js";
import { universeLinkedRecords } from "./runtime/linked.js";
import { isRefused, type FarWrite, type FarWritten, type Refused, type UniverseLimits, type UniverseSeat } from "./runtime/types.js";
import { hubPerson, LocalUniverseHost, seatInApp, type AnswersAt } from "./universe.js";
import { appPlacesFor } from "./places.js";
import { personalLinkRefusal } from "@graview/core/check";

/** The store's refusal of a link from the app at `path` to one personal to this machine, as the registry says, where it is shared. */
function linkRefusalAt(path: string, registry: string): { readonly refusesLinkTo?: NonNullable<ReturnType<typeof personalLinkRefusal>> } {
  const places = appPlacesFor(path, registry);
  const refuses = places ? personalLinkRefusal(places) : undefined;
  return refuses ? { refusesLinkTo: refuses } : {};
}

/*
 * THE LOCAL HUB'S SERVER (FR-242). One process, on 127.0.0.1 only, that
 * answers only this machine's user: every request carries the hub's own
 * key (`hubKey`, made from the one kept in Graview's folder and written
 * beside it as `hub-key`), as a bearer token from a program, or the cookie a
 * page is given for opening the address `graview hub start` printed. The
 * hub's key is kept to the hub: a dev door's key or cookie does not open it. It opens each registered app at `/@<space>/<app>/`, through the
 * app's own `serve` or `preview` when one holds its store, or by serving the
 * current checkout itself when nobody does; it never opens a store another
 * process holds. And it gives an agent each app's own tools at
 * `/@<space>/<app>/mcp`, acting under that app's own rules and sight.
 */

export interface HubOptions {
  /** Graview's folder: `~/.graview`, or `GRAVIEW_HOME`. */
  readonly home?: string;
  /** 0 for any free port. */
  readonly port?: number;
  /** The page `graview preview` serves, which the hub serves an app with when nobody else does. */
  readonly preview?: { readonly page: string; readonly splash?: Parameters<typeof servePreview>[0]["splash"]; readonly splashPage?: SplashPageRenderer };
  /** The Graverse page, built (`graview` carries it in `dist/graverse/`): the hub serves it at `/`. Without it, `/` lists the apps plainly. */
  readonly graverse?: string;
  /** Where the hub says what it did. */
  readonly say?: (line: string) => void;
  /** The universe's limits other than the local ones: a test's short deadline. */
  readonly universeLimits?: Partial<UniverseLimits>;
}

/** The page the hub serves an app with when no server of its own holds it: `graview preview`'s, which the `graview` tool carries. */
export type HubPreview = NonNullable<HubOptions["preview"]>;

export interface RunningHub {
  readonly url: string;
  readonly port: number;
  /** The hub this one replaced, when its process had gone without letting go. */
  readonly tookOverFrom?: StoreHolder;
  close(): Promise<void>;
}

/** Where an app answers now: its holder's server, or the one the hub started. */
interface Opened {
  readonly url: string;
  readonly key?: string;
  readonly command: "serve" | "preview" | "hub";
  readonly app: GraviewApp<AnySchema>;
}

const LOCKED = "This hub answers only this machine's user: open the address graview hub start printed (it carries the key), or send the key kept in Graview's folder (hub-key) as Authorization: Bearer.";
const MAX_BODY = 64 * 1024;

/** Whether two addresses are one server on this machine: `localhost` and 127.0.0.1 are one host here, at one port. */
function sameServer(a: string, b: string): boolean {
  try {
    const [one, two] = [new URL(a), new URL(b)];
    const host = (url: URL) => (url.hostname === "localhost" ? "127.0.0.1" : url.hostname);
    return one.protocol === two.protocol && one.port === two.port && host(one) === host(two);
  } catch {
    return a === b;
  }
}

const escapeHtml = (text: string): string => text.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

function send(res: ServerResponse, status: number, body: unknown): void {
  const text = JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json", "cache-control": "no-store", "content-length": Buffer.byteLength(text) });
  res.end(text);
}

function sendHtml(res: ServerResponse, status: number, title: string, body: string): void {
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title>
<style>:root{color-scheme:light dark}body{font:16px/1.5 system-ui,sans-serif;margin:0 auto;max-width:44rem;padding:1.5rem 1rem}code{font:14px ui-monospace,monospace}li{margin:.5rem 0}.said{opacity:.75}</style></head><body>${body}</body></html>`;
  res.writeHead(status, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "content-length": Buffer.byteLength(html) });
  res.end(html);
}

/** Whether a request is a browser's for a page, rather than a program's for JSON. */
function wantsPage(req: IncomingMessage): boolean {
  const accept = req.headers.accept ?? "";
  return accept.includes("text/html") && !accept.includes("application/json");
}

function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  return new Promise((done, fail) => {
    let text = "";
    req.on("data", (chunk: Buffer) => {
      text += chunk.toString();
      if (text.length > MAX_BODY) {
        fail(new Error("That request is too large for the hub."));
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        const parsed = text === "" ? {} : (JSON.parse(text) as unknown);
        done(typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {});
      } catch {
        fail(new Error("The body was not JSON."));
      }
    });
    req.on("error", fail);
  });
}

/** A Node request as a fetch Request, its body read (bounded). */
async function requestOf(req: IncomingMessage, url: string): Promise<Request> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > 4 * 1024 * 1024) throw new Error("That request is too large for the hub.");
    chunks.push(chunk);
  }
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) if (typeof value === "string") headers.set(name, value);
  const method = req.method ?? "GET";
  return new Request(url, { method, headers, ...(method === "GET" || method === "HEAD" ? {} : { body: Buffer.concat(chunks) }) });
}

const PAGE_TYPES: Readonly<Record<string, string>> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".svg": "image/svg+xml" };

/** One file of the Graverse page, from its folder and never outside it. */
function servePage(folder: string, name: string): { readonly body: Buffer; readonly type: string } | null {
  const root = resolve(folder);
  const file = resolve(root, name);
  if (!file.startsWith(`${root}${sep}`) || !PAGE_TYPES[extname(file)]) return null;
  try {
    if (!existsSync(file) || !statSync(file).isFile()) return null;
    return { body: readFileSync(file), type: PAGE_TYPES[extname(file)]! };
  } catch {
    return null;
  }
}

/** The person every app is opened for, and the seat they hold in one app. */
function personIn(registry: Registry, address: AppAddress, app: GraviewApp<AnySchema>): Principal {
  return seatInApp(registry, registry.apps[address], app);
}

/** The agent an MCP call comes from, acting for the person, judged as both. */
function agentIn(person: Principal): Principal {
  return { kind: "agent", id: "hub-agent", name: "An agent through the local hub", ...(person.roles ? { roles: person.roles } : {}), onBehalfOf: person };
}

/** Starts the hub on 127.0.0.1, holding its lock, or says who already runs one. */
export async function startHub(options: HubOptions = {}): Promise<RunningHub | { readonly heldBy: StoreHolder }> {
  const files = hubFiles(options.home);
  const say = options.say ?? (() => {});
  // The hub always runs as this user: a lock whose process is not one of this user's is stale, and taken over.
  const lock = holdStore(files.lock, "hub", { ownProcessesOnly: true });
  if ("heldBy" in lock) return { heldBy: lock.heldBy };
  const key = hubKey();
  /*
   * The page's cookie holds a value made from the key and this run's own
   * nonce, never the key, and lasts the browser's session: it is good for
   * this hub process alone and dies with it. A browser sends a host's
   * cookies to every port of it, so other servers on this machine may see
   * it; naming it for the hub's port only keeps two hubs' cookies apart.
   */
  const run = randomBytes(32).toString("base64url");
  const cookieValue = createHmac("sha256", key).update(`graview-hub-cookie:${run}`).digest("base64url");
  let cookieName = "graview_hub";
  let listeningPort = 0;
  /** Opens in flight, by address: a second request for an app being opened waits for the first. */
  const opening = new Map<AppAddress, Promise<Opened | { readonly refused: string; readonly status: number }>>();

  /** What each app's own server told the hub, by checkout: kept in memory only, never written. */
  const told = new Map<string, LocalHubHolder>();
  /** The servers the hub started for apps nobody else held, by address. */
  const own = new Map<AppAddress, { readonly preview: Preview; readonly hold?: StoreHold; readonly path: string }>();
  /** Agents' stores, opened through each app's server, by address and where it answers. */
  const hosts = new Map<string, Promise<Host<AnySchema>>>();
  let hubUrl = "";

  /** Opens an app once at a time: the hub's own hold on it is never asked for twice. */
  function open(address: AppAddress): Promise<Opened | { readonly refused: string; readonly status: number }> {
    const pending = opening.get(address);
    if (pending) return pending;
    const next = openNow(address).finally(() => opening.delete(address));
    opening.set(address, next);
    return next;
  }

  /** Lets go of the agents' stores opened through an app's server, when it moves or goes. */
  function forgetHosts(address: AppAddress, keep?: string): void {
    for (const [at, host] of hosts) {
      if (at.startsWith(`${address} `) && at !== keep) {
        hosts.delete(at);
        void host.then((one) => one.close(), () => {});
      }
    }
  }

  /** Opens an app: through the server that holds its store, or by serving it here when nobody does. */
  async function openNow(address: AppAddress): Promise<Opened | { readonly refused: string; readonly status: number }> {
    const registry = readRegistry(files.registry);
    const registered = registry.apps[address];
    if (!registered) return { refused: `${address} is not registered with this hub. Register it with graview hub add <folder>, or from its page's menu.`, status: 404 };
    const current = currentOf(registered);
    const store = storeOf(current);
    const holder = heldBy(store.holdFile);
    const mine = own.get(address);
    /** The hub's own hold on a store it opened, as against anybody else's (a test's serve shares its pid). */
    const ours = holder !== null && holder.command === "hub" && holder.pid === process.pid;
    if (mine && mine.path !== current.path) {
      // Another checkout was made current (`graview hub use`): the one the hub opened before is let go.
      own.delete(address);
      forgetHosts(address);
      await mine.preview.close();
      mine.hold?.release();
      return openNow(address);
    }
    if (mine && (holder === null || ours)) return { url: mine.preview.url, ...(mine.preview.key !== undefined ? { key: mine.preview.key } : {}), command: "hub", app: mine.preview.app };
    if (holder && !ours) {
      const said = told.get(current.path);
      if (said && said.pid === holder.pid && said.command === holder.command && (holder.url === undefined || sameServer(holder.url, said.url))) {
        const checkout = await currentCheckout(registered);
        if (!checkout.app) return { refused: `${address}: ${stateOf(checkout).said ?? "its declaration could not be read"}`, status: 503 };
        return { url: said.url, ...(said.key !== undefined ? { key: said.key } : {}), command: said.command, app: checkout.app as GraviewApp<AnySchema> };
      }
      return {
        refused:
          `${address} is held by a ${holder.command}${holder.url ? ` on ${holder.url}` : ""} (pid ${holder.pid}) that has not told this hub where it answers, and the hub never opens a store another process holds. ` +
          `Choose "Register with local hub" in its page, or start graview serve with --hub, and the hub reads it through that server.`,
        status: 409,
      };
    }
    const checkout = await currentCheckout(registered);
    const state = stateOf(checkout);
    if (state.state === "not-built" || state.state === "unreadable" || !checkout.app) return { refused: `${address}: ${state.said ?? "its declaration could not be read"}`, status: 503 };
    if (!options.preview) return { refused: `${address} has no server holding it, and this hub was started without the page it serves apps with.`, status: 503 };
    const app = checkout.app as GraviewApp<AnySchema>;
    const seedOnly = state.state === "seed-only";
    const seed = checkout.seed ? (unseatedSnapshot(readSnapshot(readFileSync(resolve(checkout.path, checkout.seed), "utf8")).snapshot as GraphSnapshot) as GraphSnapshot) : undefined;
    // A store on disk is held while the hub serves it, so no other writer goes behind its pages; a seed is read into memory and held by nobody.
    const hold = seedOnly ? undefined : holdStore(store.holdFile, "hub");
    if (hold && "heldBy" in hold) return { refused: `${address} was taken by a ${hold.heldBy.command} (pid ${hold.heldBy.pid}) as the hub opened it. Try again.`, status: 409 };
    try {
      const entry = resolve(checkout.path, checkout.entry);
      const preview = await servePreview({
        ...(checkout.kind === "code" ? { code: { app, bundle: await bundleAppForPage(entry, { cwd: checkout.path }) } } : { document: checkout.document ?? {} }),
        page: options.preview.page,
        ...(options.preview.splash ? { splash: options.preview.splash } : {}),
        ...(options.preview.splashPage ? { splashPage: options.preview.splashPage } : {}),
        ...(seed ? { seed } : {}),
        ...(seedOnly ? { adapter: createMemoryAdapter() as never, where: `${checkout.seed} (only a seed: changes are kept in memory until the hub stops)` } : { adapter: createFileAdapter(store.data) as never, where: store.data }),
        port: 0,
        key: randomBytes(32).toString("base64url"),
        principal: personIn(registry, address, app),
        connections: { paused: true },
        universe: (store, served, seat, question) => answerInApp(store, served as GraviewApp, seat, question as never),
        // A shared app links no record of an app personal to this machine (Graview HQ feature:f-any-record-reference).
        ...linkRefusalAt(checkout.path, files.registry),
      });
      hold?.serving(preview.url);
      own.set(address, { preview, ...(hold ? { hold } : {}), path: current.path });
      say(`opened ${address} from ${checkout.path} on ${preview.url}${seedOnly ? " (only a seed)" : ""}`);
      return { url: preview.url, ...(preview.key !== undefined ? { key: preview.key } : {}), command: "hub", app };
    } catch (error) {
      hold?.release();
      return { refused: `${address} could not be opened: ${error instanceof Error ? error.message : String(error)}`, status: 503 };
    }
  }

  /** The app's store, as an agent acts on it: through the server that holds it, never a second reader of its files. */
  function hostFor(address: AppAddress, opened: Opened, principal: Principal): Promise<Host<AnySchema>> {
    const at = `${address} ${opened.url}`;
    let host = hosts.get(at);
    if (!host) {
      host = openHost(opened.app, ["--remote-url", keyedAddress(opened.url, opened.key)], principal, "mcp:hub");
      hosts.set(at, host);
      host.catch(() => hosts.delete(at));
    }
    return host;
  }

  /**
   * WHERE AN APP ANSWERS A UNIVERSE QUESTION: the hub's own server for one it
   * serves, the `serve` or `preview` that told the hub where it answers, a
   * refusal for one held by a server that never said, and nothing (read
   * here, never held) when nobody holds it.
   */
  function answersAt(address: AppAddress, checkout: { readonly path: string; readonly data: string }): AnswersAt | undefined {
    const mine = own.get(address);
    const holder = heldBy(storeOf(checkout).holdFile);
    if (mine && mine.path === checkout.path && (holder === null || (holder.command === "hub" && holder.pid === process.pid))) {
      return { at: "here", store: mine.preview.served.opened.store as Store<AnySchema>, app: mine.preview.app, live: mine.hold !== undefined };
    }
    if (!holder) return undefined;
    const said = told.get(checkout.path);
    if (said && said.pid === holder.pid && said.command === holder.command && (holder.url === undefined || sameServer(holder.url, said.url))) return { at: "server", url: said.url, ...(said.key !== undefined ? { key: said.key } : {}) };
    return { refused: `${address} is held by a ${holder.command}${holder.url ? ` on ${holder.url}` : ""} that has not told this hub where it answers; choose Register with local hub in its page, or start graview serve with --hub.` };
  }
  /**
   * AN ACT IN AN APP, AT ITS DOOR (Graview HQ feature:f-graverse-app-and-plans):
   * what the Graverse keeps, and a plan's part. The app is opened as the
   * hub opens it for a page, and the act runs on the store the hub then
   * holds (`actInApp`), as the seat the registry names there, so its pages
   * see it at once. An app another process holds is not written behind its
   * back: the refusal says so, and the plan's part waits to be applied again.
   */
  async function actAt(address: AppAddress, principal: Principal, write: FarWrite): Promise<FarWritten | Refused> {
    const opened = await open(address);
    if ("refused" in opened) return { refused: opened.refused };
    const mine = own.get(address);
    if (opened.command !== "hub" || !mine) {
      return { refused: `${address} is held by a ${opened.command} on ${opened.url}, and the hub never writes to a store another process holds: stop it and apply this again, or act through that app's own tools.` };
    }
    // A seed read into memory keeps a change only until the hub stops: said, rather than lost.
    if (!mine.hold) return { refused: `${address} is only a seed on this machine, so a change there would last only until the hub stops: give it a store of its own first (graview preview --data keeps one), then apply this again.` };
    return actInApp(mine.preview.served.opened.store as Store<AnySchema>, principal, write);
  }
  const universe = new LocalUniverseHost({ home: files.home, answersAt, act: actAt, ...(options.universeLimits ? { limits: options.universeLimits } : {}) });
  /** Who asks across apps: the registry's person, and the agent for them when the call came through MCP. */
  const seatFor = (via: "web" | "mcp"): UniverseSeat => {
    const person = hubPerson(readRegistry(files.registry));
    return via === "mcp" ? { person, agent: { kind: "agent", id: "hub-agent", name: "An agent through the local hub", onBehalfOf: person }, via: "mcp:hub" } : { person, via: "web" };
  };
  // The universe's three and the Graverse's (what a person keeps across apps, and plans), each admitted before it reads.
  const universal = universeTools(universe, () => seatFor("mcp"), { graverse: true });
  /** The Graverse's tools as the page asks them: the same tools, as the person at the page. */
  const graverseForPage = graverseTools(universe, () => seatFor("web"));
  /** The tools that take something away or change other apps: said so to an agent's client. */
  const DESTRUCTIVE = new Set(["forget_kept", "apply_plan", "undo_plan_part"]);

  /** The hub's own tools: the universe's three, the Graverse's, and one app opened. */
  const HUB_TOOLS: McpTool[] = [
    ...universal.map((tool): McpTool => ({
      name: tool.name,
      title: tool.title,
      description: tool.description,
      inputSchema: tool.inputSchema as McpTool["inputSchema"],
      annotations: { title: tool.title, readOnlyHint: tool.readOnly, destructiveHint: DESTRUCTIVE.has(tool.name), idempotentHint: tool.readOnly, openWorldHint: false as const },
    })),
    {
      name: "open_app",
      title: "Open one app",
      description: "Says where one registered app opens (its page) and where its own tools are (its MCP address, which acts under that app's own rules), by its address: @space/app.",
      inputSchema: { type: "object", properties: { app: { type: "string", description: "The app's address, @space/app." } }, required: ["app"], additionalProperties: false },
      annotations: { title: "Open one app", readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
  ];
  const result = (body: unknown, isError = false): McpToolResult => ({ content: [{ type: "text", text: typeof body === "string" ? body : JSON.stringify(body, null, 2) }], ...(isError ? { isError: true } : {}) });
  const described = (app: ListedApp) => ({ address: app.address, name: app.name, state: app.state, ...(app.said ? { said: app.said } : {}), url: `${hubUrl}${app.url}`, mcp: `${hubUrl}${app.mcp}`, checkouts: app.checkouts.length });
  const hubMcp = mcpFetchHandler({
    authenticate: () => agentIn({ kind: "human", ...readRegistry(files.registry).person }),
    name: "Graview hub",
    version: "1",
    instructions:
      "This is the Graview hub on this machine. describe_universe says every app registered here as this person may see it; find_everywhere finds records across them; route names the app, the record and the act a sentence is about, and changes nothing. Find or route first, then act in the app through its own tools (open_app gives their address), which judge every call under that app's rules and what this seat may see. " +
      "What the person keeps across apps is their Graverse app: graverse_kept reads it; bookmark_record, make_collection, save_search, run_saved_search, link_records and forget_kept keep it. A change to several apps is a plan: plan_change (or plan_merge, plan_bulk_edit, plan_move) keeps it and previews each app's part, apply_plan applies it app by app and resumes after a part that failed, and undo_plan_part takes one app's part back.",
    adapter: () => ({
      listTools: () => HUB_TOOLS,
      async callTool(name, args = {}) {
        const tool = universal.find((one) => one.name === name);
        if (tool) {
          const answered = await tool.run(args, undefined);
          return { content: [{ type: "text", text: answered.text }, { type: "text", text: JSON.stringify(answered.structured, null, 2) }], ...(answered.isError ? { isError: true } : {}) };
        }
        if (name === "open_app") {
          const apps = await listApps(readRegistry(files.registry));
          const parsed = parseAddress(args["app"]);
          const app = parsed ? apps.find((one) => one.address === parsed.address) : undefined;
          if (!app) return result(`${JSON.stringify(args["app"])} is not an app registered with this hub. describe_universe lists them.`, true);
          return result({ ...described(app), describe: `${app.name} (${app.address})${app.state === "ready" ? "" : `: ${app.said ?? app.state}`}` });
        }
        return result(`This hub has no tool called ${JSON.stringify(name)}.`, true);
      },
    }),
  });

  /** Only this machine's user: a loopback Host, this hub's own origin, and the key. */
  function admitted(req: IncomingMessage, res: ServerResponse): boolean {
    if (!loopbackHost(req.headers.host, []) || !sameOrigin(req.headers, [])) {
      send(res, 403, { error: "This hub answers only pages it serves itself, at this machine's loopback address." });
      return false;
    }
    // A caller's challenge, before it sends any key: proof this hub holds the key, for the nonce it chose, and nothing else.
    if (req.method === "GET") {
      const asked = new URL(req.url ?? "/", "http://hub.invalid");
      const nonce = asked.searchParams.get("nonce");
      if (asked.pathname === HUB_HEALTH_PATH && nonce !== null) {
        if (!/^[\w-]{16,128}$/.test(nonce)) send(res, 400, { error: "A nonce is 16 to 128 letters, digits, - or _." });
        else send(res, 200, { proof: hubProof(nonce, listeningPort, key) });
        return false;
      }
    }
    if ((req.method === "GET" || req.method === "HEAD") && tradeKey(req, res, { param: HUB_KEY_PARAM, cookie: cookieName, key, value: cookieValue })) return false;
    const bearer = /^Bearer\s+(.+)$/i.exec(req.headers.authorization ?? "")?.[1]?.trim();
    if (bearer !== undefined && sameKey(bearer, key)) return true;
    const cookie = cookieOf(req, cookieName);
    if (cookie !== undefined && sameKey(cookie, cookieValue)) return true;
    // A browser opening the bare address is told, in a page, what to run; nothing about the hub or its apps is said.
    if ((req.method === "GET" || req.method === "HEAD") && wantsPage(req)) {
      sendHtml(res, 401, "Graview hub", `<h1>Graview hub</h1><p>This hub answers only this machine's user, from the address that carries its key.</p><p>To open it, run this in a terminal and open the address it prints:</p><p><code>graview hub open</code></p>`);
      return false;
    }
    send(res, 401, { error: LOCKED });
    return false;
  }

  /** Scans running now: a few at once, each stopped when its asker goes. */
  let scanning = 0;

  /**
   * A SCAN FOR THE GRAVIEW APPS ON THIS MACHINE, its progress streamed a line
   * at a time to a page that asks for lines (NDJSON), and stopped the moment
   * the asker hangs up: a page's Cancel closes the request.
   */
  async function scan(req: IncomingMessage, res: ServerResponse, body: Record<string, unknown>): Promise<void> {
    if (scanning >= 2) return send(res, 429, { said: "Two scans are running already: wait for one to finish, or cancel it." });
    const roots = Array.isArray(body["roots"]) ? (body["roots"] as unknown[]).filter((root): root is string => typeof root === "string" && root.trim() !== "").slice(0, 16).map((root) => root.slice(0, 4_000)) : undefined;
    const depth = typeof body["depth"] === "number" && Number.isFinite(body["depth"]) ? (body["depth"] as number) : undefined;
    const control = new AbortController();
    res.on("close", () => control.abort());
    const events = scanForApps({ ...(roots && roots.length > 0 ? { roots } : {}), ...(depth !== undefined ? { depth } : {}), registry: readRegistry(files.registry), signal: control.signal });
    scanning++;
    try {
      if ((req.headers.accept ?? "").includes("application/x-ndjson")) {
        res.writeHead(200, { "content-type": "application/x-ndjson", "cache-control": "no-store", "x-content-type-options": "nosniff" });
        for await (const event of events) {
          if (control.signal.aborted) break;
          res.write(`${JSON.stringify(event)}\n`);
        }
        return void res.end();
      }
      const all = [];
      for await (const event of events) all.push(event);
      // An app found again in another checkout replaces what was said of it.
      const apps = new Map(all.flatMap((event) => (event.type === "found" ? [[event.app.group ?? event.app.path, event.app] as const] : [])));
      return send(res, 200, { apps: [...apps.values()], refused: all.filter((event) => event.type === "refused"), done: all.find((event) => event.type === "done") });
    } finally {
      scanning--;
    }
  }

  async function route(req: IncomingMessage, res: ServerResponse): Promise<void> {
    if (!admitted(req, res)) return;
    const url = new URL(req.url ?? "/", "http://hub.invalid");
    const path = decodeURIComponent(url.pathname);
    const method = req.method ?? "GET";

    if (path === HUB_HEALTH_PATH) return send(res, 200, { ok: true, pid: process.pid, apps: Object.keys(readRegistry(files.registry).apps).length });

    if (path === "/hub/apps") {
      if (method === "GET") {
        const asked = url.searchParams.get("path");
        if (asked !== null) {
          const address = addressOfPath(readRegistry(files.registry), asked);
          return send(res, 200, { registered: address !== undefined, ...(address ? { address } : {}) });
        }
        // The person's home folder too, so the page can write a folder in it as ~/….
        return send(res, 200, { apps: await listApps(readRegistry(files.registry)), home: homedir() });
      }
      if (method === "POST") {
        let body: Record<string, unknown>;
        try {
          body = await readJson(req);
        } catch (error) {
          return send(res, 400, { said: error instanceof Error ? error.message : String(error), registered: false });
        }
        const text = (key: string) => (typeof body[key] === "string" ? (body[key] as string) : undefined);
        const said = text("path");
        if (!said) return send(res, 400, { said: "Say which folder to register: { path }.", registered: false });
        const asked = folderAsked(said);
        if ("refused" in asked) return send(res, 400, { said: asked.refused, registered: false });
        const folder = asked.path;
        const roles = Array.isArray(body["roles"]) ? (body["roles"] as unknown[]).filter((role): role is string => typeof role === "string") : undefined;
        const registered = await registerFolder(files.registry, {
          path: folder,
          ...(text("entry") ? { entry: text("entry")! } : {}),
          ...(text("data") ? { data: text("data")! } : {}),
          ...(text("space") ? { space: text("space")! } : {}),
          ...(body["sameApp"] === true ? { sameApp: true } : {}),
          ...(text("as") ? { as: text("as")! } : {}),
          ...(roles ? { roles } : {}),
        });
        if (!registered.ok) return send(res, 409, { said: registered.said, registered: false });
        const holder = body["holder"] as Partial<LocalHubHolder> | undefined;
        if (holder && (holder.command === "serve" || holder.command === "preview") && typeof holder.url === "string" && typeof holder.pid === "number") {
          told.set(registered.path, { command: holder.command, url: holder.url, pid: holder.pid, ...(typeof holder.key === "string" ? { key: holder.key } : {}) });
          say(`${registered.address} answers at ${holder.url} (a ${holder.command}, pid ${holder.pid})`);
        }
        say(registered.said);
        return send(res, 200, { said: registered.said, address: registered.address, registered: true });
      }
      if (method === "DELETE") {
        const target = url.searchParams.get("path") ?? url.searchParams.get("address");
        if (!target) return send(res, 400, { said: "Say which app to remove: ?path= or ?address=." });
        const removed = unregister(files.registry, target);
        if (removed.ok) {
          told.delete(realOf(target));
          say(removed.said);
        }
        return send(res, removed.ok ? 200 : 404, { said: removed.said, registered: false });
      }
      return send(res, 405, { said: "GET lists the apps, POST registers one, DELETE removes one." });
    }

    if (path === "/hub/look" || path === "/hub/use" || path === "/hub/scan") {
      if (method !== "POST") return send(res, 405, { said: "This is POSTed, as JSON." });
      let body: Record<string, unknown>;
      try {
        body = await readJson(req);
      } catch (error) {
        return send(res, 400, { said: error instanceof Error ? error.message : String(error) });
      }
      const said = (key: string, most = 4_000) => (typeof body[key] === "string" ? (body[key] as string).slice(0, most) : undefined);
      if (path === "/hub/look") {
        const look = lookAtFolder(said("path") ?? "", { registry: readRegistry(files.registry), ...(said("space", 80) ? { space: said("space", 80)! } : {}) });
        return send(res, "refused" in look ? 404 : 200, look);
      }
      if (path === "/hub/use") {
        const asked = folderAsked(said("path") ?? "");
        if ("refused" in asked) return send(res, 400, { said: asked.refused });
        const used = useFolder(files.registry, asked.path);
        if (used.ok) say(used.said);
        return send(res, used.ok ? 200 : 404, used);
      }
      return scan(req, res, body);
    }

    if (path === "/mcp") return writeFetch(res, await hubMcp(await requestOf(req, `${hubUrl}${req.url ?? "/"}`)));

    if (path === "/universe/cloud") {
      if (method !== "POST") return send(res, 405, { refused: "An app's cloud is POSTed for, as JSON: { app }." });
      let body: Record<string, unknown>;
      try {
        body = await readJson(req);
      } catch (error) {
        return send(res, 400, { refused: error instanceof Error ? error.message : String(error) });
      }
      const app = typeof body["app"] === "string" ? (body["app"] as string).trim().slice(0, 200) : "";
      if (!app) return send(res, 400, { refused: "Say which app: { app: \"@space/app\" }." });
      const answer = await appCloud(universe, seatFor("web"), app);
      return send(res, isRefused(answer) ? (answer.retryAfterMs !== undefined ? 429 : 403) : 200, answer);
    }

    /*
     * A RECORD OF ANOTHER APP, READ AS THIS MACHINE'S PERSON (HQ
     * feature:f-linked-records-in-views): what an app's own server asks for
     * its page — one record, a search, or one step on from a record — of the
     * app at `address`, opened as the seat this hub holds there. Only for
     * this machine's user, with the hub's key, as every universe question.
     */
    if (path === HUB_LINKED_PATH) {
      if (method !== "POST") return send(res, 405, { refused: "A linked record is POSTed for, as JSON." });
      let body: Record<string, unknown>;
      try {
        body = await readJson(req);
      } catch (error) {
        return send(res, 400, { refused: error instanceof Error ? error.message : String(error) });
      }
      const asked = linkedQuestionOf(body);
      if ("refused" in asked) return send(res, 400, asked);
      const seat = seatFor("web");
      const reader = universeLinkedRecords(universe, seat);
      if (asked.ref) return send(res, 200, { answer: await reader.resolve(asked.ref, seat.person) });
      if (asked.walk) return send(res, 200, { answer: await reader.walk!(asked.walk, seat.person) });
      return send(res, 200, { answer: await reader.find(asked.search!, seat.person) });
    }

    /*
     * WHAT THE PERSON KEEPS ACROSS APPS, FROM THE PAGE (Graview HQ
     * feature:f-graverse-app-and-plans): one of the Graverse's tools, by
     * name, as the person at the page — the same tools an agent is given.
     */
    if (path === "/universe/graverse") {
      if (method !== "POST") return send(res, 405, { refused: "The Graverse is asked with POST, as JSON: { tool, args }." });
      let body: Record<string, unknown>;
      try {
        body = await readJson(req);
      } catch (error) {
        return send(res, 400, { refused: error instanceof Error ? error.message : String(error) });
      }
      const tool = graverseForPage.find((one) => one.name === body["tool"]);
      if (!tool) return send(res, 404, { refused: `The Graverse has no ${JSON.stringify(body["tool"])}.` });
      const args = typeof body["args"] === "object" && body["args"] !== null && !Array.isArray(body["args"]) ? (body["args"] as Record<string, unknown>) : {};
      const answered = await tool.run(args, undefined);
      return send(res, answered.isError ? (answered.retryAfterMs !== undefined ? 429 : 403) : 200, { ...answered.structured, said: answered.text });
    }

    if (path === "/universe/describe" || path === "/universe/find" || path === "/universe/route") {
      if (method !== "POST") return send(res, 405, { refused: "A question of the universe is POSTed, as JSON." });
      let body: Record<string, unknown>;
      try {
        body = await readJson(req);
      } catch (error) {
        return send(res, 400, { refused: error instanceof Error ? error.message : String(error) });
      }
      const text = (key: string, most: number) => (typeof body[key] === "string" && (body[key] as string).trim() !== "" ? (body[key] as string).trim().slice(0, most) : undefined);
      const seat = seatFor("web");
      const answered = (answer: unknown) => send(res, isRefused(answer) ? (answer.retryAfterMs !== undefined ? 429 : 403) : 200, answer);
      if (path === "/universe/describe") return answered(await describeUniverse(universe, seat, { ...(text("space", 80) ? { space: text("space", 80)! } : {}), ...(text("after", 4_000) ? { after: text("after", 4_000)! } : {}) }));
      if (path === "/universe/route") return answered(await routeSaid(universe, seat, text("said", 500) ?? ""));
      const query = text("query", 500) ?? "";
      const cursor = text("cursor", 4_000);
      // A page that reads each app's answer as it arrives asks for lines (NDJSON); anything else is answered once.
      if ((req.headers.accept ?? "").includes("application/x-ndjson")) {
        res.writeHead(200, { "content-type": "application/x-ndjson", "cache-control": "no-store" });
        for await (const event of findEverywhereStream(universe, seat, query, cursor ? { cursor } : {})) res.write(`${JSON.stringify(event)}\n`);
        return void res.end();
      }
      return answered(await findEverywhere(universe, seat, query, cursor ? { cursor } : {}));
    }

    const at = /^\/(@[^/]+\/[^/]+)(\/.*)?$/.exec(path);
    if (at) {
      const parsed = parseAddress(at[1]);
      if (!parsed) return sendHtml(res, 404, "Not an app", `<p>${escapeHtml(at[1]!)} is not an app's address: @space/app.</p>`);
      const rest = at[2] ?? "";
      if (rest === "") {
        res.writeHead(308, { location: hubPathOf(parsed.address) });
        return void res.end();
      }
      const opened = await open(parsed.address);
      if (rest === "/mcp") {
        if ("refused" in opened) return send(res, opened.status, { jsonrpc: "2.0", id: null, error: { code: -32002, message: opened.refused } });
        const registry = readRegistry(files.registry);
        const principal = agentIn(personIn(registry, parsed.address, opened.app));
        const handler = mcpFetchHandler({
          authenticate: () => principal,
          name: opened.app.name,
          version: String(opened.app.version ?? 1),
          instructions: instructionsFor(opened.app, principal, `${hubUrl}${hubPathOf(parsed.address)}`),
          adapter: async () => {
            const host = await hostFor(parsed.address, opened, principal);
            const runtime = createToolRuntime(host.store as Store<AnySchema>, { author: principal, app: opened.app, places: () => opened.app.views?.places?.() ?? [], subscriptions: host.subscriptions });
            return settledAdapter(runtime, host);
          },
        });
        return writeFetch(res, await handler(await requestOf(req, `${hubUrl}${req.url ?? "/"}`)));
      }
      if (method !== "GET" && method !== "HEAD") return send(res, 405, { said: "An app opens with GET; its tools are at /mcp under it." });
      if ("refused" in opened) return sendHtml(res, opened.status, parsed.address, `<h1>${escapeHtml(parsed.address)}</h1><p>${escapeHtml(opened.refused)}</p><p><a href="/">Every app on this hub</a></p>`);
      if (opened.command === "serve") {
        return sendHtml(res, 200, parsed.address, `<h1>${escapeHtml(opened.app.name)}</h1><p>${escapeHtml(parsed.address)} is served by graview serve on ${escapeHtml(opened.url)}, which draws no page. Its tools are at <code>${escapeHtml(`${hubUrl}${hubPathOf(parsed.address)}mcp`)}</code>; to see it, stop the serve and open it here, or run graview preview with --data.</p>`);
      }
      // The app's own page, on its own server: the hub hands the address with that server's key, which the browser trades for a cookie there.
      res.writeHead(303, { location: keyedAddress(`${opened.url}${rest === "/" ? "/" : rest}`, opened.key), "cache-control": "no-store", "referrer-policy": "no-referrer" });
      return void res.end();
    }

    if (options.graverse && (method === "GET" || method === "HEAD") && (path === "/" || path.startsWith("/graverse/"))) {
      const served = servePage(options.graverse, path === "/" ? "index.html" : path.slice("/graverse/".length));
      if (served) {
        res.writeHead(200, { "content-type": served.type, "cache-control": path === "/" ? "no-store" : "no-cache", "content-length": served.body.length, "x-content-type-options": "nosniff", "referrer-policy": "no-referrer" });
        return void res.end(method === "HEAD" ? undefined : served.body);
      }
      if (path !== "/") return send(res, 404, { error: `The Graverse page has nothing at ${path}.` });
    }

    if (path === "/" && (method === "GET" || method === "HEAD")) {
      const apps = await listApps(readRegistry(files.registry));
      const items = apps
        .map((app) => `<li><a href="${escapeHtml(app.url)}">${escapeHtml(app.name)}</a> <code>${escapeHtml(app.address)}</code>${app.state === "ready" ? "" : ` <span class="said">— ${escapeHtml(app.said ?? app.state)}</span>`}${app.checkouts.length > 1 ? ` <span class="said">(${app.checkouts.length} checkouts)</span>` : ""}</li>`)
        .join("");
      return sendHtml(res, 200, "Graview hub", `<h1>Graview hub</h1>${apps.length === 0 ? "<p>No apps are registered yet. Run <code>graview hub add &lt;folder&gt;</code>, or choose Register with local hub in an app's menu.</p>" : `<ul>${items}</ul>`}`);
    }
    return send(res, 404, { error: `This hub has nothing at ${path}.` });
  }

  async function writeFetch(res: ServerResponse, response: Response): Promise<void> {
    const headers: Record<string, string> = {};
    response.headers.forEach((value, name) => (headers[name] = value));
    res.writeHead(response.status, headers);
    res.end(Buffer.from(await response.arrayBuffer()));
  }

  const server = createServer((req, res) => {
    route(req, res).catch((error: unknown) => {
      if (!res.headersSent) send(res, 500, { error: error instanceof Error ? error.message : String(error) });
      else res.end();
    });
  });
  try {
    await new Promise<void>((done, fail) => {
      server.once("error", fail);
      server.listen(options.port ?? 0, "127.0.0.1", () => done());
    });
  } catch (error) {
    lock.release();
    throw error;
  }
  const port = (server.address() as AddressInfo).port;
  // The hub's key, written for a program to read (the agents' line says `$(cat …)`): this user's alone.
  try {
    const file = hubKeyFile(files.home);
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
    writeFileSync(file, `${key}\n`, { mode: 0o600 });
    chmodSync(file, 0o600);
  } catch (error) {
    say(`could not write the hub's key beside the door's: ${error instanceof Error ? error.message : String(error)}`);
  }
  hubUrl = `http://127.0.0.1:${port}`;
  cookieName = `graview_hub_${port}`;
  listeningPort = port;
  lock.serving(hubUrl);
  say(`listening on ${hubUrl}`);
  return {
    url: hubUrl,
    port,
    ...(lock.tookOverFrom ? { tookOverFrom: lock.tookOverFrom } : {}),
    async close() {
      for (const host of hosts.values()) await host.then((one) => one.close(), () => {});
      hosts.clear();
      for (const { preview, hold } of own.values()) {
        await preview.close();
        hold?.release();
      }
      own.clear();
      server.closeAllConnections();
      await new Promise<void>((done) => server.close(() => done()));
      lock.release();
    },
  };
}
