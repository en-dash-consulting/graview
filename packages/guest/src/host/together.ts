import { deckLead, mayLeadDeck, presenceName, type AnySchema, type Presence, type PresenceDeck } from "@graview/core";
import { PresenceContext, useGraviewIfAny } from "@graview/react/provider";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { kindsRead, sightIsTotal } from "./total.js";

/*
 * PRESENTING TOGETHER (Graview HQ feature:f-present-lead-and-follow).
 *
 * One person presenting a deck may take the lead; everybody else presenting
 * the same view may follow, and their deck stays on the lead's slide and
 * build step until they step it themselves, leave it, or stop following.
 * Anybody with edit access may take the lead over: the latest to take it
 * leads (`deckLead`), and the one it was taken from follows the new lead.
 *
 * Where each person stands is said in their presence (`Presence.deck`),
 * never kept: the lead moves with every key press, and a key press is no
 * act with an undo and a line in history. Only where the lead stands is
 * said — the slide's index, its name where the view names its slides, the
 * build step — never what a slide shows: a follower's deck draws its own
 * slides from what its seat may see. A follower whose deck has no slide of
 * the lead's name holds where it is, and is told the lead is on a slide not
 * shown to them.
 *
 * WHERE THE APP'S SIGHT IS NOT TOTAL, where somebody stands is said as they
 * step, and only where their own step put it: each step of the deck's own
 * keys and controls, worked out by the host, and each move made by
 * following, says one place. A slide the view moves the deck to itself, or a
 * frame steps to from its own keys, is not said, nor is a step on or back
 * from there, until a step that names its end (the first slide, the last).
 * A slide's name is said where it is the id of a record they see or one the
 * view's manifest lists (`slides`); any other is said by its number.
 */

/** What is drawn in a deck, as far as what is said of it: the view's manifest, where it has one. */
export interface DeckView {
  readonly attach: string;
  readonly reads?: { readonly kinds?: readonly string[]; readonly edges?: readonly string[] };
  readonly slides?: readonly string[];
}

/** Where a deck stands: a slide from 0, the build steps shown on it, and the slide's own name where the view names it. */
export interface DeckSpot {
  readonly slide: number;
  readonly build: number;
  readonly key?: string;
}

export interface DeckTogether {
  /** Who leads, by name, or null when nobody does. */
  readonly lead: { readonly name: string; readonly me: boolean } | null;
  readonly following: boolean;
  /** Following a lead who is on a slide this deck does not have. */
  readonly elsewhere: boolean;
  /** Whether this seat may take the lead: it is seen, and has edit access. */
  readonly mayLead: boolean;
  /** When the talk's timer started, ISO: the lead's where somebody leads, or this tab's own. */
  readonly started: string | null;
  /** What this tab says of its deck, for a presenter view to say the same (`Presence.deck`). */
  readonly said: PresenceDeck | null;
  takeLead(): void;
  stopLeading(): void;
  follow(on: boolean): void;
  /** This tab's own hand moved the deck: said as a move, and it no longer follows. */
  moved(): void;
  /** Starts the timer again: the lead's for everybody, where this tab leads. */
  restart(): void;
}

const now = () => new Date().toISOString();
/** How long a lead may be missing from who is here before its followers stop following: past a reload or a reconnect. */
const LEAD_GONE_MS = 5_000;

/** Which leads later: a presence's claim against this tab's own, the participant key breaking a tie, as `deckLead` does. */
function later(theirs: Presence, mine: string, me: string): boolean {
  const since = theirs.deck?.leads;
  if (since === undefined) return false;
  const a = Date.parse(since);
  const b = Date.parse(mine);
  return a > b || (a === b && theirs.participant > me);
}

/**
 * Lead and follow for one deck, through the presence channel the page was
 * given: null where it has none (nobody else to present with), and for a
 * presenter view (`mirror`), which says what its opener tells it.
 */
/** Whether every member of the app sees every record the view reads: where not, a deck shows each slide whole and a key steps a slide. */
export function useSightTotal(drawn: DeckView | undefined): boolean {
  const store = useGraviewIfAny<AnySchema>()?.store;
  return useMemo(() => store === undefined || sightIsTotal(store, drawn ? kindsRead(drawn) : []), [store, drawn]);
}

