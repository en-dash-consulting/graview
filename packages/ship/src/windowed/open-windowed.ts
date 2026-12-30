import { WIRE_PROTOCOL, type AnyGraphNode, type Principal, type RefusalReason } from "@graview/core";
import type { Count } from "@graview/core/storage";
import type { WindowFound, WindowHistory, WindowMayRun, WindowPreview } from "@graview/core/storage/windows";
import { LIVE_PATH, LIVE_SUBPROTOCOL, LIVE_WIRE } from "../live.js";
import { mintTag } from "../live/batches.js";
import type { LiveSocketLike, RemoteBackoff } from "../remote.js";
import { SERVE_KEY } from "../seat-headers.js";
import { seatHeaders } from "../remote.js";
import { WINDOWS_WIRE, type WindowAsked, type WindowClosedReason, type WindowedClientMessage, type WindowedServerMessage, type WindowQuestion } from "../live/windows-wire.js";
import { WindowCache, type WindowCacheOptions, type WindowHandle, type WindowLink } from "./cache.js";

/*
 * `openWindowed` — A PAGE THAT OPENS AN APP A PIECE AT A TIME (Graview HQ
 * feature:f-page-opens-on-windows, piece 7). `openRemote` opens an app by
 * asking for all of what its seat may see and holding it as a store. A very
 * large app, served through its storage port (`portLiveProtocol`), is
 * opened here instead: the page holds the socket, and a `WindowCache` of
 * the windows it has open, each judged for its seat on the server.
 *
 * - It says hello with `windows: 1`, and holds nothing of the app until a
 *   reader opens a window.
 * - It paces what it asks to the welcome's opens and asks a second, and
 *   asks again what the app's limits refused once the server's wait is up.
 * - A socket that drops is opened again after a backoff, and every window
 *   is asked again as it was held, so the server sends what changed since.
 *   So is every window when the server woke knowing none (`resubscribe`).
 * - When the seat changes (`reset`), everything held is let go of and every
 *   window opened afresh as the seat it is now.
 * - Acts are never run here: each is sent under a batch the page names,
 *   and one sent again after its answer was lost is answered as it was
 *   made, never made twice.
 *
 * Browser-safe: it reaches no `node:` builtin.
 */

/** How a windowed page reaches its server now. */
export type WindowedStatus = "connecting" | "online" | "offline" | "closed";

/** The limits the server welcomed this page with: what it paces and holds itself to. */
export interface WindowedLimits {
  readonly windowsPerSocket: number;
  readonly windowPage: number;
  readonly recordNeighbors: number;
  readonly windowOpensPerSecond: number;
  readonly asksPerSecond: number;
}

/** What an act or an undo came to on the server: the batch it landed in, for an undo, and the records it made that the seat is served. */
export interface WindowedAcked {
  readonly batch?: string;
  readonly made: readonly string[];
}

/** An act or an undo refused, in its sentence: nothing landed. `conflict`: a record it names changed since the answer it was offered on, and `ids` says which. */
export class WindowedRefusal extends Error {
  constructor(
    readonly sentence: string,
    readonly reason: RefusalReason | "conflict",
    readonly ids: readonly string[] = [],
    readonly wouldNeed?: readonly string[],
  ) {
    super(sentence);
    this.name = "WindowedRefusal";
  }
}

/** A question the server could not answer, in its sentence. */
export class WindowedAskRefused extends Error {
  constructor(
    readonly sentence: string,
    readonly reason: WindowClosedReason,
  ) {
    super(sentence);
    this.name = "WindowedAskRefused";
  }
}

/** What each question is answered. */
export type WindowedAnswer<Q extends WindowQuestion> = Q extends { readonly q: "count" }
  ? { readonly count: Count }
  : Q extends { readonly q: "page" }
    ? { readonly items: readonly AnyGraphNode[]; readonly cursor?: string; readonly count: Count; readonly asOf: number; readonly partly?: true }
    : Q extends { readonly q: "may" }
      ? WindowMayRun
      : Q extends { readonly q: "find" }
        ? WindowFound
        : Q extends { readonly q: "history" }
          ? WindowHistory
          : never;

/** An act as a page sends it. */
export interface WindowedCall {
  readonly name: string;
  readonly args?: Readonly<Record<string, unknown>>;
}

