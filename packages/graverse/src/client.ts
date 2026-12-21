import type { AppAddress, AppCloud, EverywhereEvent, FolderLook, ManagedApp, Refused, ScanEvent, UniverseDescription } from "@graview/hub/runtime";

/*
 * WHAT THE PAGE ASKS THE HUB (Graview HQ feature:f-graverse-page): the
 * universe described, one app's cloud, and a find read one app's answer at
 * a time as each arrives. The page is served by the hub, so every request
 * goes to its own origin with the cookie the hub gave it; nothing here
 * holds a key.
 */

/** What the hub said to a change of its apps: done or not, in a sentence. */
export interface HubSaid {
  readonly ok: boolean;
  readonly said: string;
  readonly address?: AppAddress;
}

export interface GraverseClient {
  describe(options?: { readonly after?: string }): Promise<UniverseDescription | Refused>;
  cloud(app: AppAddress, signal?: AbortSignal): Promise<AppCloud | Refused>;
  find(query: string, options?: { readonly cursor?: string; readonly signal?: AbortSignal }): AsyncIterable<EverywhereEvent>;
  /** The apps registered with the hub, and their checkouts. */
  apps(): Promise<{ readonly apps: readonly ManagedApp[]; readonly home?: string } | Refused>;
  /** A folder looked at before it is added: the address it lands at. Nothing is written. */
  look(path: string, options?: { readonly space?: string; readonly signal?: AbortSignal }): Promise<FolderLook | Refused>;
  /** Registers a folder: this reads and runs its declaration, on the hub. */
  add(path: string, options?: { readonly space?: string; readonly sameApp?: boolean }): Promise<HubSaid>;
  /** Removes an app by its address, or one checkout of it by its folder. */
  remove(target: { readonly address: AppAddress } | { readonly path: string }): Promise<HubSaid>;
  /** Makes a checkout the current one of its app. */
  use(path: string): Promise<HubSaid>;
  /** Finds the Graview apps in the folders named, one line at a time; the signal stops it. */
  scan(roots: readonly string[], signal?: AbortSignal): AsyncIterable<ScanEvent>;
  /**
   * One of the Graverse's tools, by name, as the person at the page (Graview
   * HQ feature:f-graverse-app-and-plans): what is kept across apps, and
   * plans. The same tools an agent is given; the answer carries `said`.
   */
  graverse<T>(tool: string, args: Readonly<Record<string, unknown>>): Promise<(T & { readonly said: string }) | Refused>;
}

/**
 * A refusal that may pass: the hub not reached, or failing (5xx). The page
 * keeps what it drew through one, and forgets what it kept only for a
 * refusal of the seat itself. A host's own client that says nothing of it
 * is taken at its word: every refusal is the seat's.
 */
export type Passing = Refused & { readonly passing?: true };
export const isPassing = (answer: unknown): boolean => typeof answer === "object" && answer !== null && (answer as Passing).passing === true;

const refusedOf = (status: number, body: unknown): Passing => {
  const said = typeof body === "object" && body !== null && typeof (body as { refused?: unknown }).refused === "string" ? (body as Refused) : { refused: `The hub answered ${status}.` };
  return status >= 500 ? { ...said, passing: true } : said;
};

