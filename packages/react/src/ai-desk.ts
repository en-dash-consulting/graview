import { accountAsker, visitorAskerOf, type AnySchema, type Principal, type Store } from "@graview/core";
import type { AiInteraction } from "@graview/core/catalog";
import type { AiInteractionHost } from "@graview/tools/frame";
import type { Ghost } from "@graview/tools/inline-ai";
import { useSyncExternalStore } from "react";

/**
 * THE INLINE AI'S DESK, held by the app rather than by the face drawing it:
 * the interactions this page made or its host handed back (`AiInteraction`,
 * what Activity draws), and the one ghost — changes proposed and not made —
 * waiting for the person to accept all of it, some or none, then the batch
 * it made, with its one undo, until it is put away.
 *
 * Plain data and a listener list, like the seat's conversation, so the
 * scene and the routed face read one desk and a face switch keeps it.
 *
 * THE GRAPH KEEPS EVERY CONVERSATION (Graview HQ
 * feature:f-conversations-in-the-graph). An entry made or changed is kept
 * in the app's graph as messages in the framework's rooms — what the
 * person asked, as theirs, and what the AI said back, as its, the
 * interaction whole on it (`interactionTurn`, `@graview/core/catalog`) —
 * written by the app's AI acting for the person, so it is no change of
 * theirs to take back; Activity reads the entries back from the graph as
 * the person sees it. The seat's finished turns are kept the same way,
 * and read back when its conversation opens empty. A host's `keep` is
 * handed an entry only where the graph cannot keep it (an app with a
 * `message` kind of its own, a store opened without the framework's
 * acts); its `load` is still asked once, for entries it kept before.
 */
export interface HeldGhost {
  readonly ghost: Ghost;
  /** The batch it made, once accepted: the tray's way back. */
  readonly batch?: string;
  /** How many of its proposals were taken. */
  readonly took?: number;
  /** Why the store refused it, said on the tray. */
  readonly refused?: string;
  /** Drawn on the quick ask's answer card that proposed it, rather than on the tray at the foot; on the tray again once the card is put away. */
  readonly onCard?: boolean;
}

export interface AiDeskState {
  readonly entries: readonly AiInteraction[];
  readonly ghost: HeldGhost | null;
  /** Whether the host's entries were asked for. */
  readonly loaded: boolean;
}

/** Where the desk keeps what it is told: the app's store, who is at the keyboard, and the AI's name in a conversation. */
export interface AiDeskGraph {
  readonly store: Store<AnySchema>;
  readonly principal?: Principal | undefined;
  /** The name the AI's messages are said by: the seat's, the brand's AI. */
  readonly agent?: string | undefined;
}

/** One finished turn of the seat: what the person said, and what it answered. */
export interface SeatTurnKept {
  readonly ask: string;
  readonly answer: string;
  /** The first turn of a conversation that opened empty: a new conversation, not a reply in the last. */
  readonly fresh?: boolean;
}

export interface AiDesk {
  get(): AiDeskState;
  subscribe(listener: () => void): () => void;
  /** An entry made or changed: kept here by its id, and handed to the host. */
  record(entry: AiInteraction): void;
  setGhost(ghost: HeldGhost | null): void;
  /** Asks the host for its entries, once, and reads the graph's. */
  load(): void;
  /** Keeps one finished turn of the seat in the graph. */
  keepSeatTurn(turn: SeatTurnKept): void;
  /** The person's last conversation with the seat, as the graph keeps it, oldest first; empty where there is none. */
  seatTurns(): Promise<readonly { readonly role: "person" | "seat"; readonly text: string }[]>;
  /** Another person sat down: what is drawn is theirs. */
  reseat(): void;
  /** Resolves once everything handed to the desk so far is kept. */
  settled(): Promise<void>;
  /**
   * HOW IT KEEPS WHAT IT IS TOLD, handed by the face that draws the AI
   * (`@graview/primitives`), fetched when first needed: this package never
   * fetches the inline AI's code itself. What is told before it is handed
   * waits for it.
   */
  keepWith(load: () => Promise<AiKeeper>): void;
}

