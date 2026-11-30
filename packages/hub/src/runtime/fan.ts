import type { Principal } from "@graview/core";
import { shortHash } from "./hash.js";
import { isRefused, type Admitted, type AppAddress, type AppAnswerTo, type AppQuestion, type NamedApp, type ReachedApp, type Refused, type UniverseCall, type UniverseHost, type UniverseSeat } from "./types.js";

/*
 * WHAT DESCRIBE, FIND AND ROUTE SHARE: admitting the seat, walking its reach,
 * holding each app to its deadline, and the cursor that carries a call on.
 */

/** The most pages of reach one call walks: a host of many keeps its pages large. */
const MOST_PAGES = 50;

/** A seat may not ask as the system: the universe is always somebody's. */
export async function admit<H>(host: UniverseHost<H>, seat: UniverseSeat<H>, call: UniverseCall): Promise<Admitted | Refused> {
  if (seat.person.kind === "system" && !seat.person.onBehalfOf) return { refused: "The universe is read as a person; the system seat reads no other app." };
  try {
    return await host.admit(seat, call);
  } catch {
    return { refused: "The host could not admit this call." };
  }
}

/** Every app in this seat's reach, page by page. */
export async function reachAll<H>(host: UniverseHost<H>, seat: UniverseSeat<H>): Promise<ReachedApp[]> {
  const apps: ReachedApp[] = [];
  let after: string | undefined;
  for (let page = 0; page < MOST_PAGES; page++) {
    const got = await host.reach(seat, after === undefined ? undefined : { after });
    apps.push(...got.apps);
    if (!got.next || got.next === after) break;
    after = got.next;
  }
  return apps;
}

/** An app as every answer names it: by the host's address and nothing the declaration claims. */
export const named = (app: ReachedApp): NamedApp => ({ address: app.address, ...(app.id ? { id: app.id } : {}), name: app.name, url: app.url, space: app.space });

/** What a cursor and the order key an app by: its id that never moves, else its address. */
export const keyOf = (app: ReachedApp): string => shortHash(app.id ?? app.address);

/** A record's url in its own app: the app's url, and the record's path under it. */
export function urlIn(app: ReachedApp, path: string): string {
  const base = app.url.endsWith("/") ? app.url.slice(0, -1) : app.url;
  return `${base}${path.startsWith("/") ? path : `/${path}`}`;
}

/** Whether a reached app is one a question can be carried to now. */
export const readable = (app: ReachedApp): boolean => app.state === "ready" || app.state === "seed-only";

/** Why a dark app is dark, in the host's sentence or a plain one. */
export const darkSaid = (app: ReachedApp): string =>
  app.said ??
  (app.state === "not-built" ? `${app.name} is not built yet.` : app.state === "needs-consent" ? `${app.name} needs its owner's consent first.` : `${app.name} could not be read.`);

/** Run `work` over `items`, at most `most` at once, keeping their order in the answer. */
export async function some<T, R>(items: readonly T[], most: number, work: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const runners = Array.from({ length: Math.max(1, Math.min(most, items.length)) }, async () => {
    while (next < items.length) {
      const at = next++;
      out[at] = await work(items[at]!);
    }
  });
  await Promise.all(runners);
  return out;
}

/** The seat a person holds in each app, asked a few at a time; a throw is a refusal. */
export async function seatsIn<H>(host: UniverseHost<H>, seat: UniverseSeat<H>, apps: readonly ReachedApp[], most: number): Promise<Map<AppAddress, Principal | Refused>> {
  const held = await some(apps, most, async (app) => {
    try {
      return await host.seatIn(seat, app.address);
    } catch {
      return { refused: `${app.name} could not be opened.` } satisfies Refused;
    }
  });
  return new Map(apps.map((app, i) => [app.address, held[i]!]));
}

