import type { AppAddress, AppCloud, EverywhereEvent, Refused, UniverseDescription } from "@graview/hub/runtime";

/*
 * WHAT THE PAGE ASKS THE HUB (Graview HQ feature:f-graverse-page): the
 * universe described, one app's cloud, and a find read one app's answer at
 * a time as each arrives. The page is served by the hub, so every request
 * goes to its own origin with the cookie the hub gave it; nothing here
 * holds a key.
 */

export interface GraverseClient {
  describe(options?: { readonly after?: string }): Promise<UniverseDescription | Refused>;
  cloud(app: AppAddress, signal?: AbortSignal): Promise<AppCloud | Refused>;
  find(query: string, options?: { readonly cursor?: string; readonly signal?: AbortSignal }): AsyncIterable<EverywhereEvent>;
}

const refusedOf = (status: number, body: unknown): Refused =>
  typeof body === "object" && body !== null && typeof (body as { refused?: unknown }).refused === "string" ? (body as Refused) : { refused: `The hub answered ${status}.` };

async function post<T>(fetcher: typeof fetch, url: string, body: unknown, signal?: AbortSignal): Promise<T | Refused> {
  try {
    const answered = await fetcher(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin", ...(signal ? { signal } : {}) });
    const parsed = (await answered.json().catch(() => null)) as unknown;
    if (!answered.ok || parsed === null) return refusedOf(answered.status, parsed);
    return parsed as T;
  } catch (error) {
    if (signal?.aborted) throw error;
    return { refused: "The hub could not be reached. Is it still running? graview hub status says." };
  }
}

/** The hub at `base` (the page's own origin unless told), asked with `fetcher`. */
export function hubClient(base = "", fetcher: typeof fetch = (...args) => fetch(...args)): GraverseClient {
  const at = (path: string) => `${base.replace(/\/$/, "")}${path}`;
  return {
    describe: (options = {}) => post<UniverseDescription>(fetcher, at("/universe/describe"), options.after ? { after: options.after } : {}),
    cloud: (app, signal) => post<AppCloud>(fetcher, at("/universe/cloud"), { app }, signal),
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
        yield { type: "call-refused", refused: { refused: "The hub could not be reached. Is it still running? graview hub status says." } };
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
  };
}