export interface WindowedOptions extends WindowCacheOptions {
  /** The server, as `openRemote` names it: its HTTP address; the socket opens at `LIVE_PATH` beside it. */
  readonly url: string;
  /** Who the page sits as, where the server believes the seat a page names (a preview on this machine): sent in the socket's address. A host that knows its seat from its own sign-in is handed none. */
  readonly principal?: Principal;
  /** The run's key, for a server that keeps one (`graview serve`, `graview preview`). */
  readonly key?: string;
  /** This page's build, said in its hello (FR-44). */
  readonly build?: string;
  /** The host protocol this page speaks, said in its hello (FR-44). */
  readonly hostProtocol?: number;
  /** How to open the socket: the platform's `WebSocket` by default. */
  readonly socket?: (url: string, headers: Readonly<Record<string, string>>, protocols: readonly string[]) => LiveSocketLike;
  /** Ask for ship's codec by name as the socket's subprotocol (`LIVE_SUBPROTOCOL`): off by default, as `openRemote`'s. */
  readonly subprotocol?: boolean;
  /** How long to wait before each attempt to open the socket again: jittered, from 250 ms to 10 s, unless said. */
  readonly backoff?: RemoteBackoff;
  /** What a page does when the server says it no longer speaks this page's protocol: reloads by default. */
  readonly reloadPage?: () => void;
  /** Told what this could not read or the server said went wrong, with no one waiting on it. */
  readonly onError?: (sentence: string) => void;
}

/** A page's hold on an app served on windows. */
export interface WindowedRemote {
  /** Every window this page holds, and each record once: what a page reads, synchronously. */
  readonly cache: WindowCache;
  /** A window for one reader: the one open for the same ask, or a new one. */
  open(asked: WindowAsked): WindowHandle;
  /** A record as a window holds it now, or nothing. */
  record(id: string): AnyGraphNode | undefined;
  /** A question, answered for the seat and nothing kept: paced to the welcome's asks a second. */
  ask<Q extends WindowQuestion>(question: Q): Promise<WindowedAnswer<Q>>;
  /** What these acts, as one gesture, would do, as the seat would be served it: nothing written. */
  preview(calls: readonly WindowedCall[]): Promise<WindowPreview>;
  /**
   * Acts as one gesture, run on the server. `since`: the `since` of the `may`
   * or `preview` answer they were offered on. Refused offline: nothing new
   * is sent while the server cannot be reached; what was sent before is
   * sent again under its batch once it can, and made once.
   */
  send(calls: readonly WindowedCall[], options?: { readonly since?: string }): Promise<WindowedAcked>;
  /** Takes back batches this seat made. */
  undo(batches: readonly string[]): Promise<WindowedAcked>;
  status(): WindowedStatus;
  onStatus(listener: (status: WindowedStatus) => void): () => void;
  /** The limits the server welcomed this page with, once it has. */
  limits(): WindowedLimits | undefined;
  /** The host's word that it holds the app and takes no changes now (FR-66), or nothing. */
  held(): string | undefined;
  onHeld(listener: (sentence: string | undefined) => void): () => void;
  /** Told each time the seat changed and everything held was let go of, in the server's sentence. */
  onReset(listener: (sentence: string) => void): () => void;
  /** Closes the socket and lets go of everything. */
  close(): void;
}

/** The close code of a socket whose seat the host no longer knows (`SEAT_LOST_CODE` in `./live/sockets.ts`). */
const SEAT_LOST_CODE = 4000;
/** The close code of a socket that kept asking past the app's limits (`BUSY_CODE` in `./live/port-protocol.ts`). */
const BUSY_CODE = 1013;
const OFFLINE = "This page cannot reach the server just now, so nothing new is sent. It tries again on its own.";
const CLOSED = "This page closed its connection to the app.";
/** How long a hello said again after a reset waits for its welcome before the socket is opened again. */
const HELLO_WAIT_MS = 5_000;
const RESET = "Who you are here changed, so what this page was still sending may not have been made. Look again before you make it once more.";
const DEFAULT_LIMITS: WindowedLimits = { windowsPerSocket: 48, windowPage: 200, recordNeighbors: 24, windowOpensPerSecond: 20, asksPerSecond: 10 };