export function useDeckTogether({
  view,
  presenting,
  spot,
  slideNamed,
  moveTo,
  mirror,
  drawn,
  steps,
  own,
}: {
  readonly view: string | undefined;
  readonly presenting: boolean;
  readonly spot: DeckSpot;
  /** The index of this deck's slide of that name, or undefined where it has none. */
  readonly slideNamed: (key: string) => number | undefined;
  /** Moves the deck to a slide and build step, as following, not by this tab's hand. */
  readonly moveTo: (slide: number, build: number) => void;
  /** A presenter view's opener's deck, said as this tab's own: set, it leads and follows nothing itself. */
  readonly mirror?: PresenceDeck | null;
  /** The view drawn in the deck: what of its slides' names may be said. */
  readonly drawn?: DeckView;
  /** How many times the deck was moved, pressed or typed in by a person, or moved as following: what is said moves with it where sight is not total. */
  readonly steps?: { readonly current: number };
  /** Where the person's own steps put the deck, where that may differ from where it stands: what is said where sight is not total. */
  readonly own?: DeckSpot;
}): DeckTogether | null {
  const graview = useGraviewIfAny<AnySchema>();
  /* The presence the page carries: the outer provider's, under the one the routed face nests in it. */
  const here = useContext(PresenceContext);
  const who = here?.who;
  const sayDeck = here?.sayDeck;
  const me = here?.sharing?.participant ?? null;
  const store = graview?.store;
  const principal = graview?.principal;
  const mayLead = useMemo(() => me !== null && store !== undefined && principal !== undefined && mayLeadDeck(store, principal), [me, store, principal]);
  const [leads, setLeads] = useState<string | null>(null);
  const [following, setFollowing] = useState(false);
  const [movedAt, setMovedAt] = useState<string | undefined>(undefined);
  const [ownStart, setOwnStart] = useState<string | null>(null);
  const live = view !== undefined && graview !== null && mirror === undefined;

  /* The lead among the others, and whether it is later than this tab's own claim. */
  const others = useMemo(() => (who && view ? deckLead(who.values(), view) : undefined), [who, view]);
  const taken = leads !== null && others !== undefined && me !== null && later(others, leads, me);
  /* A presenter view leads where its opener does: the opener is then among the others, and is this person. */
  const mirrorLeads = mirror?.leads !== undefined;
  const leading = mirror !== undefined ? mirrorLeads : leads !== null && !taken;
  const theLead = leading ? null : (others ?? null);

  /* The lead taken over: this tab follows whoever took it, as the room it was leading does. */
  useEffect(() => {
    if (!taken) return;
    setLeads(null);
    setFollowing(true);
  }, [taken]);

  const started = theLead?.deck?.started ?? ownStart;
  /* Where sight is not total, one place a step (above); elsewhere, where it stands. */
  const total = useSightTotal(drawn);
  /* Where sight is not total, the place the person's own step put it, never one the view moved it to. */
  const mine = total ? spot : (own ?? spot);
  const key = mine.key === undefined || total || drawn?.slides?.includes(mine.key) || (store !== undefined && principal !== undefined && store.seenBy(principal).graph.has(mine.key)) ? mine.key : undefined;
  /* The first slide, until a step says otherwise. */
  const [stepped, setStepped] = useState<DeckSpot & { readonly moved?: string | undefined }>({ slide: 0, build: 0 });
  const saidAt = useRef(0);
  useEffect(() => {
    if (total || saidAt.current === (steps?.current ?? 0)) return;
    if (stepped.slide === mine.slide && stepped.build === mine.build && stepped.key === key) return;
    saidAt.current = steps?.current ?? 0;
    setStepped({ slide: mine.slide, build: mine.build, ...(key !== undefined ? { key } : {}), moved: movedAt });
  }, [total, steps, stepped, mine.slide, mine.build, key, movedAt, leads]);
  const at: DeckSpot & { readonly moved?: string | undefined } = total ? { slide: spot.slide, build: spot.build, ...(key !== undefined ? { key } : {}), moved: movedAt } : stepped;
  const said = useMemo<PresenceDeck | null>(() => {
    if (!view || !presenting) return null;
    return {
      view,
      slide: at.slide,
      build: at.build,
      ...(at.key !== undefined ? { key: at.key } : {}),
      ...(leading && leads ? { leads } : {}),
      ...(at.moved ? { moved: at.moved } : {}),
      ...(leading && ownStart ? { started: ownStart } : {}),
    };
  }, [view, presenting, at.slide, at.build, at.key, at.moved, leading, leads, ownStart]);

  /*
   * Said with this tab's presence as it moves. A presenter view says where its
   * opener stands, but never its claim to lead or its timer: two claims of one
   * time would be told apart by their keys, and the opener could lose the lead
   * to its own second window.
   */
  const sayNow = useMemo(() => {
    if (mirror === undefined) return said;
    if (mirror === null) return null;
    const { leads: _leads, started: _started, ...where } = mirror;
    return where;
  }, [mirror, said]);
  useEffect(() => {
    if (!view || !sayDeck) return;
    sayDeck(sayNow);
  }, [view, sayDeck, sayNow]);
  useEffect(() => () => sayDeck?.(null), [sayDeck]);

  /* FOLLOWING: the lead's slide, found by its name where the view names its slides, and its build step. */
  const target = live && following && theLead?.deck ? theLead.deck : null;
  const found = target ? (target.key === undefined ? target.slide : target.key === "" ? undefined : slideNamed(target.key)) : undefined;
  const elsewhere = target !== null && found === undefined;
  const latest = useRef(moveTo);
  latest.current = moveTo;
  useEffect(() => {
    if (!presenting || target === null || found === undefined) return;
    latest.current(found, target.build);
  }, [presenting, target?.slide, target?.build, target?.key, found]);

  /* Later than the lead it takes, whatever this page's clock says: a clock behind the others' still takes the lead. */
  const othersSince = others?.deck?.leads;
  const takeLead = useCallback(() => {
    if (!mayLead) return;
    const was = othersSince === undefined ? Number.NaN : Date.parse(othersSince);
    const at = Number.isFinite(was) && was >= Date.now() ? new Date(was + 1).toISOString() : now();
    setLeads(at);
    setFollowing(false);
    setOwnStart((was) => was ?? at);
  }, [mayLead, othersSince]);
  const stopLeading = useCallback(() => setLeads(null), []);
  const follow = useCallback((on: boolean) => setFollowing(on), []);
  const moved = useCallback(() => {
    setMovedAt(now());
    setFollowing(false);
  }, []);
  const restart = useCallback(() => setOwnStart(now()), []);
  /* A timer of its own from the moment it presents, for a presenter view with nobody leading. */
  useEffect(() => {
    if (presenting) setOwnStart((was) => was ?? now());
  }, [presenting]);
  /* Out of the deck, nobody is followed and nobody is led: Present again leads only once Lead is pressed again. */
  useEffect(() => {
    if (presenting) return;
    setFollowing(false);
    setLeads(null);
  }, [presenting]);
  /* A lead who stops leading or goes is followed no longer: whoever leads next is followed only by those who choose to. */
  const leadGone = live && following && !leading && others === undefined;
  useEffect(() => {
    if (!leadGone) return;
    /* Gone for a while, not between two words: a reload or a reconnect keeps its followers. */
    const after = setTimeout(() => setFollowing(false), LEAD_GONE_MS);
    return () => clearTimeout(after);
  }, [leadGone]);

  const leadName = leading ? "You" : theLead ? presenceName(theLead) || "Somebody" : null;
  return useMemo(() => {
    if (!view || !graview) return null;
    return {
      lead: leadName === null ? null : { name: leadName, me: leading },
      following: live && following && theLead !== null,
      elsewhere,
      mayLead: mayLead && mirror === undefined,
      started,
      said,
      takeLead,
      stopLeading,
      follow,
      moved,
      restart,
    };
  }, [view, graview, leadName, leading, live, following, theLead, elsewhere, mayLead, mirror, started, said, takeLead, stopLeading, follow, moved, restart]);
}