/** What turns an entry into the act that keeps it, and reads entries back: `@graview/core/catalog`'s. */
export interface AiKeeper {
  interactionTurn(store: Store<AnySchema>, entry: AiInteraction, options?: { readonly agent?: string }): { readonly name: string; readonly args: Record<string, unknown> } | undefined;
  interactionsOf(graph: never, reader?: { readonly principal: Principal; readonly policy?: never }): readonly AiInteraction[];
  seatTurnCall(graph: never, turn: SeatTurnKept, options?: { readonly agent?: string | undefined; readonly asker?: string | undefined }): { readonly name: string; readonly args: Record<string, unknown> };
  seatTurnsOf(graph: never, asker?: string): readonly { readonly role: "person" | "seat"; readonly text: string }[];
}

const EMPTY: AiDeskState = { entries: [], ghost: null, loaded: false };

/** Newest first; one entry per id, the later word kept. */
function merged(entries: readonly AiInteraction[], more: readonly AiInteraction[]): readonly AiInteraction[] {
  const byId = new Map(entries.map((entry) => [entry.id, entry]));
  for (const entry of more) byId.set(entry.id, { ...byId.get(entry.id), ...entry });
  return [...byId.values()].sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0));
}

/** The AI acting for the person at the keyboard: what writes a conversation, so it is never theirs to take back. */
const aiFor = (principal: Principal | undefined, name: string | undefined): Principal => ({ kind: "agent", id: "ai", name: name ?? "AI", onBehalfOf: principal ?? { kind: "human" }, ...(principal?.session ? { session: principal.session } : {}) });

/** The graph as the person sees it. */
const seenGraph = (held: AiDeskGraph) => held.store.seenBy(held.principal ?? { kind: "human" }).graph;

/** Whether what this person says to the AI is kept in the graph: somebody is signed in, the store has the framework's acts, and the app is not drawn as it was. */
const keepsFor = (held: AiDeskGraph | undefined): held is AiDeskGraph => held !== undefined && held.principal?.id !== undefined && !held.store.past && keepsTalk(held.store);

/** Whether the store keeps conversations with the AI: the framework's acts are its. */
const keepsTalk = (store: Store<AnySchema>): boolean => {
  try {
    return store.mutation("keep-ai-turn") !== undefined;
  } catch {
    return false;
  }
};

