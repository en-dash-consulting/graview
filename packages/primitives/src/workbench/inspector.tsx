import { choiceWords, InvalidArguments, isLeftAlone, layer, nounOf, pluralLabel, signInInstead, withArticle, type AnySchema, type Principal, type Store } from "@graview/core";
import { edgeWords } from "@graview/core/words";
import { failureWords } from "@graview/core/words";
import { linkProvenance, provenanceWords } from "@graview/core/provenance";
import { edgeOfSelection, kindsOf } from "@graview/layout/view";
import { POPOVER_STYLE, prepareAffordances, useAffordances, useApplyAffordance, useGraview, useMenuSections, usePopover, useSelection, type AffordancesAsked, type AiDesk, type MenuSection, type MenuTarget } from "@graview/react";
import { loadPins, togglePin, withheldToldTo, withheldWho, type Affordance, type HostAi, type PinOverrides } from "@graview/tools";
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { AnswerArgs, nameOf } from "./answer-args.js";
import { VISUALLY_HIDDEN } from "../primitives/index.js";
import { ROVING_ITEM, useRoving } from "../roving.js";
import { SIGN_IN_ROW } from "../sign-in-row.js";
import { menuMatches } from "../menu-words.js";
import { MENU_RANK_FLOOR, MENU_RANK_REST_MS, useFastRank } from "../menu-rank.js";
import { TOLD_SUGGESTED_MOST, toldAhead, useToldSuggestions } from "../menu-told-door.js";
import { betterUiOf, tellPickOutcome } from "@graview/tools/frame";
/** Reads what worked here before, ahead of the menu (Roadmap f-jev-fast-polish): the door calls it as it gets the menu ready. */
export { prepareTold } from "../menu-told-door.js";
import { heldOf, openQuickAsk, preloadQuickAsk, useQuickAskDrawn, whereMenuStands } from "../quick-ask-desk.js";
import { askSuggested, filledActs, suggestionCandidates, useSuggested, type MenuSuggestion } from "../menu-suggested.js";
import type { InspectorPlacement } from "./inspector-door.js";
import "../frame.js"; // A door: tied to what the page drew first (TIED DOORS, packages/primitives/src/frame.ts).

/**
 * The pane itself (`Inspector` in `./inspector-door.tsx` draws it): what is
 * selected, what is true about it, and what can legally be done. Fetched
 * when it is first wanted, or when the page is idle: the acts it offers are
 * derived by `@graview/tools`, which a scene drawn before anybody selects
 * or right-clicks does not need.
 */
/**
 * THE ACTS A MENU OPENED ON THIS WOULD OFFER, derived now and kept for it
 * (FR-186): what the door calls when the pointer rests on a record, a card,
 * a row or a kind, asked exactly as `Pane` asks — the same selection, focus,
 * seat, providers and pins — so the menu opened next draws them at once.
 */
export function prepareActs(store: Store<AnySchema>, target: Pick<MenuTarget, "on" | "about">, asked: AffordancesAsked<AnySchema>): void {
  const focus = target.on ?? target.about[target.about.length - 1];
  prepareAffordances(store, target.about, { ...asked, pins: loadPins(), ...(focus === undefined ? {} : { focus }) });
}

export function InspectorPane({ placement = "float", chosen = true }: { readonly placement?: InspectorPlacement; readonly chosen?: boolean } = {}) {
  const { menuAt } = useGraview<AnySchema>();
  // A menu with nothing at the pointer derives nothing: at most the chosen record's "Acts…".
  if (placement === "menu" && menuAt === null) return chosen ? <ChosenActs /> : null;
  return <Pane placement={placement} />;
}

/**
 * A RECORD CHOSEN WHERE NOTHING CAN STAND BESIDE IT SAYS ITS ACTS (the tenth
 * walk). The menu opens at the pointer — a right-click, or the acts key — and
 * a finger on a phone has neither: choosing "Today" lit it and "Add a task"
 * was on no screen. In a scene too narrow for a rail, on the ground (the
 * map's panel says it from above, W-195), the one record chosen gets
 * "Acts…", which opens the same menu. Measured from the scene's box, so it
 * stands in the box it is drawn in; under Up and the key, in the picture's
 * column of controls, because at the picture's foot a notice stood over it.
 * On a phone's ground Up and the Key share a row above the picture, and a
 * card under it takes the width: "Acts…" stands in that row too, to the
 * left of them, where it covers no card's "Open".
 */
function ChosenActs() {
  const { store, setMenuAt, view } = useGraview<AnySchema>();
  const { selection } = useSelection();
  const mark = useRef<HTMLElement | null>(null);
  const [width, setWidth] = useState<number | null>(null);
  // How far from the right the row's leftmost control (the Key, else Up) stands: "Acts…" goes to its left.
  const [rowRight, setRowRight] = useState<number | null>(null);
  useLayoutEffect(() => {
    const parent = mark.current?.offsetParent ?? mark.current?.parentElement;
    if (!parent) return;
    const box = parent.getBoundingClientRect();
    const measured = Math.round(box.width);
    if (measured !== width) setWidth(measured);
    const row = [...parent.querySelectorAll<HTMLElement>('[data-testid="lines-key"][data-graview-up-row], [data-testid="overview"]')].map((one) => one.getBoundingClientRect()).filter((one) => one.width > 0 && one.top - box.top < 40);
    const right = row.length > 0 ? Math.round(box.right - Math.min(...row.map((one) => one.left)) + 8) : null;
    if (right !== rowRight) setRowRight(right);
  });
  const one = selection.length === 1 && !view.overview ? store.graph.getNode(selection[0]!) : undefined;
  if (!one || width === null || width >= RAIL_NEEDS) return <span ref={mark} hidden />;
  return (
    <button
      type="button"
      ref={mark as never}
      data-testid="chosen-acts"
      aria-label={`What can be done with ${nameOf(store, one.id)}`}
      aria-haspopup="menu"
      onClick={(event) => {
        const at = event.currentTarget.getBoundingClientRect();
        setMenuAt({ x: Math.round(at.right), y: Math.round(at.bottom + 4), on: one.id });
      }}
      style={{ position: "absolute", ...(rowRight !== null ? { right: rowRight, top: 14, minHeight: 38 } : { right: "calc(14px + var(--graview-dock, 0px))", top: 98 }), zIndex: "var(--graview-layer-overview, 10)" as never, ...(rowRight === null ? { minHeight: 30 } : {}), padding: "0 12px", borderRadius: 8, fontSize: "0.8125rem", background: "var(--graview-float)", boxShadow: "var(--graview-lift-low)" }}
    >
      Acts…
    </button>
  );
}

/**
 * WHY NOTHING IS OFFERED, IN TRUE WORDS (Roadmap f-make-any-page-better).
 * "Nothing this app declares acts on it" was said of the lists in the
 * scene — whose app renames a list, notes why it is there and adds a task
 * to it — because the menu was on all the lists at once, and every act is
 * done to one. So: what is done to one is said as such ("Right-click one
 * list to see what you can do with it"); only where nothing in the app is
 * done to the kind at all is that said, and never in the declaration's
 * words.
 */
function emptyWords(store: Store<AnySchema>, kinds: readonly string[], selection: readonly string[]): string {
  const noun = (kind: string) => nounOf(store.schema.tryDefinition(kind), kind);
  const plural = (kind: string) => pluralLabel(store.schema, kind).toLowerCase();
  const doneTo = kinds.filter((kind) => store.allMutations().some((mutation) => {
    const subject = (mutation as { subject?: { kinds?: readonly string[] | "*" } }).subject;
    return subject?.kinds === "*" || (subject?.kinds ?? []).includes(kind);
  }));
  const many = selection.length !== 1 || selection.some((id) => id.startsWith("aggregate:"));
  if (doneTo.length > 0 && many)
    return kinds.length === 1 ? `Nothing here is done to all the ${plural(kinds[0]!)} at once. Right-click one ${noun(kinds[0]!)} to see what you can do with it.` : "Nothing here is done to all of these at once. Right-click one of them to see what you can do with it.";
  if (doneTo.length > 0) return `There is nothing you can do with ${kinds.length === 1 ? withArticle(noun(kinds[0]!)) : "these"} here right now.`;
  return kinds.length === 1 ? `There is nothing to do with ${withArticle(noun(kinds[0]!))} in this app yet.` : "There is nothing to do with these in this app yet.";
}

/** Whether the picture has room for a rail beside it: the scene's own box, not the window's. */
const RAIL_NEEDS = 14 + 236 + 14 + 300;

