import { roomsOn, seatKeyOf, type AnySchema, type Principal, type Store } from "@graview/core";
import { askerOfReader, readsSharedTalk } from "./asker-of-reader.js";
import { toolStyle } from "@graview/primitives/pages";
import { createContext, useCallback, useContext, useSyncExternalStore, type CSSProperties } from "react";
import { createPortal } from "react-dom";

/*
 * TALK, BESIDE ANY FACE (Graview HQ feature:f-talk-to-the-app): the door to
 * the docked conversations panel — one button on the bar, "Talk" — and what
 * the face shares while it is open: which conversation is chosen and the
 * records it touched, which the Map lights and the Page marks. Small and
 * drawn with the page; the panel itself (`talk-panel.tsx`) and the light it
 * casts on the Map (`talk-light.tsx`) are fetched when it is first opened.
 */

/** What the panel holds open, read by every face beside it. */
export interface TalkState {
  readonly open: boolean;
  /** The conversation chosen in the panel (`roomKey`), or null while it lists them. */
  readonly chosen: string | null;
  /** The records the chosen conversation touched, as this seat may see them: what the Map lights and the Page marks. */
  readonly lit: readonly string[];
  /** The record the panel was opened about, which its "About this" filter starts on. */
  readonly about: string | null;
  /** Each time the panel is asked open: asked again while it is open, the keyboard goes back into it. */
  readonly asked: number;
}

export interface TalkDock {
  get(): TalkState;
  subscribe(listener: () => void): () => void;
  /** Opens the panel: on a conversation, or about a record. */
  open(opening?: { readonly chosen?: string | null; readonly about?: string | null }): void;
  close(): void;
  /** A conversation chosen (or none, back to the list), with the records it touched. */
  choose(chosen: string | null, lit: readonly string[]): void;
  /** The records lit, as what they touched moves. */
  light(lit: readonly string[]): void;
}

const CLOSED: TalkState = { open: false, chosen: null, lit: [], about: null, asked: 0 };
const same = (a: readonly string[], b: readonly string[]): boolean => a.length === b.length && a.every((one, at) => one === b[at]);

/** One panel's state for one face. */
export function createTalkDock(): TalkDock {
  let state = CLOSED;
  const listeners = new Set<() => void>();
  const set = (next: TalkState) => {
    if (next === state) return;
    state = next;
    for (const listener of [...listeners]) listener();
  };
  return {
    get: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    open(opening = {}) {
      const chosen = opening.chosen !== undefined ? opening.chosen : state.chosen;
      // About the record it was opened for, or — unsaid — the one the page is on.
      set({ open: true, chosen, lit: chosen === state.chosen ? state.lit : [], about: opening.about ?? null, asked: state.asked + 1 });
    },
    close() {
      set({ ...CLOSED, asked: state.asked });
    },
    choose(chosen, lit) {
      if (chosen === state.chosen && same(lit, state.lit)) return;
      set({ ...state, chosen, lit });
    },
    light(lit) {
      if (same(lit, state.lit)) return;
      set({ ...state, lit });
    },
  };
}

export const TalkDockContext = createContext<TalkDock | null>(null);
/** The face's talk panel, where the face offers one. */
export const useTalkDock = (): TalkDock | null => useContext(TalkDockContext);

const NOTHING = () => () => undefined;
/** What the panel holds, as it moves; closed where the face offers no panel. */
export function useTalkState(dock: TalkDock | null): TalkState {
  return useSyncExternalStore(dock ? dock.subscribe : NOTHING, dock ? dock.get : () => CLOSED, dock ? dock.get : () => CLOSED);
}

/**
 * WHETHER A FACE OFFERS TALK: chat is on, and the app has a room — its own,
 * or the ones its host supplies (`talk`). With chat off, or no room and no
 * talk, there is no Talk on the bar and no panel; the host's own support
 * chat ("Chat with …") is the host's either way.
 */
// Not on a read-only store, where nothing can be said (Graview HQ feature:f-embed-read-only-mount).
export const talkOffered = (store: Store<AnySchema>): boolean => !store.readOnly && Object.keys(roomsOn(store) ?? {}).length > 0;

/*
 * THE ROOM THE PANEL TAKES, read by the faces beside it: its width at the
 * window's right on a desk, its height over a phone's foot, or 0 while it
 * is put away. Written by the panel itself (`talk-light.tsx`, fetched with
 * it); read here, so a face lays out beside it without fetching the panel.
 */