export type Asked<Q extends AppQuestion> = { readonly answer: AppAnswerTo<Q>; readonly afterMs: number } | { readonly refused: string; readonly afterMs: number } | { readonly slow: true; readonly afterMs: number };

/**
 * ONE APP ASKED, HELD TO ITS DEADLINE. The host's signal aborts at the
 * deadline, and the framework stops waiting then whether or not the host
 * heard it: a slow app is named slow, never waited out.
 */
export async function askWithin<H, Q extends AppQuestion>(host: UniverseHost<H>, seat: UniverseSeat<H>, app: ReachedApp, principal: Principal, question: Q, ms: number, now: () => number = Date.now): Promise<Asked<Q>> {
  const started = now();
  const control = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<"late">((resolve) => {
    timer = setTimeout(() => {
      control.abort(new Error("deadline"));
      resolve("late");
    }, Math.max(0, ms));
  });
  try {
    const got = await Promise.race([host.ask(seat, app.address, principal, question, control.signal).then((answer) => ({ answer })), late]);
    if (got === "late") return { slow: true, afterMs: now() - started };
    if (isRefused(got.answer)) return { refused: got.answer.refused, afterMs: now() - started };
    return { answer: got.answer as AppAnswerTo<Q>, afterMs: now() - started };
  } catch {
    if (control.signal.aborted) return { slow: true, afterMs: now() - started };
    return { refused: `${app.name} could not be read.`, afterMs: now() - started };
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

/* ── the cursor ───────────────────────────────────────────────────────── */

/**
 * WHAT A CALL LEAVES FOR THE NEXT: which query it was, the apps already
 * answered, the slow ones to ask first, and apps that stopped at their
 * budget with the kinds still to look through. Apps are named by short
 * hashes, and reach is walked again on every call, so a cursor never widens it.
 */
export interface Cursor {
  readonly q: string;
  readonly done: readonly string[];
  readonly slow: readonly string[];
  readonly partial: Readonly<Record<string, readonly string[]>>;
}

const toBase64Url = (text: string): string => {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const fromBase64Url = (text: string): string => {
  const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
};

export const writeCursor = (cursor: Cursor): string => toBase64Url(JSON.stringify(cursor));

/** A cursor read back for this query, or a refusal when it is not one, or is another query's. */
export function readCursor(text: string | undefined, q: string): Cursor | Refused | undefined {
  if (text === undefined || text === "") return undefined;
  try {
    const cursor = JSON.parse(fromBase64Url(text)) as Cursor;
    const hashes = (list: unknown) => Array.isArray(list) && list.every((one) => typeof one === "string" && /^[0-9a-f]{8}$/.test(one));
    const names = (list: unknown) => Array.isArray(list) && list.every((one) => typeof one === "string");
    if (typeof cursor !== "object" || cursor === null || !hashes(cursor.done) || !hashes(cursor.slow) || typeof cursor.partial !== "object" || cursor.partial === null || Array.isArray(cursor.partial)) throw new Error("shape");
    if (!Object.entries(cursor.partial).every(([key, kinds]) => /^[0-9a-f]{8}$/.test(key) && names(kinds))) throw new Error("shape");
    if (cursor.q !== q) return { refused: "That cursor belongs to another query: ask again without it." };
    return cursor;
  } catch {
    return { refused: "That cursor could not be read: ask again without it." };
  }
}

/** Apps in the order they are asked: the cursor's slow ones first, then the most recently used, then by address. */
export function inOrder(apps: readonly ReachedApp[], cursor: Cursor | undefined): ReachedApp[] {
  const slow = new Set(cursor?.slow ?? []);
  return [...apps].sort((a, b) => {
    const s = Number(slow.has(keyOf(b))) - Number(slow.has(keyOf(a)));
    if (s !== 0) return s;
    const r = (b.recent ?? "").localeCompare(a.recent ?? "");
    return r !== 0 ? r : a.address.localeCompare(b.address);
  });
}

/** "1 app", "3 apps". */
export const counted = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`;