/** A token bucket: `rate` a second, as many at once. */
class Pace {
  private tokens: number;
  private at: number;
  constructor(
    private rate: number,
    private readonly now: () => number,
  ) {
    this.tokens = rate;
    this.at = now();
  }
  set(rate: number): void {
    this.rate = Math.max(0.1, rate);
    this.tokens = Math.min(this.tokens, this.rate);
  }
  /** Takes one, or says how many milliseconds until one is there. */
  take(): number {
    const now = this.now();
    this.tokens = Math.min(this.rate, this.tokens + ((now - this.at) / 1000) * this.rate);
    this.at = now;
    if (this.tokens >= 1) {
      this.tokens -= 1;
      return 0;
    }
    return Math.ceil(((1 - this.tokens) / this.rate) * 1000);
  }
}

interface Waiting<T> {
  readonly message: WindowedClientMessage;
  readonly resolve: (value: T) => void;
  readonly reject: (error: Error) => void;
}

function backoffFor(backoff: RemoteBackoff | undefined, attempt: number): number {
  if (typeof backoff === "function") return Math.max(0, backoff(attempt));
  const { min = 250, max = 10_000, factor = 2 } = backoff ?? {};
  return Math.min(max, min * factor ** attempt) * (0.75 + Math.random() * 0.5);
}

/**
 * OPENS AN APP SERVED ON WINDOWS. The socket opens at once; nothing of the
 * app is held until a reader opens a window.
 */