export const talkRoom = { dock: 0, sheet: 0 };
/** The width the docked panel takes from the window's right, or 0. */
export const talkDockWidth = (): number => talkRoom.dock;
/** How tall the Talk sheet stands over a phone's foot, or 0: the face above it lays out in what is left. */
export const talkSheetHeight = (): number => talkRoom.sheet;

/** The panel's mark: two speech bubbles, one answering the other. */
export function TalkMark({ size = 18 }: { readonly size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" aria-hidden="true" focusable="false">
      <path d="M3 4.5A1.5 1.5 0 0 1 4.5 3h7A1.5 1.5 0 0 1 13 4.5v4A1.5 1.5 0 0 1 11.5 10H7l-3 2.5V10h0.5A1.5 1.5 0 0 1 3 8.5z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M15 7h0.5A1.5 1.5 0 0 1 17 8.5v4a1.5 1.5 0 0 1-1.5 1.5H15v2.5L12 14H9.5A1.5 1.5 0 0 1 8 12.5V12" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

const pressed: CSSProperties = { color: "var(--graview-ink)", background: "color-mix(in srgb, var(--graview-accent) 14%, transparent)", border: "1px solid color-mix(in srgb, var(--graview-accent) 40%, transparent)" };

/**
 * "TALK" ON THE BAR: opens the panel, or closes it; pressed while it is
 * open. In the bar's own slot where a bar above the face has one, else in
 * the derived shell's row.
 */
export function TalkButton({ own }: { readonly own?: HTMLElement | null }) {
  const dock = useTalkDock();
  const { open } = useTalkState(dock);
  if (!dock) return null;
  const button = (
    <button
      type="button"
      data-testid="talk-open"
      className="graview-bar-tool"
      aria-label="Chat"
      title="Chat: every conversation here, and one place to say something"
      aria-expanded={open}
      aria-controls={open ? "graview-talk-panel" : undefined}
      onClick={() => (open ? dock.close() : dock.open())}
      style={{ ...toolStyle, ...(open ? pressed : {}) }}
    >
      <TalkMark />
      {/* Its word, said where it stands among the one menu's items (Graview HQ feature:f-one-menu-as-drawn). */}
      <span className="graview-bar-tool-word">Chat</span>
    </button>
  );
  return own ? createPortal(button, own) : button;
}

/** A record something is said about: its id, and how many messages there are about it. */
export interface TalkCount {
  readonly id: string;
  readonly count: number;
}

type CountedMessage = { readonly room: string; readonly about?: string; readonly removed?: boolean; readonly asker?: string; readonly shared?: string };

/**
 * HOW MUCH IS SAID ABOUT EACH RECORD, as this seat may read it: every
 * message about a record, not removed, in a room the store serves this
 * reader and its roles read — a conversation with the AI only for whoever
 * asked it, or once shared — counted in place, with no fetch of the rooms'
 * own entry. None where the host turned chat off. What a talk badge counts,
 * on the Page and at Nearby alike.
 */
export function talkCountsOf(store: Store<AnySchema>, roles: readonly string[] | undefined, person: string | undefined, seat?: Principal): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  const rooms = roomsOn(store);
  // Read as the seat is served the app: nothing on a record, or in a room, it may not see — the seat itself where it is handed.
  const reader = seat ?? (person !== undefined ? ({ kind: "human", id: person, ...(roles ? { roles } : {}) } as Principal) : undefined);
  const graph = reader !== undefined && typeof store.seenBy === "function" ? store.seenBy(reader as never).graph : store.graph;
  // Whom the reader's own conversations with the AI are kept under: a visitor's one visitor, else the person.
  const asker = askerOfReader(seat) ?? (seat ? undefined : person);
  if (!rooms && !store.schema.tryDefinition("message" as never)) return counts;
  if (store.chat === false) return counts;
  for (const one of graph.nodesOfKind("message" as never) as unknown as readonly CountedMessage[]) {
    if (one.removed || typeof one.about !== "string" || !graph.getNode(one.about)) continue;
    if (one.room.startsWith("~")) {
      if (!readsSharedTalk(one.shared, reader) && (asker === undefined || one.asker !== asker)) continue;
    } else if (!rooms?.[one.room]) continue;
    const read = rooms?.[one.room]?.read;
    if (read && !(roles ?? []).some((role) => read.includes(role))) continue;
    counts.set(one.about, (counts.get(one.about) ?? 0) + 1);
  }
  return counts;
}

const TICKS = new WeakMap<object, Map<string, { readonly length: number; readonly counts: ReadonlyMap<string, number> }>>();
/** The counts, as the store moves: one reading per store and seat, shared by every row that asks. */
export function useTalkCounts(store: Store<AnySchema>, roles: readonly string[] | undefined, person: string | undefined, principal?: Principal): ReadonlyMap<string, number> {
  // The whole seat too, the seat bounding it included: two seats one key names are counted the same.
  const seat = `${(roles ?? []).join(",")}|${person ?? ""}|${askerOfReader(principal) ?? ""}${readsSharedTalk("editors", principal) ? "" : "|link"}|${principal ? seatKeyOf(principal) : ""}`;
  const read = () => {
    let bySeat = TICKS.get(store);
    if (!bySeat) TICKS.set(store, (bySeat = new Map()));
    const length = store.batches().length;
    const held = bySeat.get(seat);
    if (held && held.length === length) return held.counts;
    const counts = talkCountsOf(store, roles, person, principal);
    bySeat.set(seat, { length, counts });
    return counts;
  };
  const subscribe = useCallback((listener: () => void) => store.subscribe(listener), [store]);
  return useSyncExternalStore(subscribe, read, read);
}

/**
 * A RECORD'S TALK, ON ITS ROW: how many messages are about it, a press
 * that opens the Talk panel on its conversation — lit, if it is the one
 * chosen there. Nothing where nothing is said, or the face offers no panel.
 */
export function TalkBadge({ id, name, count, style }: { readonly id: string; readonly name: string; readonly count: number; readonly style?: CSSProperties }) {
  const dock = useTalkDock();
  const { lit } = useTalkState(dock);
  if (!dock || count === 0) return null;
  const on = lit.includes(id);
  return (
    <button
      type="button"
      className="graview-talk-badge"
      data-testid="talk-badge"
      data-graview-talk={id}
      data-count={count}
      {...(on ? { "data-lit": "" } : {})}
      {...(style ? { style } : {})}
      aria-label={`${count} ${count === 1 ? "message" : "messages"} about ${name}: open in Talk`}
      title={`${count} ${count === 1 ? "message" : "messages"} about ${name}`}
      onClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        dock.open({ about: id, chosen: null });
      }}
    >
      <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
        <path d="M2 2.5h8a1 1 0 0 1 1 1v4a1 1 0 0 1-1 1H5.5L3 10.5v-2H2a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1z" fill="none" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />
      </svg>
      {count}
    </button>
  );
}