/*
 * A PRESENTER VIEW IN A SECOND WINDOW (Graview HQ feature:f-present-lead-and-follow):
 * the same place, opened by its deck under a window name that says which
 * deck and which pair. The pair speak over a channel of the browser's own
 * (`BroadcastChannel`), so it needs nothing of the host: the opener tells
 * the presenter view where it stands and what it says of its deck; the
 * presenter view asks it to step, and to start the timer again.
 */

const PAIR_PREFIX = "graview-presenter:";

/** The pair a presenter view was opened for, read from its window's name: null for any other window, or another deck's. */
export function presenterPair(view: string | undefined): string | null {
  if (!view || typeof window === "undefined") return null;
  const name = window.name ?? "";
  const lead = `${PAIR_PREFIX}${view}:`;
  return name.startsWith(lead) ? name.slice(lead.length) || null : null;
}

/** What one window of a pair says to the other. */
export type PairWord =
  | { readonly t: "hello" }
  | { readonly t: "at"; readonly slide: number; readonly build: number; readonly started: string | null; readonly deck: PresenceDeck | null }
  | { readonly t: "step"; readonly by: "next" | "previous" | "first" | "last" }
  | { readonly t: "restart" };

interface PairChannel {
  postMessage(word: PairWord): void;
  onmessage: ((event: MessageEvent) => void) | null;
  close(): void;
}