export function createAiDesk(host: () => AiInteractionHost | undefined, graph: () => AiDeskGraph | undefined = () => undefined): AiDesk {
  let state = EMPTY;
  /** What this page was handed, by id: drawn until the graph has it, and over the graph's (it is the newer word). */
  let local: readonly AiInteraction[] = [];
  /** What the graph keeps, as the person sees it. */
  let kept: readonly AiInteraction[] = [];
  /** The host's own, from before the graph kept them. */
  let hosted: readonly AiInteraction[] = [];
  let queue: Promise<void> = Promise.resolve();
  let watching: (() => void) | null = null;
  let loader: (() => Promise<AiKeeper>) | null = null;
  /** What was told before a keeper was handed: done once one is. */
  let waiting: (() => void)[] = [];
  const listeners = new Set<() => void>();
  const set = (next: AiDeskState) => {
    state = next;
    for (const listener of [...listeners]) listener();
  };
  const draw = () => set({ ...state, entries: merged(merged(hosted, kept), local) });
  const catalog = (): Promise<AiKeeper> => (loader ? loader() : Promise.reject(new Error("No keeper was handed to the AI desk.")));
  /** Runs now where a keeper was handed, else once one is. */
  const once = (run: () => void) => {
    if (loader) run();
    else waiting.push(run);
  };
  /** Reads the graph's entries again, as the person at the keyboard sees them. */
  const read = () =>
    void catalog().then(
      (module) => {
        const now = graph();
        if (!now) return;
        // Read as the person at the keyboard may, whatever graph the page was handed: their own, and what is shared with them.
        kept = keepsFor(now) ? module.interactionsOf(seenGraph(now) as never, { principal: now.principal ?? { kind: "human" }, policy: now.store.policy as never }) : [];
        draw();
      },
      () => undefined,
    );
  /** And again as the store changes. */
  const watch = () => {
    const held = graph();
    if (!held || watching) return;
    const off = held.store.subscribe((diff) => {
      // Only a change that touched a message is a change to the conversations (an undo, a rebase: anything that names one).
      const talk = (node: { readonly kind?: string } | undefined) => node?.kind === "message";
      if (diff.addedNodes.some(talk) || diff.removedNodes.some(talk) || diff.changedNodes.some((change) => talk(change.after)) || diff.touched.length === 0) read();
    });
    watching = typeof off === "function" ? off : () => undefined;
    read();
  };
  const handToHost = (entry: AiInteraction) =>
    void Promise.resolve(host()?.keep?.(entry)).catch((error: unknown) => {
      // The host could not keep it: it stays on this page, and the console says why.
      console.warn("The host did not keep an AI interaction:", error);
    });
  /** One write after another, so a change to an entry follows the turn that kept it. */
  const then = (work: () => Promise<void> | void) => {
    queue = queue.then(work).catch((error: unknown) => console.warn("An AI conversation could not be kept in the graph:", error));
  };
  return {
    get: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    record: (entry) => {
      local = merged(local, [entry]);
      draw();
      const held = graph();
      // Nobody signed in, or nothing to hand the keeping to: the host's keep, as before.
      if (!keepsFor(held) || !loader) return handToHost(entry);
      once(() => then(async () => {
        const { interactionTurn } = await catalog().catch((error: unknown) => {
          handToHost(entry);
          throw error;
        });
        const now = graph() ?? held;
        const call = interactionTurn(now.store, local.find((one) => one.id === entry.id) ?? entry, { agent: now.agent });
        if (!call) return;
        try {
          now.store.apply(call, { author: aiFor(now.principal, now.agent), intent: call.name === "keep-ai-turn" ? "Kept a conversation with the AI" : "Settled what the AI offered" });
        } catch (error) {
          // The store would not keep it (a host's policy, a store served by another): the host's keep, as before.
          handToHost(entry);
          throw error;
        }
        watch();
      }));
    },
    setGhost: (ghost) => set({ ...state, ghost }),
    load: () => {
      once(watch);
      if (state.loaded) return;
      set({ ...state, loaded: true });
      const loading = host()?.load;
      if (!loading) return;
      void Promise.resolve(loading())
        .then((entries) => {
          hosted = entries;
          draw();
        })
        .catch((error: unknown) => {
          // The host's entries could not be had: this page's are still drawn.
          console.warn("The host's AI interactions could not be read:", error);
        });
    },
    keepSeatTurn: (turn) => {
      const held = graph();
      if (!keepsFor(held) || !loader || !turn.ask.trim()) return;
      once(() => then(async () => {
        const { seatTurnCall } = await catalog();
        const now = graph() ?? held;
        const call = seatTurnCall(seenGraph(now) as never, turn, { agent: now.agent, asker: now.principal && visitorAskerOf(now.principal) !== undefined ? visitorAskerOf(now.principal) : accountAsker(now.principal?.id) });
        now.store.apply(call, { author: aiFor(now.principal, now.agent), intent: "Kept a conversation with the AI" });
      }));
    },
    seatTurns: async () => {
      const held = graph();
      if (!keepsFor(held) || !loader) return [];
      const { seatTurnsOf } = await catalog();
      return seatTurnsOf(seenGraph(held) as never, held.principal?.id);
    },
    settled: () => queue,
    reseat: () => {
      // Another person at the keyboard: only their own of what this page was handed, and the graph as they see it.
      const who = graph()?.principal?.id;
      local = local.filter((one) => one.by.id === who || one.by.onBehalfOf?.id === who);
      kept = [];
      draw();
      if (watching) read();
    },
    keepWith: (load) => {
      if (loader) return;
      loader = load;
      const run = waiting;
      waiting = [];
      for (const one of run) one();
    },
  };
}

/** The desk's state, drawn again when it changes. */
export function useAiDeskState(desk: AiDesk): AiDeskState {
  return useSyncExternalStore(desk.subscribe, desk.get, desk.get);
}