async function post<T>(fetcher: typeof fetch, url: string, body: unknown, unreached: string, signal?: AbortSignal): Promise<T | Refused> {
  try {
    const answered = await fetcher(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin", ...(signal ? { signal } : {}) });
    const parsed = (await answered.json().catch(() => null)) as unknown;
    if (!answered.ok || parsed === null) return refusedOf(answered.status, parsed);
    return parsed as T;
  } catch (error) {
    if (signal?.aborted) throw error;
    return { refused: unreached, passing: true } as Passing;
  }
}

/** What the page says when the hub does not answer at all; a host says its own (`HubClientWords`). */
export const HUB_UNREACHED = "The hub could not be reached. Is it still running? graview hub status says.";

/** The client's own words, for a host that serves these routes itself (Graview HQ feature:f-graverse-page-hosted-options). */
export interface HubClientWords {
  /** Said when the host could not be reached at all: `HUB_UNREACHED` unless told. */
  readonly unreachable?: string;
}

/** One line of JSON at a time from a response, as each arrives; a line may arrive in pieces. */
async function* linesOf<T>(answered: Response): AsyncIterable<T> {
  const reader = answered.body!.getReader();
  const decoder = new TextDecoder();
  let held = "";
  for (;;) {
    let chunk: ReadableStreamReadResult<Uint8Array>;
    try {
      chunk = await reader.read();
    } catch {
      return;
    }
    held += decoder.decode(chunk.value ?? new Uint8Array(), { stream: !chunk.done });
    let line: number;
    while ((line = held.indexOf("\n")) !== -1) {
      const text = held.slice(0, line).trim();
      held = held.slice(line + 1);
      if (text) yield JSON.parse(text) as T;
    }
    if (chunk.done) break;
  }
  if (held.trim()) yield JSON.parse(held) as T;
}

/** A change asked of the hub, its answer said in a sentence. */
async function change(fetcher: typeof fetch, url: string, init: RequestInit, unreached: string): Promise<HubSaid> {
  try {
    const answered = await fetcher(url, { ...init, credentials: "same-origin" });
    const body = (await answered.json().catch(() => null)) as { said?: unknown; address?: unknown } | null;
    const said = typeof body?.said === "string" ? body.said : `The hub answered ${answered.status}.`;
    return { ok: answered.ok, said, ...(typeof body?.address === "string" ? { address: body.address as AppAddress } : {}) };
  } catch {
    return { ok: false, said: unreached };
  }
}

/** The hub at `base` (the page's own origin unless told), asked with `fetcher`, saying `words` where it has its own. */
export function hubClient(base = "", fetcher: typeof fetch = (...args) => fetch(...args), words: HubClientWords = {}): GraverseClient {
  const at = (path: string) => `${base.replace(/\/$/, "")}${path}`;
  const unreached = words.unreachable ?? HUB_UNREACHED;
  return {
    describe: (options = {}) => post<UniverseDescription>(fetcher, at("/universe/describe"), options.after ? { after: options.after } : {}, unreached),
    cloud: (app, signal) => post<AppCloud>(fetcher, at("/universe/cloud"), { app }, unreached, signal),
    async *find(query, options = {}) {
      let answered: Response;
      try {
        answered = await fetcher(at("/universe/find"), {
          method: "POST",
          headers: { "content-type": "application/json", accept: "application/x-ndjson" },
          body: JSON.stringify({ query, ...(options.cursor ? { cursor: options.cursor } : {}) }),
          credentials: "same-origin",
          ...(options.signal ? { signal: options.signal } : {}),
        });
      } catch (error) {
        if (options.signal?.aborted) return;
        yield { type: "call-refused", refused: { refused: unreached } };
        void error;
        return;
      }
      if (!answered.ok || !answered.body) {
        yield { type: "call-refused", refused: refusedOf(answered.status, await answered.json().catch(() => null)) };
        return;
      }
      // One event a line; a line may arrive in pieces.
      const reader = answered.body.getReader();
      const decoder = new TextDecoder();
      let held = "";
      for (;;) {
        let chunk: ReadableStreamReadResult<Uint8Array>;
        try {
          chunk = await reader.read();
        } catch {
          return;
        }
        held += decoder.decode(chunk.value ?? new Uint8Array(), { stream: !chunk.done });
        let line: number;
        while ((line = held.indexOf("\n")) !== -1) {
          const text = held.slice(0, line).trim();
          held = held.slice(line + 1);
          if (text) yield JSON.parse(text) as EverywhereEvent;
        }
        if (chunk.done) break;
      }
      if (held.trim()) yield JSON.parse(held) as EverywhereEvent;
    },
    async apps() {
      try {
        const answered = await fetcher(at("/hub/apps"), { headers: { accept: "application/json" }, credentials: "same-origin" });
        const body = (await answered.json().catch(() => null)) as { apps?: ManagedApp[]; home?: unknown } | null;
        return answered.ok && Array.isArray(body?.apps) ? { apps: body.apps, ...(typeof body.home === "string" ? { home: body.home } : {}) } : { refused: `The hub answered ${answered.status}.` };
      } catch {
        return { refused: unreached };
      }
    },
    async look(path, options = {}) {
      try {
        const answered = await fetcher(at("/hub/look"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path, ...(options.space ? { space: options.space } : {}) }), credentials: "same-origin", ...(options.signal ? { signal: options.signal } : {}) });
        const body = (await answered.json().catch(() => null)) as (FolderLook | { refused?: string; said?: string }) | null;
        if (answered.ok && body && "address" in body) return body;
        return { refused: (body && "refused" in body && body.refused) || (body && "said" in body && body.said) || `The hub answered ${answered.status}.` };
      } catch (error) {
        if (options.signal?.aborted) throw error;
        return { refused: unreached };
      }
    },
    add: (path, options = {}) => change(fetcher, at("/hub/apps"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path, ...(options.space ? { space: options.space } : {}), ...(options.sameApp ? { sameApp: true } : {}) }) }, unreached),
    remove: (target) => change(fetcher, at(`/hub/apps?${"address" in target ? `address=${encodeURIComponent(target.address)}` : `path=${encodeURIComponent(target.path)}`}`), { method: "DELETE" }, unreached),
    use: (path) => change(fetcher, at("/hub/use"), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ path }) }, unreached),
    graverse: (tool, args) => post(fetcher, at("/universe/graverse"), { tool, args }, unreached),
    async *scan(roots, signal) {
      let answered: Response;
      try {
        answered = await fetcher(at("/hub/scan"), { method: "POST", headers: { "content-type": "application/json", accept: "application/x-ndjson" }, body: JSON.stringify({ roots }), credentials: "same-origin", ...(signal ? { signal } : {}) });
      } catch {
        if (signal?.aborted) return;
        yield { type: "refused", root: "", said: unreached };
        return;
      }
      if (!answered.ok || !answered.body) {
        const body = (await answered.json().catch(() => null)) as { said?: string } | null;
        yield { type: "refused", root: "", said: body?.said ?? `The hub answered ${answered.status}.` };
        return;
      }
      yield* linesOf<ScanEvent>(answered);
    },
  };
}