function openPair(pair: string): PairChannel | null {
  const Channel = (globalThis as { BroadcastChannel?: new (name: string) => PairChannel }).BroadcastChannel;
  return Channel ? new Channel(`graview:presenter:${pair}`) : null;
}

/** Opens a presenter view of `view` in a second window, paired with this deck: the pair's id, or null where no window opened. */
export function openPresenterView(view: string): string | null {
  if (typeof window === "undefined") return null;
  const pair = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
  const opened = window.open(window.location.href, `${PAIR_PREFIX}${view}:${pair}`, "popup,width=1100,height=720");
  return opened ? pair : null;
}

/**
 * The opener's half: tells each presenter view it opened where the deck
 * stands, and steps as one asks. `pairs` are the ids it opened.
 */
export function useOpenerPair({
  pairs,
  state,
  step,
  restart,
}: {
  readonly pairs: readonly string[];
  readonly state: Extract<PairWord, { t: "at" }>;
  readonly step: (by: "next" | "previous" | "first" | "last") => void;
  readonly restart: () => void;
}): void {
  const channels = useRef(new Map<string, PairChannel>());
  const now = useRef(state);
  now.current = state;
  const hands = useRef({ step, restart });
  hands.current = { step, restart };
  useEffect(() => {
    for (const pair of pairs) {
      if (channels.current.has(pair)) continue;
      const channel = openPair(pair);
      if (!channel) continue;
      channel.onmessage = (event) => {
        const word = event.data as PairWord;
        if (word?.t === "hello") channel.postMessage(now.current);
        else if (word?.t === "step") hands.current.step(word.by);
        else if (word?.t === "restart") hands.current.restart();
      };
      channels.current.set(pair, channel);
      channel.postMessage(now.current);
    }
  }, [pairs]);
  const said = JSON.stringify(state);
  useEffect(() => {
    for (const channel of channels.current.values()) channel.postMessage(now.current);
  }, [said]);
  useEffect(
    () => () => {
      for (const channel of channels.current.values()) channel.close();
      channels.current.clear();
    },
    [],
  );
}

/**
 * The presenter view's half: hears where its opener stands, and asks it to
 * step. Null until the opener has answered, when the presenter view steps
 * its own deck as any deck does.
 */
export function usePresenterPair(pair: string | null): { readonly heard: Extract<PairWord, { t: "at" }> | null; ask(word: PairWord): void } {
  const [heard, setHeard] = useState<Extract<PairWord, { t: "at" }> | null>(null);
  const channel = useRef<PairChannel | null>(null);
  useEffect(() => {
    if (!pair) return;
    const opened = openPair(pair);
    if (!opened) return;
    channel.current = opened;
    opened.onmessage = (event) => {
      const word = event.data as PairWord;
      if (word?.t === "at") setHeard(word);
    };
    opened.postMessage({ t: "hello" });
    return () => {
      opened.close();
      channel.current = null;
    };
  }, [pair]);
  const ask = useCallback((word: PairWord) => channel.current?.postMessage(word), []);
  return { heard, ask };
}