export function openWindowed(options: WindowedOptions): WindowedRemote {
  const now = options.now ?? (() => Date.now());
  const report = (sentence: string): void => {
    try {
      options.onError?.(sentence);
    } catch {
      // A host's report that throws stops nothing.
    }
  };
  let status: WindowedStatus = "connecting";
  const statusListeners = new Set<(status: WindowedStatus) => void>();
  const become = (next: WindowedStatus): void => {
    if (status === next) return;
    status = next;
    for (const listener of [...statusListeners]) listener(next);
  };
  let holding: string | undefined;
  const heldListeners = new Set<(sentence: string | undefined) => void>();
  const resetListeners = new Set<(sentence: string) => void>();
  let welcomed: WindowedLimits | undefined;
  let socket: LiveSocketLike | undefined;
  let up = false;
  let closed = false;
  let attempts = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const later = (run: () => void, wait: number): void => {
    const timer = setTimeout(() => {
      timers.delete(timer);
      if (!closed) run();
    }, wait);
    timers.add(timer);
  };

  /*
   * WHAT IS ASKED, PACED. Opens (a window, a part, a next page) and
   * questions each wait their turn under the welcome's rates, so a page that
   * reopens many windows at once is never turned away for asking too fast.
   * A close goes at once: it asks nothing.
   */
  const opens = new Pace(DEFAULT_LIMITS.windowOpensPerSecond, now);
  const asks = new Pace(DEFAULT_LIMITS.asksPerSecond, now);
  const queued: { readonly pace: Pace; readonly message: WindowedClientMessage; readonly key?: string }[] = [];
  let pumping: ReturnType<typeof setTimeout> | undefined;
  const pump = (): void => {
    if (pumping !== undefined) return;
    while (queued.length > 0 && up) {
      const next = queued[0]!;
      const wait = next.pace.take();
      if (wait > 0) {
        pumping = setTimeout(() => {
          pumping = undefined;
          pump();
        }, wait);
        return;
      }
      queued.shift();
      sendNow(next.message);
    }
  };
  const sendNow = (message: WindowedClientMessage): void => {
    if (!socket || !up) return;
    try {
      socket.send(JSON.stringify(message));
    } catch {
      // The close that follows decides what happens next.
    }
  };
  /** Queued under its pace; one queued under the same key (a window's part) is replaced, so a window is asked once. */
  const enqueue = (pace: Pace, message: WindowedClientMessage, key?: string): void => {
    if (key !== undefined) {
      const at = queued.findIndex((one) => one.key === key);
      if (at >= 0) queued.splice(at, 1);
    }
    queued.push({ pace, message, ...(key !== undefined ? { key } : {}) });
    pump();
  };

  const link: WindowLink = {
    open(wid, window, part, held) {
      enqueue(opens, { t: "open", wid, window, ...(held ? { held } : {}), ...(part !== undefined ? { part } : {}) }, `${wid}\u0000${part ?? 0}`);
    },
    more(wid, window, part) {
      // Asked as the part it is, so a server that slept or reset holds it as that part too.
      enqueue(opens, { t: "open", wid, window, part }, `${wid}\u0000${part}`);
    },
    close(wid) {
      // What was queued of it is not asked.
      for (let at = queued.length - 1; at >= 0; at--) if (queued[at]!.key?.startsWith(`${wid}\u0000`)) queued.splice(at, 1);
      sendNow({ t: "close", wid });
    },
  };
  const cache = new WindowCache(link, options);

  /*
   * ACTS AND QUESTIONS IN FLIGHT. An act keeps the batch the page named for
   * it until it is answered: sent again on every socket until then, it is
   * made once. A question is asked again on a new socket too; it changes
   * nothing.
   */
  const tag = mintTag();
  let batches = 0;
  let cids = 0;
  const cidOf = (): string => `c${(++cids).toString(36)}`;
  const calls = new Map<string, Waiting<WindowedAcked>>();
  const questions = new Map<string, Waiting<unknown>>();

  const askNow = <T>(message: WindowedClientMessage & { readonly cid: string }): Promise<T> =>
    new Promise<T>((resolve, reject) => {
      if (closed) return reject(new WindowedAskRefused(CLOSED, "refused"));
      questions.set(message.cid, { message, resolve: resolve as (value: unknown) => void, reject });
      if (up) enqueue(asks, message, `q\u0000${message.cid}`);
    });

  const changeNow = (message: WindowedClientMessage & { readonly cid: string }): Promise<WindowedAcked> =>
    new Promise<WindowedAcked>((resolve, reject) => {
      if (closed) return reject(new WindowedRefusal(CLOSED, "unavailable"));
      if (status === "offline") return reject(new WindowedRefusal(OFFLINE, "unavailable"));
      calls.set(message.cid, { message, resolve, reject });
      if (up) sendNow(message);
    });

  const hear = (message: WindowedServerMessage): void => {
    switch (message.t) {
      case "welcome": {
        // Welcomed as another seat than the windows were held for (a new sign-in on a new socket): everything let go of first, before anything is asked.
        if (message.seat !== undefined && seatSaid !== undefined && message.seat !== seatSaid) resetHeld(RESET);
        if (message.seat !== undefined) seatSaid = message.seat;
        if (helloTimer !== undefined) clearTimeout(helloTimer);
        helloTimer = undefined;
        up = true;
        attempts = 0;
        welcomed = message.limits ?? DEFAULT_LIMITS;
        opens.set(welcomed.windowOpensPerSecond);
        asks.set(welcomed.asksPerSecond);
        cache.limitTo({ windowPage: welcomed.windowPage, recordNeighbors: welcomed.recordNeighbors });
        holding = message.held;
        for (const listener of [...heldListeners]) listener(holding);
        become("online");
        // Every window asked again as it was held, then every act and question not yet answered, in order.
        queued.length = 0;
        cache.reopenAll();
        for (const waiting of calls.values()) sendNow(waiting.message);
        for (const [cid, waiting] of questions) enqueue(asks, waiting.message, `q\u0000${cid}`);
        return;
      }
      case "window":
        return cache.heard(message);
      case "closed":
        return cache.refused(message.wid, message.part, message.reason, message.sentence, message.retryAfter, later);
      case "resubscribe":
        // Said hello again after a reset: the welcome opens every window.
        if (!up) return;
        queued.length = 0;
        cache.reopenAll();
        for (const [cid, waiting] of questions) enqueue(asks, waiting.message, `q\u0000${cid}`);
        return;
      case "reset": {
        seatSaid = undefined;
        // Nothing more is asked until the server welcomes the page again, as the seat it is now: it makes no change sent before.
        up = false;
        resetHeld(message.sentence);
        sayHello();
        // A hello the server could not answer just then: the socket opened again, which says hello afresh.
        if (helloTimer !== undefined) clearTimeout(helloTimer);
        helloTimer = setTimeout(() => {
          helloTimer = undefined;
          if (!up && !closed) socket?.close(1000, "No welcome.");
        }, HELLO_WAIT_MS);
        return;
      }
      case "answer": {
        const waiting = questions.get(message.cid);
        if (!waiting) return;
        if ("ok" in message && message.ok === false) {
          // Over the app's limits: asked again after the wait.
          if (message.reason === "limit") return later(() => questions.has(message.cid) && enqueue(asks, waiting.message, `q\u0000${message.cid}`), Math.max(50, message.retryAfter ?? 1000));
          questions.delete(message.cid);
          return waiting.reject(new WindowedAskRefused(message.sentence, message.reason));
        }
        questions.delete(message.cid);
        const { t: _t, cid: _cid, q: _q, ...answer } = message as typeof message & { q: string };
        return waiting.resolve(answer);
      }
      case "ack": {
        const waiting = calls.get(message.cid);
        if (!waiting) return;
        calls.delete(message.cid);
        return waiting.resolve({ ...(message.batch !== undefined ? { batch: message.batch } : {}), made: message.made ?? [] });
      }
      case "refused": {
        const waiting = calls.get(message.cid);
        if (!waiting) return;
        calls.delete(message.cid);
        return waiting.reject(new WindowedRefusal(message.sentence, message.reason, [], message.wouldNeed));
      }
      case "conflict": {
        const waiting = calls.get(message.cid);
        if (!waiting) return;
        calls.delete(message.cid);
        return waiting.reject(new WindowedRefusal(message.sentence, "conflict", message.ids));
      }
      case "busy": {
        const cid = message.cid;
        if (cid === undefined) return;
        const waiting = calls.get(cid);
        if (waiting) later(() => calls.has(cid) && sendNow(waiting.message), Math.max(0, message.retryAfter));
        return;
      }
      case "held":
        holding = message.sentence ?? undefined;
        for (const listener of [...heldListeners]) listener(holding);
        return;
      case "reload":
        (options.reloadPage ?? pageReload)();
        return;
      case "error":
        if (message.reopen) {
          // The host no longer knows this socket's seat: everything let go of, and a new socket opened, which reads who the page is again.
          seatLost = true;
          socket?.close(SEAT_LOST_CODE, "Seat lost.");
        } else report(message.sentence);
        return;
      default:
        return;
    }
  };

  /** The socket closed with the seat lost: the next welcome opens every window afresh. */
  let seatLost = false;
  function sayHello(): void {
    try {
      socket?.send(JSON.stringify({ t: "hello", windows: WINDOWS_WIRE, protocol: WIRE_PROTOCOL, wire: LIVE_WIRE, ...(options.build ? { build: options.build.slice(0, 64) } : {}), ...(options.hostProtocol !== undefined ? { hostProtocol: options.hostProtocol } : {}) } satisfies WindowedClientMessage));
    } catch {
      // The close that follows decides what happens next.
    }
  }
  /** Waiting for the welcome to a hello said again after a reset. */
  let helloTimer: ReturnType<typeof setTimeout> | undefined;
  /** Who the server last welcomed this page as, as its digest. */
  let seatSaid: string | undefined;
  /** Everything held let go of, and what was sent as the seat before not made as the seat after. */
  function resetHeld(sentence: string): void {
    queued.length = 0;
    for (const [cid, waiting] of calls) {
      calls.delete(cid);
      waiting.reject(new WindowedRefusal(RESET, "unavailable"));
    }
    cache.reset();
    for (const listener of [...resetListeners]) listener(sentence);
  }

  const address = (): string => {
    const base = options.url.replace(/^http/, "ws").replace(/\/$/, "");
    const url = new URL(`${base}${LIVE_PATH}`);
    for (const [name, value] of Object.entries(seatHeaders(options.principal))) url.searchParams.set(name, value);
    if (options.key !== undefined) url.searchParams.set(SERVE_KEY.param, options.key);
    return url.toString();
  };
  const platformSocket = (url: string, protocols: readonly string[]): LiveSocketLike => {
    const Socket = (globalThis as { WebSocket?: new (url: string, protocols?: string | string[]) => LiveSocketLike }).WebSocket;
    if (!Socket) throw new Error("This runtime has no WebSocket.");
    return protocols.length > 0 ? new Socket(url, [...protocols]) : new Socket(url);
  };

  const connect = (): void => {
    if (closed) return;
    const url = address();
    const protocols = options.subprotocol ? [LIVE_SUBPROTOCOL] : [];
    let made: LiveSocketLike;
    try {
      made = options.socket ? options.socket(url, {}, options.subprotocol ? [LIVE_SUBPROTOCOL] : []) : platformSocket(url, protocols);
    } catch {
      return reconnect();
    }
    socket = made;
    made.onopen = () => {
      if (socket !== made) return;
      sayHello();
    };
    made.onmessage = (event) => {
      if (socket !== made) return;
      let message: WindowedServerMessage;
      try {
        message = JSON.parse(String(event.data)) as WindowedServerMessage;
      } catch {
        return;
      }
      if (typeof message !== "object" || message === null) return;
      try {
        hear(message);
      } catch (error) {
        report(error instanceof Error ? error.message : String(error));
      }
    };
    made.onclose = (event) => {
      if (socket !== made) return;
      socket = undefined;
      const wasUp = up;
      up = false;
      if (pumping !== undefined) (clearTimeout(pumping), (pumping = undefined));
      if (helloTimer !== undefined) (clearTimeout(helloTimer), (helloTimer = undefined));
      queued.length = 0;
      if (closed) return;
      if (event?.code === SEAT_LOST_CODE || seatLost) {
        seatLost = false;
        seatSaid = undefined;
        resetHeld(RESET);
      } else cache.waiting();
      if (wasUp) become("offline");
      if (event?.code === BUSY_CODE) attempts = Math.max(attempts, 3);
      reconnect();
    };
    made.onerror = () => {
      // The close follows; that is where reconnecting is decided.
    };
  };
  const reconnect = (): void => {
    if (closed) return;
    const wait = backoffFor(options.backoff, attempts);
    attempts++;
    retry = setTimeout(connect, wait);
  };
  connect();

  return {
    cache,
    open: (asked) => cache.open(asked),
    record: (id) => cache.record(id),
    ask: (question) => askNow({ t: "ask", cid: cidOf(), q: question }),
    preview: (sent) => askNow({ t: "preview", cid: cidOf(), calls: sent.map((call) => ({ name: call.name, ...(call.args ? { args: call.args } : {}) })) }),
    send: (sent, said = {}) =>
      changeNow({ t: "call", cid: cidOf(), calls: sent.map((call) => ({ name: call.name, ...(call.args ? { args: call.args } : {}) })), ...(said.since !== undefined ? { since: said.since } : {}), batch: `batch:${tag}:${++batches}` }),
    undo: (taken) => changeNow({ t: "undo", cid: cidOf(), batches: [...taken], batch: `undo:${tag}:${++batches}` }),
    status: () => status,
    onStatus(listener) {
      statusListeners.add(listener);
      return () => void statusListeners.delete(listener);
    },
    limits: () => welcomed,
    held: () => holding,
    onHeld(listener) {
      heldListeners.add(listener);
      return () => void heldListeners.delete(listener);
    },
    onReset(listener) {
      resetListeners.add(listener);
      return () => void resetListeners.delete(listener);
    },
    close() {
      if (closed) return;
      closed = true;
      if (retry !== undefined) clearTimeout(retry);
      if (pumping !== undefined) clearTimeout(pumping);
      if (helloTimer !== undefined) clearTimeout(helloTimer);
      for (const timer of timers) clearTimeout(timer);
      timers.clear();
      queued.length = 0;
      const made = socket;
      socket = undefined;
      up = false;
      try {
        made?.close(1000, "Closed by the page.");
      } catch {
        // Already closing.
      }
      for (const [cid, waiting] of calls) (calls.delete(cid), waiting.reject(new WindowedRefusal(CLOSED, "unavailable")));
      for (const [cid, waiting] of questions) (questions.delete(cid), waiting.reject(new WindowedAskRefused(CLOSED, "refused")));
      cache.clear();
      become("closed");
    },
  };
}

/** The page's own reload, where there is a page. */
function pageReload(): void {
  (globalThis as { location?: { reload?: () => void } }).location?.reload?.();
}
