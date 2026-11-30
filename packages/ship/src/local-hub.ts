import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { graviewHome, hubKey, hubProof, sameKey } from "./door.js";
import { heldBy } from "./store-hold.js";

/*
 * THE LOCAL HUB, AS AN APP'S OWN SERVER SPEAKS TO IT (FR-242).
 *
 * The hub (`@graview/hub`, `graview hub start`) is one process on this
 * machine that knows the apps a person registered with it. `graview serve`,
 * `graview preview` and the dev server are the app's own servers: they find
 * the hub by its lock in Graview's folder (`~/.graview/hub.lock`, the same
 * shape a store's hold has), and speak to it with the hub's own key, made
 * from the one this machine's user keeps there (`door-key`) and used for
 * the hub alone (`hubKey`), which no page is ever handed. A page asks its
 * own server, and its server asks the hub.
 *
 * The hub's key goes only to the hub: before any key is sent, the listener
 * at the lock's address proves it holds it, for a nonce chosen here
 * (`/hub/health?nonce=`, `provenHub`).
 */

/** The hub's lock: who runs it and where it answers, in a store hold's shape. */
export const HUB_LOCK = "hub.lock";

/** Where the hub registers, removes and lists apps. */
export const HUB_APPS_PATH = "/hub/apps";

/** What a person is told when there is no hub to register with. */
export const NO_LOCAL_HUB = "No local hub is running. Start one with `graview hub start`, then choose this again.";

/** The hub's lock file, in Graview's folder. */
export function hubLockFile(home: string = graviewHome()): string {
  return join(home, HUB_LOCK);
}

/** Where a hub answers a challenge: `?nonce=<what the caller chose>`, with proof it holds the hub's key. */
export const HUB_HEALTH_PATH = "/hub/health";

/** The hub running on this machine, by its lock: where it answers, or null when none runs. */
export function localHub(home?: string): { readonly url: string; readonly pid: number } | null {
  const holder = heldBy(hubLockFile(home), { ownProcessesOnly: true });
  // Only ever this machine's loopback: the key is never sent anywhere a lock might name.
  if (!holder?.url || !/^http:\/\/127\.0\.0\.1:\d+$/.test(holder.url)) return null;
  return { url: holder.url, pid: holder.pid };
}

/** An app's own server, as it tells the hub it holds the app's store: so the hub reads through it and never takes its hold. */
export interface LocalHubHolder {
  readonly command: "serve" | "preview";
  readonly url: string;
  /** The run's key, which the hub keeps in memory only, to read through the holder. */
  readonly key?: string;
  readonly pid: number;
}

/** A checkout as an app's server describes it to the hub. */
export interface LocalHubCheckout {
  /** The checkout's folder. */
  readonly path: string;
  /** The declaration, relative to the folder: `dist/domain/app.js`, `app.json`. */
  readonly entry?: string;
  /** The data folder, relative to the folder or absolute. */
  readonly data?: string;
  readonly holder?: LocalHubHolder;
}

/** What the hub answered, or null when no hub runs or it could not be reached. */
export interface LocalHubAnswer {
  readonly status: number;
  readonly body: { readonly said?: string; readonly registered?: boolean; readonly address?: string; readonly error?: string } & Record<string, unknown>;
}

/**
 * Whether the listener at a hub's address is the hub: asked, with no
 * credential, to prove it holds the hub's key for a nonce chosen here.
 */
export async function provenHub(url: string, options: { readonly fetch?: typeof fetch; readonly key?: string } = {}): Promise<boolean> {
  const send = options.fetch ?? fetch;
  const nonce = randomBytes(24).toString("base64url");
  try {
    const answered = await send(`${url}${HUB_HEALTH_PATH}?nonce=${nonce}`, { method: "GET", redirect: "manual", signal: AbortSignal.timeout(5_000) });
    if (answered.status !== 200) return false;
    const body = (await answered.json()) as { proof?: unknown };
    return typeof body.proof === "string" && sameKey(body.proof, hubProof(nonce, Number(new URL(url).port), options.key ?? hubKey()));
  } catch {
    return false;
  }
}

/**
 * One request to the local hub, with the hub's key. Null when no hub runs,
 * or when what answers at its address cannot prove it is the hub: the key
 * is sent only to a listener that already holds it.
 */
export async function askLocalHub(method: "GET" | "POST" | "DELETE", path: string, body?: unknown, options: { readonly home?: string; readonly fetch?: typeof fetch } = {}): Promise<LocalHubAnswer | null> {
  const hub = localHub(options.home);
  if (!hub) return null;
  const send = options.fetch ?? fetch;
  const key = hubKey();
  if (!(await provenHub(hub.url, { fetch: send, key }))) return null;
  try {
    const answered = await send(`${hub.url}${path}`, {
      method,
      redirect: "manual",
      headers: { authorization: `Bearer ${key}`, ...(body === undefined ? {} : { "content-type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(15_000),
    });
    const text = await answered.text();
    let parsed: LocalHubAnswer["body"] = {};
    try {
      parsed = JSON.parse(text) as LocalHubAnswer["body"];
    } catch {
      parsed = { error: text };
    }
    return { status: answered.status, body: parsed };
  } catch {
    return null;
  }
}

/**
 * The checkout an entry is in: the nearest folder above it with a
 * `package.json`, or the entry's own folder when there is none (a folder
 * with only an `app.json` is its own checkout).
 */
export function checkoutOf(entry: string, cwd: string = process.cwd()): { readonly path: string; readonly entry: string } {
  const file = resolve(cwd, entry);
  let at = dirname(file);
  for (;;) {
    if (existsSync(join(at, "package.json"))) return { path: at, entry: relative(at, file) };
    const up = dirname(at);
    if (up === at) break;
    at = up;
  }
  return { path: dirname(file), entry: relative(dirname(file), file) };
}

/**
 * THE DOOR A PAGE KNOCKS AT TO REGISTER ITS APP (the "Register with local
 * hub" menu item): GET says whether the app is registered, POST registers
 * it, DELETE removes it. Answered by the app's own server, which asks the
 * hub with the hub's key; the page is never handed it. With no hub running, the
 * answer says how to start one.
 */
export async function localHubDoor(method: string, checkout: LocalHubCheckout, options: { readonly home?: string; readonly fetch?: typeof fetch } = {}): Promise<{ readonly status: number; readonly body: Record<string, unknown> }> {
  const query = `${HUB_APPS_PATH}?path=${encodeURIComponent(checkout.path)}`;
  if (method === "GET") {
    const answered = await askLocalHub("GET", query, undefined, options);
    return { status: 200, body: { available: true, hub: answered !== null && answered.status === 200, registered: answered?.status === 200 && answered.body.registered === true } };
  }
  if (method !== "POST" && method !== "DELETE") return { status: 405, body: { error: "GET to ask whether the app is registered, POST to register it, DELETE to remove it." } };
  const answered = method === "POST" ? await askLocalHub("POST", HUB_APPS_PATH, checkout, options) : await askLocalHub("DELETE", query, undefined, options);
  if (!answered) return { status: 503, body: { said: NO_LOCAL_HUB, registered: false } };
  const said = answered.body.said ?? answered.body.error ?? `The local hub answered ${answered.status}.`;
  return { status: answered.status, body: { said, registered: answered.status === 200 ? method === "POST" : answered.body.registered === true, ...(answered.body.address ? { address: answered.body.address } : {}) } };
}