function Pane({ placement }: { readonly placement: InspectorPlacement }) {
  const { store, menuAt, setMenuAt, view, signIn, aiDesk, ai, principal } = useGraview<AnySchema>();
  /*
   * The pane is positioned within the SCENE'S BOX, not the window. It was
   * fixed to the viewport, which put it at the page's edge when the scene
   * was a box on a page — an embed's inspector drawn over the host's own
   * navigation. The pointer menu's client coordinates are translated into
   * that box, and clamped to it.
   */
  const asideRef = useRef<HTMLElement>(null);

  /*
   * THE KEYBOARD KEEPS ITS PLACE.
   *
   * The pane is a live list: an act applies and leaves it, a pin regroups
   * it, an ask closes when it is answered. Every one of those removes the
   * element the keyboard was standing on, and a removed element takes focus
   * to <body> with it — so pressing Enter on "Mark it done" left somebody
   * working from the keyboard at the top of the document, six tabs from
   * where they were, once per act. The routed face never had this: its
   * forms stay mounted, so the two faces disagreed about what pressing a
   * button does.
   *
   * What is remembered is WHICH act, not which element: the ask's controls
   * belong to the act above them, so answering one puts you back on it.
   * Tabbing away is somebody leaving on purpose and is not restored; the
   * element going away underneath them is the only case this is for.
   *
   * And "went away" is asked of the ELEMENT, not of the blur. `relatedTarget`
   * is null when a removed node loses focus — and also when a Tab from the
   * last control in the document wraps round to the first, which Chromium
   * reports the same way. Trusting the blur alone left the pane holding a
   * stale key after an ordinary Tab out of it, and the next time focus fell
   * to <body> anywhere on the page — a rename committed in a card — the pane
   * reclaimed the keyboard from work it had no part in. So the element the
   * keyboard stood on is kept beside the key, and the pane restores only
   * when that element is no longer in the document.
   */
  const keptFocus = useRef<{ readonly key: string; readonly element: HTMLElement } | null>(null);
  /** The picture the pane sits on: where the keyboard goes if the pane goes. */
  const scene = useRef<HTMLElement | null>(null);
  /** Where the menu was opened from, when its opener said: where the keyboard goes when the menu goes. */
  const openedFrom = useRef<HTMLElement | null>(null);
  if (menuAt?.returnTo) openedFrom.current = menuAt.returnTo;
  const remember = (target: HTMLElement) => {
    const asking = target.closest("[data-graview-asking]")?.getAttribute("data-graview-asking");
    const pin = target.getAttribute("data-pin-for");
    const key = asking ?? target.getAttribute("data-affordance") ?? (pin === null ? null : `pin:${pin}`) ?? target.getAttribute("data-menu-item");
    keptFocus.current = key === null ? null : { key, element: target };
  };
  useEffect(() => {
    const pane = asideRef.current;
    const kept = keptFocus.current;
    if (kept === null || document.activeElement !== document.body) return;
    // Still on the page: nothing was pulled out from under the keyboard, so
    // wherever it went, it went on purpose.
    if (kept.element.isConnected) return;
    const key = kept.key;
    /*
     * AND WHEN THE PANE ITSELF GOES — Escape, the ×, or an act that clears
     * the selection — there is nothing inside it left to go back to. Chrome
     * and Firefox pick a new starting point for the next Tab on their own;
     * WEBKIT DOES NOT. Focus went away with a removed node and four presses
     * of Tab moved nothing at all, which is a keyboard that has stopped
     * working and a pointer as the only way out. The picture the pane was
     * about is the honest home.
     */
    if (!pane) {
      keptFocus.current = null;
      // Where the menu was opened, when that is still on the page (the routed face's row, its field).
      const from = openedFrom.current;
      openedFrom.current = null;
      (from?.isConnected ? from : scene.current)?.focus();
      return;
    }
    const home =
      (key.startsWith("pin:")
        ? pane.querySelector(`[data-pin-for="${CSS.escape(key.slice(4))}"]`)
        : null) ??
      pane.querySelector(`[data-affordance="${CSS.escape(key)}"]:not([disabled])`) ??
      // The act is gone — finished, severed, no longer offered. The pane
      // itself is then the honest home: the keyboard stays where the work
      // is, and Enter on a container does nothing by accident.
      pane;
    (home as HTMLElement).focus();
  });

  const [box, setBox] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    // In the top layer the menu has no offset parent; the box it was opened over is still its parent.
    const parent = asideRef.current?.offsetParent ?? asideRef.current?.parentElement;
    // Held while the pane exists, because the keyboard needs somewhere to
    // land at the moment it stops existing.
    if (parent instanceof HTMLElement) scene.current = parent;
    if (!parent) return;
    const rect = parent.getBoundingClientRect();
    setBox((current) =>
      current && current.left === rect.left && current.top === rect.top && current.width === rect.width && current.height === rect.height
        ? current
        : { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
    );
  });
  const { selection: chosen, set, clear } = useSelection();
  /*
   * WHAT THE PANE IS ABOUT: the selection, or what a menu opened on the
   * routed face names (`about`) — that face selects nothing, and a
   * right-click on a row there is about the row's record.
   */
  const selection = menuAt?.about ?? chosen;
  /*
   * THE PERSON'S OWN PINS, loaded once per mount and passed into the same
   * derivation every surface reads — so a pin made here reorders the strip,
   * the pointer menu and nothing else invents a second action system.
   */
  const [pins, setPins] = useState<PinOverrides>(() => loadPins());
  /*
   * THE THING YOU PRESSED ON leads the list, in the strip as well as the
   * menu — one rank, derived once, so the two surfaces cannot disagree
   * about what comes first.
   *
   * The menu names what its gesture landed on. The strip has no gesture of
   * its own, so it takes the most recent addition to the selection, which
   * is the same thing: the card you just clicked. With a single selection
   * that is simply the selected node, which is what "resolve THIS item's
   * problem" means when only one item is in hand.
   */
  /*
   * WHAT THIS PANE IS ABOUT. The gesture's own target when a right-click
   * opened it, else the most recent addition to the selection.
   */
  const focus = menuAt?.on ?? selection[selection.length - 1];
  const about = menuAt?.about;
  const deriveOptions = useMemo(() => ({ pins, ...(focus === undefined ? {} : { focus }), ...(about ? { about } : {}) }), [pins, focus, about]);
  // Which acts the app itself pinned — the star on those demotes rather
  // than doubling up, so pressing it always visibly does something.
  const declaredPins = useMemo(
    () => new Set(store.allMutations().filter((mutation) => mutation.pinned).map((mutation) => mutation.name)),
    [store],
  );
  const { affordances, withheld: struck, observations } = useAffordances(deriveOptions);
  /*
   * A VISITOR IS TOLD HOW TO GET IN (FR-183). Where the host offers a
   * signed-out reader a way in and every act withheld from them is one a
   * member could take, its one line stands in for the struck list — seven
   * dead buttons told a visitor seven times what they could not do and
   * never how to get the right. A member lacking one role is still told
   * who could (FR-16).
   */
  // An act no role can take is a note for whoever may change the app, and nobody else's.
  const told = useMemo(() => withheldToldTo(store, principal, struck), [store, principal, struck]);
  const gain = signInInstead(told, signIn);
  const withheld = gain ? NOTHING_WITHHELD : told;
  /*
   * THE MENU'S OTHER SECTIONS, beside the acts: the face's own (the routed
   * face's "Open", "Change the date") and the host's (`menuSections`), each
   * told what the menu was opened on.
   */
  const target: MenuTarget | null =
    menuAt === null
      ? null
      : { face: menuAt.face ?? "scene", on: menuAt.on, about: selection, field: menuAt.field, place: menuAt.place, href: menuAt.href, act: menuAt.act, column: menuAt.column, ...(menuAt.section ? { section: menuAt.section } : {}), ...(menuAt.page ? { page: menuAt.page } : {}), element: menuAt.returnTo };
  const beside = useMenuSections(target);
  /*
   * Whether the derivation is withholding a creating act for want of the
   * kind it connects to, rather than for want of a mutation. The observation
   * above the list already names it, so the empty-list sentence stands down.
   */
  const waiting = observations.some((observation) => observation.id.startsWith("schema:waits:"));
  const { apply, preview } = useApplyAffordance();
  const [pending, setPending] = useState<string | null>(null);
  /* What a begun act was given (`PointerMenu.begin`): answered already, so its form asks the rest. */
  const [given, setBegun] = useState<{ readonly id: string; readonly given: Readonly<Record<string, unknown>> } | null>(null);
  const [expanded, setExpanded] = useState(false);
  /* The withheld acts past the first three, on request — never dropped without a word. */
  const [allWithheld, setAllWithheld] = useState(false);
  /*
   * The searcher's text. Chrome that is mostly not there must not be
   * there: the field only renders once the list outgrows the fold.
   */
  const [query, setQuery] = useState("");
  /*
   * THE ACTS ARE ONE STOP FOR TAB (`useRoving`): the arrows go down them, a
   * letter to the next that begins with it, and an act's pin is the arrow
   * to its right — where each act and each pin were a Tab stop of their own,
   * and the eleventh act of a menu was twenty-one Tabs from the key that
   * opened it (walks XI and XII).
   */
  /*
   * In the menu a letter is typed into the menu's own field instead (Roadmap
   * f-menu-type-anything), so the menu's list takes no letters: only the
   * strip keeps the type-ahead.
   */
  const roving = useRoving<HTMLOListElement>({ letters: menuAt === null });
  /*
   * WHAT IS TYPED IN THE MENU (Roadmap f-menu-type-anything): every row —
   * the acts, the withheld, Open, Copy link, Show, Inspect — narrowed to
   * those whose words begin with it (`menuMatches`), Enter running the one
   * lit; and, where the host lent the app a model, the words asked of it
   * about what the menu was opened on, as the last row. A new menu starts
   * with nothing typed.
   */
  const [typed, setTyped] = useState("");
  const typeField = useRef<HTMLInputElement | null>(null);
  useEffect(() => setTyped(""), [menuAt]);
  /* Asked where the quick ask is drawn at all: a host's model, AI not off, the app's setting on. */
  const asks = useQuickAskDrawn(aiDesk);
  /* What worked before, like the words typed here (Roadmap f-menu-learns): kept tellings re-aimed at what the menu is on, ranked with the rows. */
  const toldLike = useToldSuggestions(asks ? ai : undefined, store, principal, menuAt === null ? "" : typed, menuAt?.on, menuAt);
  /* The Fast slot's ranking of every row the menu could show, for the words typed, once the typing rests (`useFastRank`). */
  const rankRows = useMemo(
    () =>
      menuAt === null
        ? []
        : [
            ...beside.start.flatMap((section) => (section.items ?? []).map((item) => ({ key: `item:${item.id}`, label: item.label }))),
            ...affordances.map((affordance) => ({ key: `act:${affordance.id}`, label: affordance.label })),
            ...beside.end.flatMap((section) => (section.items ?? []).map((item) => ({ key: `item:${item.id}`, label: item.label }))),
            ...toldLike.map((one) => ({ key: one.key, label: one.label })),
            ...beside.last.flatMap((section) => (section.items ?? []).map((item) => ({ key: `item:${item.id}`, label: item.label }))),
          ],
    [menuAt, beside, affordances, toldLike],
  );
  const fastRanked = useFastRank(ai, menuAt === null ? "" : typed, rankRows);
  /*
   * NOTHING MOVES UNDER A POINTER ON A ROW: while it rests on one, a ranking
   * that arrives is held, and the rows stay as they were drawn; it applies
   * once the pointer is off the rows. What the person types still narrows
   * at once — that is theirs.
   */
  const [onRow, setOnRow] = useState(false);
  const heldRank = useRef<{ readonly words: string; readonly rank: ReadonlyMap<string, number> | null }>({ words: "", rank: null });
  if (!onRow) heldRank.current = { words: typed.trim(), rank: fastRanked };
  const fastRank = onRow ? (heldRank.current.words === typed.trim() ? heldRank.current.rank : null) : fastRanked;
  /*
   * TWO WAYS TO ASK, UNDER THE FIELD (Roadmap f-make-any-page-better): 💬
   * Chat — the records, the app's structure, anything broader, the quick
   * ask's card — and ✨ Better UI where the part under the cursor lends it
   * (a section's `mode`). As words are typed the Fast slot says which they
   * are and lights it; a click, or the arrows, choose the other; with
   * nothing typed each opens its card.
   */
  const better = useMemo(() => [...beside.start, ...beside.end].find((section) => section.mode)?.mode, [beside]);
  const modes: readonly ("chat" | "better")[] = menuAt === null ? [] : [...(asks ? (["chat"] as const) : []), ...(better ? (["better"] as const) : [])];
  const [modeChosen, setModeChosen] = useState<"chat" | "better" | null>(null);
  const [modeHeard, setModeHeard] = useState<{ readonly words: string; readonly mode: "chat" | "better" } | null>(null);
  useEffect(() => setModeChosen(null), [menuAt, typed]);
  useEffect(() => {
    const asked = typed.trim();
    if (!better || !asks || asked === "") return;
    let live = true;
    const timer = setTimeout(() => void better.claims(asked).then((look) => live && setModeHeard({ words: asked, mode: look ? "better" : "chat" }), () => undefined), MENU_RANK_REST_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [typed, better, asks]);
  /* Whether the pointer is on Better UI's button and whether the keyboard is in it: its part is outlined while either is. A new menu, or the button gone, outlines nothing. */
  const betterHeld = useRef({ pointer: false, focus: false });
  const betterShown = modes.includes("better");
  const betterNow = useRef(better);
  betterNow.current = better;
  useEffect(() => {
    const was = betterNow.current;
    betterHeld.current = { pointer: false, focus: false };
    return () => was?.hint?.(false);
  }, [menuAt, betterShown]);
  /* The field asks where Chat is there, or Better UI asks a model; Better UI as a prompt to copy alone leaves it a filter (HostAi.betterUi). */
  const fieldAsks = asks || (modes.length > 0 && betterUiOf(ai) !== "prompt");
  const modeLit: "chat" | "better" | null = modes.length === 0 ? null : (modeChosen ?? (modes.length === 1 ? modes[0]! : modeHeard && modeHeard.words === typed.trim() ? modeHeard.mode : "chat"));
  /* SUGGESTED: two or three things worth doing here, each tagged by its way, picked by the Fast slot once it answers. */
  const suggestCandidates = useMemo((): MenuSuggestion[] => {
    if (menuAt === null || modes.length === 0) return [];
    return candidatesHere(store, menuAt.on ?? (selection.length === 1 ? selection[0] : undefined), affordances, struck, better?.nudges?.() ?? [], toldLike, asks);
  }, [menuAt, modes.length, better, toldLike, affordances, struck, asks, store, selection]);
  /* What the answer depends on: the record the menu is on (a new object whenever it changes), else the graph as it stands. */
  const dependsOn = useMemo(() => dependsHere(store, menuAt?.on), [menuAt, store, affordances]);
  const suggested = useSuggested(ai, suggestCandidates, { name: menuAt?.title ?? (selection.length === 1 ? nameOf(store, selection[0]!) : "this"), opened: menuAt, better: better !== undefined, depends: dependsOn }, onRow);
  /*
   * THE SUGGESTED ROWS' ROOM, HELD WHILE THE MENU IS OPEN (Roadmap
   * f-jev-fast-polish): the most it has shown since it opened, so a
   * suggestion the Fast slot was not sure enough of leaves its row empty
   * rather than moving every row under it.
   */
  const suggestedOpening = useMemo(() => ({ room: 0, shown: [] as readonly MenuSuggestion[], taken: null as string | null }), [menuAt]);
  const suggestedNow = menuAt !== null && typed.trim() === "" ? suggested : [];
  suggestedOpening.room = Math.max(suggestedOpening.room, suggestedNow.length);
  /* What the menu showed when it closed, and which was taken: each told to the host (`HostAi.onPickOutcome`). */
  useLayoutEffect(() => {
    if (typed.trim() === "") suggestedOpening.shown = suggested;
  }, [suggestedOpening, suggested, typed]);
  useEffect(
    () => () => {
      for (const one of suggestedOpening.shown)
        tellPickOutcome(ai, {
          where: "suggested",
          pick: one.key,
          label: one.label,
          outcome: one.key === suggestedOpening.taken ? "accepted" : "dismissed",
          ...(one.confidence !== undefined ? { confidence: one.confidence } : {}),
          ...(one.model ? { model: one.model } : {}),
          ...(menuAt?.on !== undefined ? { record: menuAt.on } : {}),
        });
    },
    // Told once per opening, as it closes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [suggestedOpening],
  );
  /*
   * A REFUSAL IS A RESULT, said where the button was pressed.
   *
   * A mutation that throws — a validation failure, a guard's own sentence —
   * used to vanish into the console, and the strip read as a button that
   * does nothing. The seat already surfaces its refusals on itself; this is
   * the same honesty for every action.
   */
  const [failed, setFailed] = useState<string | null>(null);

  /** The arguments the last refusal named, so an ask can go back to them. */
  const refusedArgs = useRef<readonly string[]>([]);
  const act = (affordance: Affordance, args?: Record<string, unknown>): boolean => {
    try {
      preview(affordance, args);
      apply(affordance, args);
      setFailed(null);
      setMenuAt(null);
      refusedArgs.current = [];
      return true;
    } catch (error) {
      setFailed(failureWords(store.schema, store.allMutations(), error));
      refusedArgs.current = error instanceof InvalidArguments ? error.issues.map((issue) => String(issue.path[0] ?? "")).filter(Boolean) : [];
      return false;
    }
  };

  const kinds = [
    ...new Set(
      selection.flatMap((id) => {
        const node = store.graph.getNode(id);
        return node ? [node.kind] : [];
      }),
    ),
  ];

  /*
   * WHAT THE SELECTION IS ABOUT, including a district.
   *
   * `kinds` above reads the selection's NODES, so a selected kind card — a
   * district, which has no node behind it — came out empty, and a pane with
   * every act withheld said "Nothing you may do with this mix of kinds"
   * about one district plainly named Owners. The card's own id knows the
   * kind; the badge stays off, because the title is already the plural.
   */
  const subjectKinds =
    kinds.length > 0
      ? kinds
      : [...new Set(selection.flatMap((id) => kindsOf(id)))];

  /*
   * A selected LINE. The pane's job flips from "what is this thing" to
   * "what is this relation": the declaration's own sentence for the edge,
   * both ends as pressable names, and the derived actions below — which
   * the schema provider has already pointed at this exact edge.
   */
  const edge = selection.length === 1 ? edgeOfSelection(selection[0]!) : null;
  const edgeEnds = edge
    ? { from: store.graph.getNode(edge.from), to: store.graph.getNode(edge.to) }
    : null;
  /*
   * The heading already reads the relation from its declaring end ("Where
   * they work"); what is left to say is how it reads from the other end —
   * "From North lot: who works here" — and nothing when that was not declared.
   */
  const provenance = edge ? linkProvenance(store, edge) : undefined;
  const unsure = provenance?.provisional ? provenance : undefined;
  const edgeSaid = edge
    ? (() => {
        const declared = (store.schema.tryDefinition(store.graph.getNode(edge.from)?.kind ?? "")?.edges as
          | Record<string, { inverse?: string }>
          | undefined)?.[edge.kind];
        const far = store.graph.getNode(edge.to);
        return declared?.inverse && far ? `From ${nameOf(store, far.id)}: ${declared.inverse}` : null;
      })()
    : null;

  useEffect(() => {
    setPending(null);
    setExpanded(false);
    setAllWithheld(false);
    setFailed(null);
    setQuery("");
  }, [selection, menuAt?.about]);

  /*
   * AN ACT BEGUN FROM THE MENU WITH VALUES GIVEN (`PointerMenu.begin`): "Add
   * a task in Doing" opens the add act's form with the column's value
   * already answered, asking only what is left — or applies it outright
   * when nothing is. Once per menu, after the reset above.
   */
  const begun = useRef<unknown>(null);
  useEffect(() => {
    const begin = menuAt?.begin;
    if (!begin || begun.current === menuAt) return;
    const found = affordances.find((affordance) => affordance.mutation === begin.act);
    if (!found) return;
    begun.current = menuAt;
    // Given whether the form would ask it or the act would default it: a column's value is the record's.
    const answered = { ...begin.given };
    setBegun({ id: found.id, given: answered });
    if (found.open.every((parameter) => parameter.name in answered)) act({ ...found, args: { ...found.args, ...answered }, open: [] });
    else setPending(found.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menuAt, affordances]);

  /*
   * The strip reserves NOTHING. It is a transient elevated surface, and it
   * floats in front of the scene the way a menu floats in front of a page —
   * with the elevation drawn honestly, so covering reads as "nearer", not as
   * a collision. Reserving a permanent band of the scene's height for it
   * squeezed every band on every screen for chrome that mostly is not there,
   * and insetting only while something is selected would reflow the picture
   * under a double-click. Floating is the only answer that moves nothing.
   */

  const atPointer = menuAt !== null;
  /* The menu placement is only the menu: with nothing at the pointer it draws nothing. */
  const standDown = placement === "menu" && !atPointer;
  /*
   * A MENU AT THE POINTER IS ONE OF THE FAMILY (FR-77), and closes the way a
   * menu does: Escape, or a press anywhere else, and the keyboard goes back
   * to the card it was opened on; opening it closes any other popover. It
   * stands in the top layer at the point it was opened, kept to the
   * viewport. The strip does not close that way — it is not covering
   * anything, and clearing the selection is what the × is for.
   */
  const pointAt = useRef(menuAt);
  pointAt.current = menuAt;
  const popover = usePopover("acts", {
    open: atPointer && placement === "menu",
    onOpenChange: (next) => {
      if (!next) setMenuAt(null);
    },
    at: () => (pointAt.current ? { x: pointAt.current.x, y: pointAt.current.y } : null),
    returnTo: () => {
      const back = pointAt.current?.returnTo;
      if (back?.isConnected) return back;
      const on = pointAt.current?.on;
      if (!on) return null;
      /*
       * A pick inside a card (a task on a day's clock) is no card of its own:
       * the keyboard goes back to the pick where it takes one, else the card
       * it is drawn in — never <body>, which an Escape in the menu's first
       * frames left it on (Graview HQ feature:f-menu-first-frames-follow-ups).
       */
      const card = document.querySelector<HTMLElement>(`[data-graview-view="${CSS.escape(on)}"]`);
      if (card) return card;
      const pick = document.querySelector<HTMLElement>(`[data-graview-pick="${CSS.escape(on)}"]`);
      return pick ? (pick.closest<HTMLElement>('[tabindex]:not([tabindex="-1"]), a[href], button') ?? pick.closest<HTMLElement>("[data-graview-view]")) : null;
    },
    align: "start",
  });

  /*
   * Whether the picture has room for a rail beside it. Measured from the
   * scene's own box, not the window's: an embed in a column of an article is
   * narrow on the widest monitor there is.
   */
  const narrow = (box?.width ?? Number.POSITIVE_INFINITY) < RAIL_NEEDS;

  /*
   * IN A NARROW BOX THE PICTURE MAKES ROOM.
   *
   * Floating is the right answer where there is ground to float over. In a
   * 350-wide Graview — an embed in a column of an article, or a phone —
   * there is none: a sheet along the bottom covers the districts and buries
   * the control that opens one, and a rail down the side covers the very
   * card it is about. So the scene's own box loses the sheet's height while
   * the sheet is open, and the layout re-runs into what is left.
   *
   * The old objection to insetting was that it reflows the picture under a
   * double-click. It does — once, when the sheet appears, and once when it
   * goes. Against chrome permanently over the content, that is the better
   * trade, and it is what every narrow interface already does.
   */
  useLayoutEffect(() => {
    const parent = asideRef.current?.offsetParent as HTMLElement | null;
    if (!parent || !narrow || atPointer) return;
    const height = asideRef.current?.getBoundingClientRect().height ?? 0;
    const room = `${Math.round(height) + 20}px`;
    if (parent.style.paddingBottom === room) return;
    const before = parent.style.paddingBottom;
    parent.style.paddingBottom = room;
    return () => {
      parent.style.paddingBottom = before;
    };
  });


  /* NOTHING CHOSEN, NOTHING TO SAY — unless a right-click landed on something. */
  if (selection.length === 0 && !atPointer) return null;

  /*
   * Whether the strip should say what is selected.
   *
   * It should not when the page you are looking at IS that thing: the document
   * has a heading, and the same string twice on one screen reads as a mistake
   * even when both are correct. The same holds after traveling — the focus
   * panel already carries the name at full size, and the strip repeating it
   * from the bottom of the window read as a stale leftover of the previous
   * stop.
   */
  const named = menuAt?.title !== undefined || (selection.length > 0 && !(selection.length === 1 && selection[0] === view.focusId));

  /*
   * Nine rows before "Show N more", and the ranking has already put what
   * answers the current question first — which is what makes hiding the
   * tail honest. Everything past nine scrolls inside the pane's own box
   * once shown.
   */
  const fits = atPointer ? 4 : Math.max(1, Math.min(9, affordances.length));

  /*
   * ORDERED FOR READING, not only for ranking: what a broken rule demands,
   * then the acts somebody PINNED (the person's own before the app's — a
   * small fixed head-section), then what you can do to the THING, then its
   * TIES (the connects/severs acts, gathered under one heading instead of
   * shuffled among the rest), then — always last — what cannot be taken
   * back. Repairs first and destructive last are inviolate; pins and usage
   * only ever shuffle inside those walls.
   */
  const arranged = [
    ...affordances.filter((entry) => entry.provider === "invariant" && !entry.destructive),
    ...affordances.filter(
      (entry) => entry.pinned && entry.provider !== "invariant" && !entry.destructive,
    ),
    ...affordances.filter(
      (entry) => !entry.ties && !entry.destructive && !entry.pinned && entry.provider !== "invariant",
    ),
    ...affordances.filter(
      (entry) => entry.ties && !entry.destructive && !entry.pinned && entry.provider !== "invariant",
    ),
    ...affordances.filter((entry) => entry.destructive),
  ];
  /*
   * THE SEARCHER filters the same derived list — by label and by why, the
   * two sentences a person actually reads — and appears only when the list
   * outgrows the fold. Enter runs a sole survivor; Escape clears.
   */
  const searchable = arranged.length > fits && !atPointer;
  const trimmedQuery = query.trim().toLowerCase();
  const matched =
    searchable && trimmedQuery.length > 0
      ? arranged.filter((entry) =>
          `${entry.label} ${entry.why}`.toLowerCase().includes(trimmedQuery),
        )
      : null;
  /* Typed in the menu: its words, and whether a row's label begins with them. */
  const words = atPointer ? typed.trim() : "";
  /* A row fits what is typed when its words begin with it, or when the Fast slot finds it likely enough. */
  const fitsTyped = (key: string, label: string) => words === "" || menuMatches(label, words) || (fastRank?.get(key) ?? 0) >= MENU_RANK_FLOOR;
  const shown = (matched ?? (expanded || atPointer ? arranged : arranged.slice(0, fits))).filter((entry) => fitsTyped(`act:${entry.id}`, entry.label));
  const hidden = matched || words ? 0 : arranged.length - shown.length;
  const withheldShown = words ? withheld.filter((action) => fitsTyped(`act:${action.id}`, action.label)) : withheld;
  /* A section's rows narrowed to what is typed; one drawn in place of rows (the AI's) stands down while words are typed, the Ask row below standing for it. */
  const narrowed = (list: readonly MenuSection[]): readonly MenuSection[] =>
    words === ""
      ? list
      : list.flatMap((section) => {
          const items = (section.items ?? []).filter((item) => fitsTyped(`item:${item.id}`, item.label));
          return items.length > 0 ? [{ id: section.id, ...(section.heading ? { heading: section.heading } : {}), items }] : [];
        });
  /* A way to ask draws no rows: its button is under the field. Past the first acts, the rest wait behind More… until it is pressed or words are typed. */
  const folded = atPointer && !expanded && words === "";
  const startSections = narrowed(beside.start).filter((section) => (section.items?.length ?? 0) > 0 || section.render);
  const endSections = narrowed(beside.end).filter((section) => (section.items?.length ?? 0) > 0 || section.render);
  /* A host's own rows (`menuItems`): after every row of the framework's, never waiting behind More…. */
  const lastSections = narrowed(beside.last).filter((section) => (section.items?.length ?? 0) > 0 || section.render);
  /* Which acts wait behind More…: past the first few, while folded. Drawn, and hidden — no stop for the keyboard, nothing a screen reader is told — until More… is pressed. */
  const behindMore = new Set(folded ? shown.slice(fits).map((entry) => entry.id) : []);
  /* What this seat may not do waits behind More… only where the first acts fill the room; a seat offered little is told at once what is not theirs. */
  const withheldFolded = folded && arranged.length >= fits;
  const moreWaits = folded && (arranged.length > fits || (withheldFolded && withheld.length > 0) || observations.length > 0 || beside.end.some((section) => (section.items?.length ?? 0) > 0 || section.render));
  /* What the words are asked about, said in the Ask row: the menu's title, the one record, else "this". */
  const askedAbout = menuAt?.title ?? (selection.length === 1 ? nameOf(store, selection[0]!) : selection.length > 1 ? `${selection.length} selected` : "this");
  const askRow = atPointer && words !== "" && modes.length > 0 && fieldAsks;
  /* Up to two that worked before, the Fast slot's likeliest first once it has answered. */
  const toldShown = atPointer && words !== "" ? (fastRank === null ? toldLike : [...toldLike].sort((a, b) => (fastRank.get(b.key) ?? 0) - (fastRank.get(a.key) ?? 0))).slice(0, TOLD_SUGGESTED_MOST) : [];
  /*
   * THE ROW ENTER RUNS FROM THE FIELD, lit: the first that fits the words
   * — never one that cannot be taken back, which keeps its aimed press —
   * else the Ask row. Nothing is lit with nothing typed.
   */
  /* The Fast slot's best among the rows shown, when it has answered for these words. */
  const shownKeys = [
    ...startSections.flatMap((section) => (section.items ?? []).map((item) => `item:${item.id}`)),
    ...shown.filter((entry) => !entry.destructive).map((entry) => `act:${entry.id}`),
    ...endSections.flatMap((section) => (section.items ?? []).map((item) => `item:${item.id}`)),
    ...toldShown.map((one) => one.key),
    ...lastSections.flatMap((section) => (section.items ?? []).map((item) => `item:${item.id}`)),
  ];
  const ranked = fastRank === null ? undefined : [...shownKeys].sort((a, b) => (fastRank.get(b) ?? 0) - (fastRank.get(a) ?? 0)).find((key) => (fastRank.get(key) ?? 0) >= MENU_RANK_FLOOR);
  const lit =
    words === ""
      ? null
      : (ranked ??
        startSections.flatMap((section) => (section.items ?? []).map((item) => `item:${item.id}`))[0] ??
        shown.filter((entry) => !entry.destructive).map((entry) => `act:${entry.id}`)[0] ??
        endSections.flatMap((section) => (section.items ?? []).map((item) => `item:${item.id}`))[0] ??
        lastSections.flatMap((section) => (section.items ?? []).map((item) => `item:${item.id}`))[0] ??
        (askRow && modeLit ? "mode" : null));
  const ask = (asked: string = words) => {
    if (!menuAt) return;
    const back = menuAt.returnTo ?? null;
    // The card opens where the menu stood, read before the menu goes.
    const from = whereMenuStands(asideRef.current);
    // The quick ask's card, where the menu stood, answering the words at once: its thinking marked on the thing itself.
    setMenuAt(null);
    openQuickAsk(aiDesk, { pointed: { on: menuAt.on, about: selection, field: menuAt.field, place: menuAt.place }, ...(asked ? { asked } : {}), returnTo: back, ...(from ? { from } : {}) });
  };
  /* Whether the pointer is on Better UI's button and whether the keyboard is in it: its part is outlined while either is. */
  const hintBetter = (how: "pointer" | "focus", on: boolean) => {
    betterHeld.current[how] = on;
    better?.hint?.(betterHeld.current.pointer || betterHeld.current.focus);
  };
  /** A way to ask, pressed: Chat asks the quick ask (the words, or nothing yet); Better UI opens its card (the words asked at once, or to choose). */
  const runMode = (mode: "chat" | "better", said = words) => {
    if (!menuAt) return;
    if (mode === "chat") return ask(said);
    setMenuAt(null);
    // Where the field is only a filter (Better UI as a prompt, no model), what was typed there is not asked of Better UI.
    better?.open((fieldAsks && said) || undefined);
  };
  /** A suggestion taken: through its way's card, previewed there before anything lands. */
  const takeSuggested = (one: MenuSuggestion) => {
    suggestedOpening.taken = one.key;
    const told = one.source === "told" ? toldLike.find((each) => each.key === one.key) : undefined;
    if (told && one.mode === "chat") return takeTold(told);
    runMode(one.mode === "better" && better ? "better" : "chat", one.label);
  };
  /* A suggestion taken: its words asked on the card, about what the menu is on, previewed like any plan — never applied from the menu. */
  const takeTold = (one: (typeof toldLike)[number]) => {
    if (!menuAt) return;
    const back = menuAt.returnTo ?? null;
    const from = whereMenuStands(asideRef.current);
    setMenuAt(null);
    // Asked as the plain act the row says, where the menu stood: where it came from is the Studio's to say, never the card's.
    openQuickAsk(aiDesk, { pointed: { on: menuAt.on, about: selection, field: menuAt.field, place: menuAt.place }, asked: one.label, suggested: one.telling.id, returnTo: back, ...(from ? { from } : {}) });
  };
  /* The menu's rows the keyboard walks, in the order they are drawn: not a disabled one, nor a field of a form an act opened. */
  /* The ways to ask are walked with the left and right arrows; the rows, up and down from the field. */
  const walkable = (): HTMLElement[] =>
    [...(asideRef.current?.querySelectorAll<HTMLElement>("[data-affordance]:not([disabled]), [data-menu-item]:not([data-menu-mode])") ?? [])].filter((row) => row.closest("[data-graview-asking], [hidden]") === null);
  const litRow = (): HTMLElement | null => asideRef.current?.querySelector<HTMLElement>("[data-menu-lit]") ?? null;
  /*
   * A LETTER TYPED ANYWHERE IN THE MENU GOES INTO ITS FIELD, the keyboard
   * with it: the menu opens with the keyboard on its first row, so the
   * arrows walk the rows as they always did, and on a phone no keyboard
   * rises until the field is tapped. Space still presses the row it is on;
   * a form an act opened in the menu types its own answers; the arrow up
   * from the first row goes back to the field.
   */
  const typeInto = (event: ReactKeyboardEvent<HTMLElement>) => {
    const target = event.target as HTMLElement;
    const field = typeField.current;
    if (!field || target === field || event.metaKey || event.ctrlKey || event.altKey) return;
    if (target.closest("[data-graview-asking]") || typingIn(target)) return;
    const typing = event.key.length === 1 && event.key !== " ";
    if (typing || (event.key === "Backspace" && typed !== "")) {
      event.preventDefault();
      event.stopPropagation();
      if (typing && typed === "" && aiDesk) preloadQuickAsk(aiDesk);
      setTyped((was) => (typing ? was + event.key : was.slice(0, -1)));
      field.focus({ preventScroll: true });
      return;
    }
    if (event.key === "ArrowUp" && walkable()[0] === target) {
      event.preventDefault();
      event.stopPropagation();
      field.focus({ preventScroll: true });
    }
  };
  /*
   * GROUPED BY WHAT THEY ANSWER. A repair arrives carrying the violation
   * that produced it, and without that sentence over it, "Cut X from
   * Thursday" offered on a selection of Y reads as a non sequitur. The
   * ranked order is untouched — consecutive repairs of one violation
   * gather under its sentence; everything else runs on below.
   */
  const sections: {
    heading: string | null;
    tone: "violation" | "ties" | null;
    items: typeof affordances;
  }[] = [];
  for (const affordance of shown) {
    const violation = !atPointer && affordance.provider === "invariant";
    const held = !atPointer && !violation && affordance.pinned !== undefined && !affordance.destructive;
    const tie = !atPointer && !violation && !held && affordance.ties === true && !affordance.destructive;
    const heading = violation ? affordance.why : held ? "pinned" : tie ? "its ties" : null;
    const tone = violation ? ("violation" as const) : held || tie ? ("ties" as const) : null;
    const last = sections[sections.length - 1];
    if (last && last.heading === heading) (last.items as Affordance[]).push(affordance);
    else sections.push({ heading, tone, items: [affordance] });
  }
  const found = affordances.find((affordance) => affordance.id === pending);
  const open = found && given?.id === found.id ? { ...found, args: { ...found.args, ...given.given }, open: found.open.filter((parameter) => !(parameter.name in given.given)) } : found;

  /*
   * An observation that OPENS by restating the name is trimmed, not dropped.
   *
   * The strip read "Pay the deposit · task · \"Pay the deposit\" was due
   * 2026-08-28" — the same four words twice in one line, three inches apart,
   * which reads as a rendering fault rather than as two facts. The fact in it
   * is the date, and that is worth keeping; only the restatement goes. A name
   * appearing mid-sentence is left alone, because there it is doing work.
   */
  const title = selection.length === 1 ? nameOf(store, selection[0]!) : null;
  const trim = (text: string): string => {
    if (!title) return text;
    // Quoted or bare: a sentence that OPENS by restating the selected
    // name says it again three inches under the title.
    const restated = text.startsWith(`"${title}"`)
      ? text.slice(title.length + 2)
      : text.startsWith(title)
        ? text.slice(title.length)
        : null;
    if (restated === null) return text;
    const rest = restated.trimStart();
    return rest.length === 0 ? text : rest[0]!.toUpperCase() + rest.slice(1);
  };
  /*
   * A violation is stated ONCE. The invariant provider hands its message
   * out twice — as an observation, and as the `why` on every repair — so
   * whenever the repairs' own ⚠ heading is on screen, the observation
   * restating it is dropped. Where the heading is not shown (the pointer
   * menu, a violation whose repairs fell past the fold), the observation
   * remains the one statement of the trouble.
   */
  const headed = new Set(
    atPointer
      ? []
      : shown
          .filter((affordance) => affordance.provider === "invariant")
          .map((affordance) => affordance.why),
  );
  const said = observations
    .filter((observation) => !headed.has(observation.text))
    .map((observation) => ({ ...observation, text: trim(observation.text) }));

  if (standDown) return null;
  return (
    <section
      {...(atPointer ? popover.pane : {})}
      ref={(element: HTMLElement | null) => {
        asideRef.current = element;
        if (atPointer) popover.pane.ref(element);
      }}
      aria-label="Inspector"
      // Chrome, not scene: the ties layer must never anchor a line to the
      // node names this pane repeats.
      data-graview-offstage=""
      data-testid={atPointer ? "context-menu" : "inspector-strip"}
      // Focusable only programmatically: the fallback home when the act
      // somebody was standing on is no longer offered.
      tabIndex={-1}
      onFocus={(event) => remember(event.target as HTMLElement)}
      onBlur={(event) => {
        // Somewhere else to go means they went there on purpose.
        if (event.relatedTarget !== null) keptFocus.current = null;
      }}
      onMouseDown={(event) => event.stopPropagation()}
      onKeyDownCapture={atPointer ? (event) => typeInto(event) : undefined}
      onPointerMove={
        atPointer
          ? (event) => {
              const row = (event.target as Element).closest?.("[data-menu-item], [data-affordance]") != null;
              if (row !== onRow) setOnRow(row);
            }
          : undefined
      }
      onPointerLeave={atPointer && onRow ? () => setOnRow(false) : undefined}
      style={{
        /*
         * Above the jacked-in page, not only above the scene.
         *
         * Lifting a view out to read it left you with no way to act on it —
         * the strip was behind the full page, so a jacked-in node was
         * read-only by accident. The actions are the same derived ones; only
         * the backdrop changed. The strip stands on the rails' rung, over the
         * scene and everything in it; the menu at the pointer is a menu, in
         * the top layer (FR-76).
         */
        ...(atPointer ? POPOVER_STYLE : { position: "absolute" as const, zIndex: layer("rail") }),
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        gap: 7,
        padding: "9px 12px",
        borderRadius: "var(--graview-radius, 12px)",
        border: "1px solid var(--graview-edge)",
        background: "var(--graview-float)",
        // The high lift on both faces: the strip floats in FRONT of the
        // scene now rather than beside it in reserved room, and the shadow
        // is what makes covering read as "nearer" instead of as a collision.
        boxShadow: "var(--graview-lift-high)",
        ...(atPointer
          ? {
              // Placed at the pointer and kept to the viewport by `usePopover`,
              // so a right click near an edge does not open a menu half off the screen.
              width: 300,
              maxHeight: "min(52cqh, 420px)",
              overflow: "auto",
            }
          : narrow
            ? {
                /*
                 * A RAIL NEEDS A GUTTER. 14 + 236 + 14 of rail beside a
                 * picture that still wants three hundred pixels of its own
                 * is six hundred and twenty before anything is drawn — and
                 * a Graview in a column of an article, or at 390, has
                 * neither. The rail went straight over the focus: measured
                 * in a 350-wide embed, the pane covered 85% of the card it
                 * was about, and a click meant for the picture landed on
                 * "Close it".
                 *
                 * Along the bottom instead, full width, which is where a
                 * narrow interface has always put this. It still floats —
                 * the shadow says "nearer" — and it still scrolls inside
                 * itself.
                 */
                left: 10,
                right: 10,
                width: "auto",
                // Along the bottom, below the picture rather than over it:
                // the scene's box has given up this much room above.
                bottom: 10,
                maxHeight: "min(42cqh, 300px)",
                overflow: "auto",
              }
            : {
              /*
               * The left rail. Under the bar; in the Graview the relation
               * key holds the top of the rail, so the pane starts below it.
               * Everything past the viewport scrolls inside the pane.
               */
              left: 14,
              // Under the relation key in the Graview; under the bar's edge
              // otherwise — measured from the scene's own top, and no lower
              // than a short box can afford.
              top: view.overview ? "min(296px, 38cqh)" : 44,
              // Inside the gutter beside a 1040-wide centered focus at the
              // surveyed width, so the pane sits NEXT to the picture rather
              // than on its title.
              width: 236,
              /*
               * The pane stops ABOVE the raised band (plane 1 begins at 68%
               * of the stage) and scrolls inside itself: a tall list of
               * repairs must not buy its height with the first raised card.
               */
              maxHeight: view.overview ? "calc(100cqh - min(296px, 38cqh) - 20px)" : "calc(68cqh - 94px)",
              overflow: "auto",
            }),
      }}
    >
      {/* A heading for the region (FR-25). */}
      <h2 style={{ ...VISUALLY_HIDDEN, margin: 0 }}>Inspector</h2>
      {/*
        * The heading row disappears entirely when it would hold nothing but
        * the dismiss control. An empty bar with one × in it reads as a
        * rendering that lost its contents.
        */}
      <div
        style={{
          display: named || !atPointer ? "flex" : "none",
          alignItems: "baseline",
          flexWrap: "wrap",
          gap: "2px 8px",
          minWidth: 0,
          // Room for the dismiss control pinned to the pane's corner.
          paddingRight: atPointer ? 0 : 24,
        }}
      >
        {/*
          * The name, unless the page you are on is already that name.
          *
          * Jacked into one thing, the header says what it is and the strip
          * said it again three inches below — and the same string twice on one
          * screen reads as a mistake even when both are correct. What the
          * strip is FOR here is the actions.
          */}
        {!named ? null : (
          <>
            <strong style={{ fontSize: "0.9375rem", whiteSpace: "nowrap" }}>
              {menuAt?.title ??
                (selection.length === 1
                  ? nameOf(store, selection[0]!)
                  : `${selection.length} selected`)}
            </strong>
            {kinds.length > 0 || edge ? (
              <span
                style={{ fontSize: "0.75rem", color: "var(--graview-ink-faint)", whiteSpace: "nowrap" }}
              >
                {/* What ONE of each is called (`noun`), never the kind's key: "piece of kit", not "kit" (the tenth walk). */}
                {edge ? "relation" : kinds.map((kind) => nounOf(store.schema.tryDefinition(kind), kind)).join(" · ")}
              </span>
            ) : null}
            {/* The onward gesture, said at the moment it applies — picking a
                thing is exactly when "how do I go into it" arises, and the
                jacked-in header was the one place that answered, which is
                after you had already found out. */}
            {selection.length === 1 && !edge && menuAt?.face !== "pages" ? (
              <span
                style={{ fontSize: "0.75rem", color: "var(--graview-ink-faint)", whiteSpace: "nowrap" }}
              >
                {/* Said for the state the thing is in: on a district already
                    opened, the same gesture closes it. */}
                {view.expanded.includes(selection[0]!) ? "· double-click closes" : "· double-click opens"}
              </span>
            ) : null}
          </>
        )}

        <span style={{ flex: "1 1 auto" }} />

        {/* A menu needs no close control — Escape, click-away and choosing an
            action all close it, and a × in a context menu reads as a dialog
            that lost its way. The docked strip keeps it: clearing the
            selection is a real act there. */}
      </div>
      {atPointer ? null : (
        <button
          type="button"
          onClick={() => {
            setMenuAt(null);
            clear();
          }}
          aria-label="Clear selection"
          title="Clear selection"
          // Pinned to the pane's corner: a real 24px target that a narrow
          // header cannot push off the edge.
          style={{
            position: "absolute",
            top: 6,
            right: 6,
            flex: "0 0 auto",
            width: 24,
            height: 24,
            display: "grid",
            placeItems: "center",
            padding: 0,
            fontSize: "0.875rem",
            lineHeight: 1,
            borderRadius: 7,
          }}
        >
          ×
        </button>
      )}

      {atPointer ? (
        <input
          ref={typeField}
          type="text"
          data-testid="menu-type"
          // Where the keyboard lands as the menu opens, where a pointer is fine: the aim is to type what you want. On a phone it waits to be tapped, so no keyboard rises over the menu.
          {...(FINE_POINTER() ? {} : { "data-graview-not-first": "" })}
          value={typed}
          onChange={(event) => {
            // The first letter fetches what Enter will need; the filter itself never waits on it.
            if (typed === "" && event.target.value !== "" && aiDesk) preloadQuickAsk(aiDesk);
            setTyped(event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              // As Enter on the row itself: the keyboard on it first, so a form the act opens takes the keyboard from it.
              const row = litRow();
              row?.focus({ preventScroll: true });
              row?.click();
            } else if (event.key === "ArrowDown") {
              event.preventDefault();
              (litRow() ?? walkable()[0])?.focus();
            } else if (event.key === "ArrowUp") {
              // Round to the last row, as a menu's arrows go: a host's own row where one is drawn, else More… where the rest wait behind it.
              event.preventDefault();
              walkable().at(-1)?.focus();
            } else if (event.key === "Enter" && !litRow() && modeLit && fieldAsks) {
              event.preventDefault();
              runMode(modeLit);
            } else if (event.key === "Escape" && typed !== "") {
              // The words go first; the next Escape puts the menu away.
              event.preventDefault();
              event.stopPropagation();
              setTyped("");
            }
          }}
          placeholder={fieldAsks ? "Tell Graview what you want…" : "Type to filter…"}
          aria-label={fieldAsks ? `Tell Graview what you want with ${askedAbout}, or filter what can be done here` : "Filter what can be done here"}
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          enterKeyHint="go"
          style={{
            boxSizing: "border-box",
            width: "100%",
            font: "inherit",
            // A phone zooms into a field set under 16px.
            fontSize: "max(1rem, 16px)",
            padding: "5px 9px",
            borderRadius: 8,
            border: "1px solid var(--graview-edge)",
            background: "var(--graview-panel)",
            color: "var(--graview-ink)",
          }}
        />
      ) : null}

      {atPointer && modes.length > 0 ? (
        <div role="group" aria-label={modes.length > 1 ? "Chat or Better UI" : "Chat"} data-testid="menu-modes" style={{ display: "flex", gap: 6 }}>
          {modes.map((mode) => {
            const on = modeLit === mode;
            const label = mode === "chat" ? "Chat" : (better?.label ?? "Better UI");
            const mark = mode === "chat" ? "💬" : (better?.mark ?? "✨");
            return (
              <button
                key={mode}
                type="button"
                data-menu-mode={mode}
                {...(mode === "chat" ? { "data-menu-item": "ask-typed" } : {})}
                data-menu-lit={(lit === "mode" && on) || undefined}
                aria-pressed={on}
                aria-label={words && fieldAsks ? `${label}: ${words}` : label}
                // Better UI outlines the part it would change only while the pointer is on it or the keyboard in it (a finger: while it is down).
                {...(mode === "better" && better?.hint
                  ? {
                      onPointerEnter: () => hintBetter("pointer", true),
                      onPointerLeave: () => hintBetter("pointer", false),
                      onFocus: () => hintBetter("focus", true),
                      onBlur: () => hintBetter("focus", false),
                    }
                  : {})}
                onClick={() => runMode(mode)}
                onKeyDown={(event) => {
                  if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                  event.preventDefault();
                  event.stopPropagation();
                  const next = modes[(modes.indexOf(mode) + (event.key === "ArrowRight" ? 1 : modes.length - 1)) % modes.length]!;
                  setModeChosen(next);
                  asideRef.current?.querySelector<HTMLElement>(`[data-menu-mode="${next}"]`)?.focus();
                }}
                style={on ? MODE_ON : MODE_OFF}
              >
                <span aria-hidden="true">{mark}</span> {label}
                {lit === "mode" && on ? ENTER_MARK : null}
              </button>
            );
          })}
        </div>
      ) : null}

      {atPointer && words === "" && suggestedOpening.room > 0 ? (
        <div data-menu-section="suggested" {...(suggested.length > 0 ? { role: "group", "aria-label": "Suggested" } : { "aria-hidden": true })} style={{ display: "grid", gap: 2, borderTop: "1px solid var(--graview-edge)", paddingTop: 5, minHeight: suggestedOpening.room * 31 + 22 }}>
          {suggested.length > 0 ? <span aria-hidden="true" style={GROUP_HEAD}>Suggested</span> : null}
          {suggested.map((one, at) => (
            <button key={one.key} type="button" data-menu-item={`suggested-${at}`} data-suggested-mode={one.mode} onClick={() => takeSuggested(one)} style={{ ...ROW_STYLE, display: "flex", gap: 8, alignItems: "baseline", minWidth: 0 }}>
              <span aria-hidden="true" style={{ color: "var(--graview-accent)" }}>✦</span>
              <span title={one.label} style={{ flex: "1 1 auto", minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{one.label}</span>
              <span title={one.mode === "better" ? "Better UI" : "Chat"} style={{ fontSize: "0.8125rem" }}>
                <span aria-hidden="true">{one.mode === "better" ? "✨" : "💬"}</span>
                <span style={VISUALLY_HIDDEN}>{one.mode === "better" ? " (Better UI)" : " (Chat)"}</span>
              </span>
            </button>
          ))}
        </div>
      ) : null}

      {/*
        * A selected relation says WHAT IT MEANS — the declaration's own
        * sentence — and offers both of its ends as the next place to stand.
        */}
      {edge && edgeEnds ? (
        <div style={{ display: "grid", gap: 6 }}>
          {edgeSaid ? (
            <p
              data-testid="edge-said"
              style={{ margin: 0, fontSize: "0.8125rem", lineHeight: 1.45, color: "var(--graview-ink-muted)" }}
            >
              {edgeSaid}
            </p>
          ) : null}
          {/* A link made less than sure says so where its acts are, a long press's answer as much as a click's (FR-172). */}
          {unsure ? (
            <p data-testid="edge-provisional" style={{ margin: 0, fontSize: "0.8125rem", lineHeight: 1.45, color: "var(--graview-ink-muted)" }}>
              {provenanceWords(unsure)}
            </p>
          ) : null}
          <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
            {([
              ["from", edgeEnds.from],
              ["to", edgeEnds.to],
            ] as const).map(([which, end], index) => (
              <Fragment key={which}>
                {index === 1 ? (
                  <span aria-hidden="true" style={{ color: "var(--graview-ink-faint)" }}>
                    →
                  </span>
                ) : null}
                {end ? (
                  <button
                    type="button"
                    data-testid={`edge-${which}`}
                    onClick={() => set([end.id])}
                    title={`Select ${nameOf(store, end.id)}`}
                    style={{ fontSize: "0.8125rem", padding: "3px 9px", borderRadius: 6 }}
                  >
                    {nameOf(store, end.id)}
                  </button>
                ) : (
                  <span style={{ fontSize: "0.8125rem", color: "var(--graview-ink-faint)" }}>gone</span>
                )}
              </Fragment>
            ))}
          </div>
        </div>
      ) : null}

      {/* A record a person said to leave alone says so where its acts are: tidying passes it by, and "Allow tidying again" is among them. */}
      {!edge && selection.length === 1 && isLeftAlone(store, selection[0]!) ? (
        <p data-testid="left-alone" style={{ margin: 0, fontSize: "0.8125rem", lineHeight: 1.45, color: "var(--graview-ink-muted)" }}>
          Left alone: nothing automated changes it.
        </p>
      ) : null}

      {/* What is true about it. The pane has the room to say the whole
          sentence; anything beyond the first two stays a count with the
          full list in the tooltip. */}
      {/* At the pointer, what is true about it is read after More… with the rest, never between Suggested and the acts. */}
      {said.length > 0 ? (
        <div
          data-testid="observations"
          title={said.map((observation) => observation.text).join("\n")}
          hidden={folded}
          style={{ display: folded ? "none" : "grid", gap: 3 }}
        >
          {said.slice(0, 2).map((observation) => (
            <p
              key={observation.id}
              style={{
                margin: 0,
                fontSize: "0.8125rem",
                lineHeight: 1.45,
                color: "var(--graview-ink-muted)",
              }}
            >
              {observation.text}
              {observation === said[1] && said.length > 2 ? (
                <span style={{ color: "var(--graview-ink-faint)" }}> +{said.length - 2}</span>
              ) : null}
            </p>
          ))}
        </div>
      ) : null}


      {atPointer ? startSections.map((section) => <SectionDrawn key={section.id} section={section} lit={lit} close={() => setMenuAt(null)} />) : null}

      {failed ? (
        <p
          data-testid="refused"
          style={{ margin: 0, fontSize: "0.8125rem", lineHeight: 1.45, color: "var(--graview-warn)" }}
        >
          {failed}
        </p>
      ) : null}

      {searchable ? (
        <input
          data-testid="action-filter"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={`Filter ${arranged.length} actions…`}
          aria-label="Filter actions"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              // Clearing the filter must not also clear the selection —
              // the document-level Escape stays out of it either way.
              event.stopPropagation();
              if (query.length > 0) setQuery("");
              // An empty field releases the key: blurred, the NEXT Escape
              // reaches the product-wide back-out instead of dying here.
              else event.currentTarget.blur();
              return;
            }
            if (event.key === "Enter" && matched?.length === 1) {
              const sole = matched[0]!;
              // What cannot be taken back is never one generic keystroke:
              // the destructive tail keeps requiring the aimed click.
              if (sole.destructive) return;
              if (sole.open.length > 0) setPending(sole.id);
              else if (act(sole)) setQuery("");
            }
          }}
          style={{
            font: "inherit",
            fontSize: "0.875rem",
            padding: "5px 9px",
            borderRadius: 8,
            border: "1px solid var(--graview-edge)",
            background: "var(--graview-panel)",
            color: "var(--graview-ink)",
          }}
        />
      ) : null}
      {matched !== null && matched.length === 0 ? (
        <p
          data-testid="no-matches"
          style={{ margin: 0, fontSize: "0.8125rem", lineHeight: 1.45, color: "var(--graview-ink-muted)" }}
        >
          Nothing offered here matches “{query.trim()}”.
        </p>
      ) : null}
      {/* A read-only store says nothing of the acts it takes none of (Graview HQ feature:f-embed-read-only-mount). */}
      {(words !== "" && shown.length === 0) || ((gain || store.readOnly) && affordances.length === 0) ? null : affordances.length === 0 && !waiting && selection.length === 0 ? null : affordances.length === 0 && !waiting ? (
        /*
         * An empty action list is a RESULT, not a blank space. Saying which
         * kind has no mutations declaring it as a subject is the same honesty
         * the check CLI gives an agent, pointed at a person.
         *
         * Except when the derivation has already said something truer: an
         * act that exists and cannot act YET — "Place a feature" cannot
         * begin until there is a zone — is not "no mutation declares it as a
         * subject", and saying both would be saying one wrong thing loudly.
         */
        <p
          data-testid="no-affordances"
          style={{ margin: 0, fontSize: "0.8125rem", lineHeight: 1.45, color: "var(--graview-ink-muted)" }}
        >
          {withheld.length > 0
            ? // "Nothing can be done" would be a lie here: things can be
              // done, by somebody else. Which is a different sentence.
              `Nothing you may do with ${
                edge
                  ? "this relation"
                  : subjectKinds.length === 1
                    ? withArticle(nounOf(store.schema.tryDefinition(subjectKinds[0]!), subjectKinds[0]!))
                    : "this mix of kinds"
              } — ${withheld.length} action${withheld.length === 1 ? "" : "s"} withheld.`
            : edge
              ? `There is nothing to do with this line here: nothing in this app makes or breaks “${edgeWords(store.schema, store.graph.getNode(edge.from)?.kind ?? "", edge.kind, "out")}”.`
              : emptyWords(store, subjectKinds, selection)}
        </p>
      ) : (
        <ol
          {...roving}
          data-testid="affordances"
          style={{
            margin: 0,
            padding: 0,
            listStyle: "none",
            display: "flex",
            // A pane and a menu both read as a column. Same list, same
            // components, same order.
            flexDirection: "column",
            flexWrap: "nowrap",
            gap: 2,
          }}
        >
          {sections.map((section, index) => (
            <Fragment key={`${section.heading ?? "plain"}-${index}`}>
              {/* The violation these repairs answer, said over them — or,
                  for the tie group, a quiet caption: a heading is not a
                  warning unless a rule is actually broken. */}
              {section.heading ? (
                // A real list item, not a presentational one: a list whose
                // direct child has no list-item role is invalid to assistive
                // technology (axe's "list" rule), and the heading is content —
                // the finding these repairs answer is exactly what a screen
                // reader should hear before them.
                <li
                  data-graview-heading={section.tone}
                  style={{
                    fontSize: "0.75rem",
                    lineHeight: 1.4,
                    color:
                      section.tone === "violation"
                        ? "var(--graview-warn)"
                        : "var(--graview-ink-faint)",
                    ...(section.tone !== "violation"
                      ? { letterSpacing: "0.12em", textTransform: "uppercase" as const, fontSize: "0.75rem" }
                      : {}),
                    padding: "2px 2px 1px",
                    marginTop: index > 0 ? 6 : 0,
                  }}
                >
                  {section.tone === "violation" ? "⚠ " : ""}
                  {section.tone === "violation" ? trim(section.heading) : section.heading}
                </li>
              ) : index > 0 ? (
                <li
                  aria-hidden="true"
                  style={{ borderTop: "1px solid var(--graview-edge)", margin: "6px 0 3px" }}
                />
              ) : null}
              {section.items.map((affordance) => (
                <li
                  key={affordance.id}
                  hidden={behindMore.has(affordance.id)}
                  style={{ display: behindMore.has(affordance.id) ? "none" : "flex", gap: 2, alignItems: "stretch" }}
                  onKeyDown={(event) => {
                    // Its pin is beside it: the arrow to the right, and back.
                    if (event.metaKey || event.ctrlKey || event.altKey) return;
                    const own = event.currentTarget.querySelector<HTMLElement>("[data-affordance]");
                    const pin = event.currentTarget.querySelector<HTMLElement>("[data-pin-for]");
                    const onPin = event.target === pin;
                    const to = event.key === "ArrowRight" && !onPin ? pin : onPin && ["ArrowLeft", "ArrowUp", "ArrowDown"].includes(event.key) ? own : null;
                    if (!to) return;
                    event.preventDefault();
                    event.stopPropagation();
                    to.focus();
                  }}
                >
                  <button
                    type="button"
                    {...{ [ROVING_ITEM]: "" }}
                    data-affordance={affordance.id}
                    /*
                     * Where the derivation put it. The sections regroup the
                     * list — pinned, its ties, the broken rule's own — so
                     * the row's place on screen is not the rank, and only
                     * the rank can say whether this pane and the record
                     * page agree about what leads.
                     */
                    data-rank={affordance.rank}
                    data-graview-destructive={affordance.destructive || undefined}
                    data-menu-lit={lit === `act:${affordance.id}` || undefined}
                    aria-pressed={pending === affordance.id}
                    title={affordance.why}
                    style={{
                      padding: "5px 10px",
                      fontSize: "0.875rem",
                      borderRadius: 8,
                      width: "100%",
                      textAlign: "left",
                      /*
                       * In the pane an action looks PRESSABLE — border and
                       * ground, like every other button in the product. Rows
                       * of bare text read as a list of remarks, and nobody
                       * presses a remark. The pointer menu keeps menu rows;
                       * a menu's own frame already says "choose one".
                       */
                      // Longhands, always present: a `border` shorthand with a
                      // `borderColor` that comes and goes as the act is
                      // opened and applied is a React warning on every
                      // rerender, and the color is the only part that moves.
                      borderWidth: 1,
                      borderStyle: "solid",
                      borderColor:
                        pending === affordance.id
                          ? "var(--graview-accent)"
                          : atPointer
                            ? "transparent"
                            : "var(--graview-edge)",
                      background: atPointer ? "none" : "var(--graview-panel)",
                      boxShadow: "none",
                      // What cannot be taken back says so before it is
                      // pressed — and the ranking has already put it last.
                      ...(affordance.destructive ? { color: "var(--graview-warn)" } : {}),
                      ...(pending === affordance.id ? { color: "var(--graview-accent)" } : {}),
                      ...(lit === `act:${affordance.id}` ? LIT_STYLE : {}),
                    }}
                    onClick={() => {
                      if (affordance.open.length > 0) {
                        setPending(pending === affordance.id ? null : affordance.id);
                        return;
                      }
                      act(affordance);
                    }}
                  >
                    {affordance.label}
                    {affordance.open.length > 0 ? (
                      <span style={{ color: "var(--graview-ink-faint)" }}> …</span>
                    ) : null}
                    {lit === `act:${affordance.id}` ? ENTER_MARK : null}
                    {matched?.length === 1 &&
                    matched[0]?.id === affordance.id &&
                    !affordance.destructive ? (
                      // The searcher's promise, made visible exactly when
                      // it holds: Enter runs the one act left standing.
                      <span
                        aria-hidden="true"
                        title="Enter runs it"
                        style={{ float: "right", color: "var(--graview-ink-faint)", fontSize: "0.75rem" }}
                      >
                        ↵
                      </span>
                    ) : null}
                  </button>
                  {/*
                    * The other hand on the pin. The dev pinned an act by
                    * declaring it; this is the person's side of the same
                    * fact, kept in their browser, outranking the dev's.
                    * Unpinning is the same gesture.
                    */}
                  <button
                    type="button"
                    data-testid="pin-toggle"
                    // Reached by the arrow from its act, not by a Tab of its own.
                    tabIndex={-1}
                    data-pin-for={affordance.mutation}
                    aria-pressed={affordance.pinned !== undefined}
                    aria-label={
                      affordance.pinned !== undefined
                        ? `Unpin ${affordance.label}`
                        : `Pin ${affordance.label}`
                    }
                    title={
                      affordance.pinned === "declared"
                        ? "Pinned by the app — unpin it for yourself"
                        : affordance.pinned === "user"
                          ? "Unpin"
                          : "Pin to the top"
                    }
                    onClick={() =>
                      setPins(togglePin(pins, affordance.mutation, declaredPins.has(affordance.mutation)))
                    }
                    style={{
                      flex: "0 0 auto",
                      width: 24,
                      minHeight: 24,
                      display: "grid",
                      placeItems: "center",
                      padding: 0,
                      fontSize: "0.75rem",
                      border: "1px solid transparent",
                      background: "none",
                      boxShadow: "none",
                      borderRadius: 7,
                      /*
                       * WHOSE pin, said in the ink: the person's in the
                       * accent, the app's in quiet body ink. Two filled
                       * stars in one color left no way to tell which pin
                       * was yours to regret.
                       */
                      color:
                        affordance.pinned === "user"
                          ? "var(--graview-accent)"
                          : affordance.pinned === "declared"
                            ? "var(--graview-ink-muted)"
                            : "var(--graview-ink-faint)",
                    }}
                  >
                    {affordance.pinned !== undefined ? "★" : "☆"}
                  </button>
                </li>
              ))}
            </Fragment>
          ))}
          {hidden > 0 && !atPointer ? (
            <li>
              <button
                type="button"
                {...{ [ROVING_ITEM]: "" }}
                onClick={() => setExpanded(true)}
                // What it DOES, not what is behind it. "+9 more" is a label
                // on a quantity; this is a control, and a control says what
                // pressing it will do.
                title={`Show all ${affordances.length} actions`}
                style={{ padding: "4px 10px", fontSize: "0.875rem", borderRadius: 8 }}
              >
                Show {hidden} more
              </button>
            </li>
          ) : null}
        </ol>
      )}

      {/*
        * Actions you may not take are SHOWN, disabled, with the reason.
        *
        * Hiding them teaches people the software is broken — they saw a
        * colleague do this yesterday and now the button is gone, so the
        * software is unreliable rather than the permission being deliberate.
        * The framework already treats an empty action list as a result and
        * explains it; this is the same honesty pointed at a different cause.
        */}
      {gain ? (
        <button
          type="button"
          data-testid="sign-in"
          onClick={() => {
            setMenuAt(null);
            gain.run();
          }}
          style={SIGN_IN_ROW}
        >
          {gain.label}
        </button>
      ) : null}
      {withheldShown.length > 0 ? (
        <ul
          hidden={withheldFolded}
          data-testid="withheld"
          style={{
            margin: 0,
            padding: 0,
            listStyle: "none",
            display: withheldFolded ? "none" : "flex",
            flexDirection: "column",
            flexWrap: "nowrap",
            gap: 2,
          }}
        >
          {withheldShown.slice(0, atPointer || allWithheld ? withheldShown.length : 3).map((action) => (
            <li key={action.id} style={{ display: "grid", gap: 2 }}>
              <button
                type="button"
                disabled
                data-affordance={action.id}
                data-rank={action.rank}
                data-withheld={withheldWho(principal, action.refusal)}
                style={{
                  padding: "4px 10px",
                  fontSize: "0.875rem",
                  borderRadius: 8,
                  borderStyle: "dashed",
                  width: "100%",
                  textAlign: "left",
                  background: "none",
                }}
              >
                <s>{action.label}</s>
              </button>
              {/*
                * THE REASON, OUT LOUD. It was a `title` on a DISABLED button
                * — which cannot be focused, so a keyboard had no way to ask
                * and a pointer had to hover a dead control to find out. The
                * pages face has always said the sentence in the open; this
                * is the same sentence, in the same place as the strike.
                */}
              <span
                data-testid="withheld-why"
                style={{
                  fontSize: "0.8125rem",
                  lineHeight: 1.4,
                  color: "var(--graview-ink-muted)",
                  padding: "0 10px",
                }}
              >
                {action.refusal.message}
              </span>
            </li>
          ))}
          {/*
            * NOT HIDDEN, THEN. The rail showed the first three withheld acts
            * and dropped the rest without a word: a producer standing on a
            * song saw three struck through and could not learn that seven
            * more were the artist's.
            */}
          {!atPointer && !allWithheld && withheld.length > 3 ? (
            <li>
              <button
                type="button"
                data-testid="withheld-more"
                onClick={() => setAllWithheld(true)}
                title={`Show all ${withheld.length} actions this seat may not take`}
                style={{ padding: "4px 10px", fontSize: "0.875rem", borderRadius: 8 }}
              >
                Show {withheld.length - 3} more withheld
              </button>
            </li>
          ) : null}
        </ul>
      ) : null}

      {moreWaits ? (
        <button
          type="button"
          data-menu-item="more"
          onClick={(event) => {
            /* The keyboard goes on to the first of what was waiting, where a person reading down would be next. */
            const menu = event.currentTarget.parentElement;
            const waiting = [...(menu?.querySelectorAll<HTMLElement>("li[hidden], [data-menu-more][hidden]") ?? [])];
            setExpanded(true);
            requestAnimationFrame(() => {
              for (const one of waiting) {
                const to = one.querySelector<HTMLElement>("button:not([disabled]), a[href], input");
                if (to && to.getClientRects().length > 0) return to.focus();
              }
            });
          }}
          style={{ ...ROW_STYLE, color: "var(--graview-ink-muted)" }}
        >
          More…
        </button>
      ) : null}
      {atPointer && endSections.length > 0 ? (
        <div data-menu-more="" hidden={folded} style={{ display: folded ? "none" : "contents" }}>
          {/* A section drawn in place of rows (the AI's) is drawn only once More… is pressed: Suggested is what asks the Fast slot as the menu opens. */}
          {endSections.filter((section) => !folded || !section.render).map((section) => <SectionDrawn key={section.id} section={section} lit={lit} close={() => setMenuAt(null)} />)}
        </div>
      ) : null}

      {/* What worked before, like these words: chosen, asked and previewed on the card (Roadmap f-menu-learns). */}
      {toldShown.length > 0 ? (
        <div data-menu-section="told" role="group" aria-label="Suggested" style={{ display: "grid", gap: 2, borderTop: "1px solid var(--graview-edge)", paddingTop: 5 }}>
          {toldShown.map((one) => (
            <button key={one.key} type="button" data-menu-item={one.key} data-told-suggestion={one.telling.id} data-menu-lit={lit === one.key || undefined} onClick={() => takeTold(one)} style={{ ...ROW_STYLE, ...(lit === one.key ? LIT_STYLE : {}) }}>
              {one.label}
              {lit === one.key ? ENTER_MARK : null}
            </button>
          ))}
        </div>
      ) : null}
      {atPointer && words !== "" && !askRow && lit === null && shown.length === 0 && withheldShown.length === 0 ? (
        <p data-testid="menu-no-match" style={{ margin: 0, fontSize: "0.8125rem", lineHeight: 1.45, color: "var(--graview-ink-muted)" }}>
          Nothing here matches “{words}”.
        </p>
      ) : null}
      {atPointer ? lastSections.map((section) => <SectionDrawn key={section.id} section={section} lit={lit} close={() => setMenuAt(null)} />) : null}

      {/* The arguments appear in place, under the action that asked for them,
          rather than turning the strip into a form. */}
      {open ? (
        <AnswerArgs
          affordance={open}
          // On a refusal the prompt stays put with the reason beside it, so
          // a rejected answer can be corrected rather than retyped blind.
          onApply={(args) => {
            if (act(open, args)) setPending(null);
            else return refusedArgs.current;
          }}
          onCancel={() => setPending(null)}
        />
      ) : null}
    </section>
  );
}

/** Whether this is somewhere a person types: a field, a box of text. */
function typingIn(element: HTMLElement): boolean {
  if (element.isContentEditable || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) return true;
  return element instanceof HTMLInputElement && !["button", "submit", "reset", "checkbox", "radio", "image", "file", "color", "range"].includes(element.type);
}

/** A menu's row, and the one Enter runs from the field, lit, with the key that runs it said. */
const ROW_STYLE = { padding: "5px 10px", fontSize: "0.875rem", borderRadius: 8, width: "100%", textAlign: "left", borderWidth: 1, borderStyle: "solid", borderColor: "transparent", background: "none", boxShadow: "none" } as const;
const LIT_STYLE = { background: "var(--graview-panel-muted)" } as const;
/** One object for the graph as it stands, a new one once anything is applied: what a list's Suggested is asked again by. */
const STAMPS = /* @__PURE__ */ new WeakMap<object, { readonly length: number; readonly stamp: object }>();
/** The Suggested rows' candidates on what a menu is on (`suggestionCandidates`): an act filled in, never the bare act a row below already offers. */
function candidatesHere(store: Store<AnySchema>, on: string | undefined, affordances: readonly Affordance[], struck: readonly { readonly label: string }[], nudges: readonly string[], told: readonly { readonly key: string; readonly label: string }[], asks: boolean): MenuSuggestion[] {
  const record = on !== undefined ? (store.graph.getNode(on) as (Record<string, unknown> & { kind: string }) | undefined) : undefined;
  const acts = filledActs(affordances, record, record ? Object.entries(choiceWords(store.schema, [record.kind])).find(([kind]) => kind === record.kind)?.[1] : undefined, record ? nameOf(store, record.id as string) : undefined);
  return suggestionCandidates({ nudges, told, acts, asks, rows: [...affordances, ...struck].map((one) => one.label) });
}

/** What the Fast slot's answer depends on: the record the menu is on (a new object whenever it changes), else the graph as it stands. */
const dependsHere = (store: Store<AnySchema>, on: string | undefined): object => (on !== undefined ? (store.graph.getNode(on) as object | undefined) : undefined) ?? graphStamp(store);

/**
 * THE SUGGESTED ROWS ASKED FOR AT THE PRESS (Graview HQ
 * feature:f-menu-first-frames-follow-ups): the right button's press, or a
 * finger held on its way to a long press, works out the candidates the menu
 * will show — the acts derived for what it is on, what worked here before
 * as it was read ahead, a part's nudges — and starts the Fast slot's call
 * then, which the menu takes up as it draws (`askSuggested`), rather than
 * starting it as it renders.
 */
export function prepareSuggested(ai: HostAi | undefined, desk: AiDesk | undefined, store: Store<AnySchema>, target: Pick<MenuTarget, "on" | "about">, asked: AffordancesAsked<AnySchema> & { readonly principal: Principal; readonly sections: readonly MenuSection[]; readonly name?: string }): void {
  const better = asked.sections.find((section) => section.mode)?.mode;
  // Where the quick ask is drawn, as `useQuickAskDrawn` says it.
  const asks = desk !== undefined && heldOf(desk).drawn > 0;
  // Nothing to suggest where the menu has neither the quick ask nor a part to make better (its modes).
  if (!asks && !better) return;
  const focus = target.on ?? target.about[target.about.length - 1];
  const { affordances, withheld } = prepareAffordances(store, target.about, { principal: asked.principal, ...(asked.providers ? { providers: asked.providers } : {}), pins: loadPins(), ...(focus === undefined ? {} : { focus }) });
  const on = target.on ?? (target.about.length === 1 ? target.about[0] : undefined);
  const ask = (told: readonly { readonly key: string; readonly label: string }[]) => {
    const candidates = candidatesHere(store, on, affordances, withheld, better?.nudges?.() ?? [], told, asks);
    void askSuggested(ai, candidates, { name: asked.name ?? (on !== undefined ? nameOf(store, on) : "this"), better: better !== undefined, depends: dependsHere(store, target.on) });
  };
  const told = asks ? toldAhead(ai, store, asked.principal, target.on) : undefined;
  if (told) void told.then(ask, () => ask([]));
  else ask([]);
}

function graphStamp(store: { readonly log: { all(): readonly unknown[] } }): object {
  const length = store.log.all().length;
  const held = STAMPS.get(store);
  if (held && held.length === length) return held.stamp;
  const stamp = { length };
  STAMPS.set(store, { length, stamp });
  return stamp;
}
/** Whether the pointer is a fine one (a mouse, a trackpad): there the menu's field takes the keyboard as it opens. */
const FINE_POINTER = () => typeof matchMedia === "function" && matchMedia("(pointer: fine)").matches;
const MODE_BASE = { display: "inline-flex", alignItems: "center", gap: 5, minHeight: 30, padding: "0 11px", fontSize: "0.8125rem", borderRadius: 999, cursor: "pointer", borderWidth: 1, borderStyle: "solid", boxShadow: "none" } as const;
const MODE_ON = { ...MODE_BASE, borderColor: "var(--graview-accent)", background: "color-mix(in srgb, var(--graview-accent) 14%, transparent)", color: "var(--graview-ink)", fontWeight: 600 } as const;
const MODE_OFF = { ...MODE_BASE, borderColor: "var(--graview-edge)", background: "none", color: "var(--graview-ink-muted)" } as const;
const GROUP_HEAD = { fontSize: "0.6875rem", letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--graview-ink-faint)", padding: "0 10px" } as const;
const ENTER_MARK = (
  <span aria-hidden="true" title="Enter runs it" style={{ float: "right", color: "var(--graview-ink-faint)", fontSize: "0.75rem" }}>
    ↵
  </span>
);

/** One shared empty, for a visitor told the way in instead. */
const NOTHING_WITHHELD: readonly never[] = [];

/**
 * A SECTION BESIDE THE ACTS (`menuSections`, or a face's own): its rows,
 * each pressed to close the menu and run, or what it draws itself. Rows of
 * the acts' own look, so the menu reads as one list.
 */
function SectionDrawn({ section, lit = null, close }: { readonly section: MenuSection; readonly lit?: string | null; readonly close: () => void }) {
  return (
    <div
      data-menu-section={section.id}
      {...(section.heading ? { role: "group", "aria-label": section.heading } : {})}
      style={{ display: "grid", gap: 2, borderTop: "1px solid var(--graview-edge)", paddingTop: 5 }}
    >
      {section.heading ? (
        <p aria-hidden="true" style={{ margin: 0, padding: "2px 2px 1px", fontSize: "0.75rem", lineHeight: 1.4, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--graview-ink-faint)" }}>
          {section.heading}
        </p>
      ) : null}
      {section.items && section.items.length > 0 ? (
        <ul style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexDirection: "column", gap: 2 }}>
          {section.items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                data-menu-item={item.id}
                data-menu-lit={lit === `item:${item.id}` || undefined}
                onClick={() => {
                  close();
                  item.run();
                }}
                style={{ ...ROW_STYLE, ...(lit === `item:${item.id}` ? LIT_STYLE : {}) }}
              >
                {item.label}
                {item.hint ? <span style={{ color: "var(--graview-ink-faint)" }}> · {item.hint}</span> : null}
                {lit === `item:${item.id}` ? ENTER_MARK : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {section.render?.(close)}
    </div>
  );
}
