import type { ViewerState } from "@graview/core";
import { useSyncExternalStore } from "react";

/*
 * WHERE A PERSON HAS READ UP TO, IN EACH ROOM (Graview HQ
 * feature:f-chat-rooms): one marker a room or thread — the instant of the
 * last message they saw there — kept the way any per-viewer value is, by
 * the host's `viewerState` under `graview:rooms`, and in this browser where
 * a host keeps none (for the visit, where it cannot keep anything). What
 * the bell's unread count reads, and what a room's
 * page moves as it is read. Never in the graph, the log or an export.
 */

/** The view name the markers are kept under (`ROOMS_READ_STATE` on `@graview/core/rooms`). */
const VIEW = "graview:rooms";
/** The page's own events that mean it is shown again (with `visibilitychange` to visible on the document). */
const SHOWN_ON = ["pageshow", "focus", "online"] as const;
/** Several show events fire together: while a read is out, and this long after it answers, another is not asked for. */
const AGAIN_AFTER_MS = 250;
/** A read out longer than this is taken as lost, so a host that never answers does not stop the next. */
const LOST_AFTER_MS = 10_000;

export interface RoomReads {
  /** Every marker, by room key (`room`, or `room@record`). */
  get(): Readonly<Record<string, string>>;
  /** Moves a marker forward to `at`; never back. */
  mark(key: string, at: string): void;
  /** Told when a marker moves. While anyone listens, the markers are read again each time the page is shown. */
  subscribe(listener: () => void): () => void;
  /** Stops reading the markers again on the page's show events, and forgets this store: the next `roomReadsFor` makes a fresh one. */
  dispose(): void;
}

const BY_STATE = new WeakMap<object, Map<string, RoomReads>>();
const VISIT: Record<string, RoomReads> = {};

/** The markers of one person, kept by this host (or for the visit), shared by every part of the page that reads them. */
export function roomReadsFor(viewerState: ViewerState | undefined, person: string | undefined): RoomReads {
  const who = person ?? "";
  if (!viewerState) return (VISIT[who] ??= made(browserKept(who), () => delete VISIT[who]));
  let held = BY_STATE.get(viewerState);
  if (!held) BY_STATE.set(viewerState, (held = new Map()));
  let reads = held.get(who);
  if (!reads) held.set(who, (reads = made(viewerState, () => held.delete(who))));
  return reads;
}

/** This browser's own keeping, as a viewer state: a per-viewer convenience, never shared, and nothing when the browser keeps nothing. */
function browserKept(who: string): ViewerState | undefined {
  const key = (view: string) => `graview:${view}:${who}`;
  try {
    if (typeof localStorage === "undefined") return undefined;
    localStorage.getItem(key(VIEW));
  } catch {
    return undefined;
  }
  return {
    async read(view) {
      try {
        return JSON.parse(localStorage.getItem(key(view)) ?? "{}") as Record<string, string>;
      } catch {
        return {};
      }
    },
    async write(view, field, value) {
      try {
        const held = JSON.parse(localStorage.getItem(key(view)) ?? "{}") as Record<string, string>;
        if (value === null) delete held[field];
        else held[field] = value;
        localStorage.setItem(key(view), JSON.stringify(held));
      } catch {
        // Not kept: the marker holds for the visit.
      }
      return { ok: true };
    },
  };
}

function made(viewerState: ViewerState | undefined, forget: () => void): RoomReads {
  let marks: Readonly<Record<string, string>> = {};
  const listeners = new Set<() => void>();
  const told = () => {
    for (const listener of listeners) listener();
  };
  let asked = Number.NEGATIVE_INFINITY;
  let answered = Number.NEGATIVE_INFINITY;
  let disposed = false;
  /** The host's markers, merged in: a marker only ever moves forward, so a read that answers late, or a page that marked meanwhile, never takes one back. */
  const read = () => {
    if (!viewerState) return;
    const at = (asked = Date.now());
    void viewerState.read(VIEW).then(
      (kept) => {
        if (asked === at) answered = Date.now();
        let merged: Record<string, string> | undefined;
        for (const [key, at] of Object.entries(kept ?? {})) {
          if (typeof at !== "string" || (marks[key] !== undefined && marks[key]! >= at)) continue;
          (merged ??= { ...marks })[key] = at;
        }
        if (!merged) return;
        marks = merged;
        told();
      },
      () => void (asked === at && (answered = Date.now())),
    );
  };
  read();
  /*
   * READ AGAIN WHEN THE PAGE IS SHOWN AGAIN (Graview HQ
   * feature:f-room-reads-follow-other-pages). A page left open — a phone's
   * app across a switch, a browser tab — never heard of a room read on
   * another device: the host's viewer state is read, never pushed, and the
   * live socket carries none of it. So the markers are read again when the
   * page is shown (`visibilitychange` to visible, `pageshow`, `focus`) and
   * when the browser is back `online`. A served store's own reconnect (its
   * socket dropped while the network stayed up) is not handed to the page,
   * so it is heard only at the next show. A show fires several of these at
   * once: one read, out or just answered, answers them all.
   */
  const shown = () => {
    if (disposed || (typeof document !== "undefined" && document.visibilityState === "hidden")) return;
    const now = Date.now();
    const out = asked > answered && now - asked < LOST_AFTER_MS;
    if (out || now - answered < AGAIN_AFTER_MS) return;
    read();
  };
  let listening = false;
  const listen = (on: boolean) => {
    if (!viewerState || on === listening || (on && disposed) || typeof window === "undefined") return;
    listening = on;
    const way = on ? "addEventListener" : "removeEventListener";
    for (const event of SHOWN_ON) window[way](event, shown);
    if (typeof document !== "undefined") document[way]("visibilitychange", shown);
  };
  return {
    get: () => marks,
    mark(key, at) {
      if (marks[key] !== undefined && marks[key]! >= at) return;
      marks = { ...marks, [key]: at };
      told();
      void viewerState?.write(VIEW, key, at).catch(() => undefined);
    },
    subscribe(listener) {
      listeners.add(listener);
      if (!listening) {
        // Nobody was listening while the page went on: what is kept may have moved meanwhile.
        listen(true);
        shown();
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) listen(false);
      };
    },
    dispose() {
      disposed = true;
      listen(false);
      forget();
    },
  };
}

/** The markers, as they move. */
export function useRoomReads(reads: RoomReads): Readonly<Record<string, string>> {
  return useSyncExternalStore(reads.subscribe, reads.get, reads.get);
}