/*
 * A RECORD'S TALK BADGE, as it looks before Talk is first opened: on a row
 * and at Nearby alike. And how a building on the Map fades as it is lit or
 * receded, written before anything is lit, so the first light that the
 * panel casts fades in rather than snapping — the same building, never one
 * drawn in its place. What lights a thread's records — the Map's
 * buildings, a lit badge, a row marked — is fetched with the panel
 * (`talk-light.tsx`).
 */
/** How long the Map takes to light a thread's records and dim the rest, or give them back. */
export const LIGHT_MS = 360;

const TALK_BADGE_CSS = `
.graview-talk-badge{position:relative;display:inline-flex;align-items:center;gap:3px;box-sizing:border-box;min-width:24px;min-height:24px;margin:0 0 0 .5em;padding:1px 6px 1px 5px;vertical-align:baseline;border:1px solid var(--graview-edge);border-radius:999px;background:var(--graview-panel,Canvas);color:var(--graview-ink);font:inherit;font-size:.75rem;line-height:1;font-variant-numeric:tabular-nums;white-space:nowrap;cursor:pointer}
.graview-talk-badge svg{color:var(--graview-ink-muted)}
.graview-talk-badge:hover{border-color:var(--graview-accent)}
.graview-talk-badge:focus-visible{outline:2px solid var(--graview-accent);outline-offset:1px}
[data-testid="one-place-city"] .graview-building{transition:opacity ${LIGHT_MS}ms cubic-bezier(.33,0,.2,1)}
[data-testid="one-place-city"] .graview-building polygon{transition:fill ${LIGHT_MS}ms cubic-bezier(.33,0,.2,1),stroke ${LIGHT_MS}ms}
@media (prefers-reduced-motion:reduce){[data-testid="one-place-city"] .graview-building,[data-testid="one-place-city"] .graview-building polygon{transition:none}}
`;

/** The badges' look, on the document for as long as the face offers Talk. */
export const TalkBadgeLook = () => <style data-graview-talk-badges="">{TALK_BADGE_CSS}</style>;
