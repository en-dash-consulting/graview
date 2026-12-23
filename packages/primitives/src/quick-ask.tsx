import { layer, nameOfAuthor, pluralOf, type AnySchema } from "@graview/core";
import { aiTargetOf, catalogOf, existingViewsOf, recordsOfTarget, type AiCandidate, type AiTarget } from "@graview/core/catalog";
import { search } from "@graview/core/search";
import { useAiDeskState, useGraview } from "@graview/react/provider";
import { applyAffordance, deriveAffordances, previewAffordance } from "@graview/tools/derive";
import { answerHere, FIND_CAN_LOOK, plainly, targetWords, type InlineResult } from "@graview/tools/inline-ai";
import type { Affordance } from "@graview/tools/frame";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { askOf, drawPanel, GhostTray, takeOffer } from "./inline-ai-menu.js";
import { useInlineEnv } from "./inline-ai-env.js";
import { openQuickAsk, type QuickAskOpening } from "./quick-ask-desk.js";
import { VISUALLY_HIDDEN } from "./primitives/measure.js";
import type { AppPlan } from "./quick-ask-plan.js";
import type { Telling, TellingChange, ToldStore } from "@graview/core/told";
import { toldChunk as toldCard } from "./told-chunk.js";
import "./frame.js"; // A door: tied to what the page drew first (TIED DOORS, packages/primitives/src/frame.ts).

/*
 * WHAT WAS TOLD, FETCHED APART (Roadmap f-menu-learns): the telling, its
 * thumbs and the like ones that worked are a chunk of their own, asked for
 * once the card is open and the page is idle, and only where the host keeps
 * tellings — never in the way of the bar, the answer or its first paint.
 * The handle is every door's (`told-chunk.ts`): fetched by the menu, it is
 * here for the card too.
 */
const Rate = /* @__PURE__ */ toldCard.part((module, props: { readonly told: ToldStore; readonly telling: Telling }) => <module.RateTelling {...props} />, { quiet: true });
/**
 * FIND, ASKED FOR THESE WORDS: the face's own Find box — the scene's, or the
 * pages' — given the words as if typed, so it answers them its own way, the
 * keyboard in it. False where no Find box is drawn.
 */
const FIND_BOX = '[data-testid="find-box"], [data-testid="nav-find"]';
function findIn(within: ParentNode, words: string): boolean {
  const box = within.querySelector<HTMLInputElement>(FIND_BOX);
  if (!box) return false;
  // The bar keeps the box put away until it is asked for (Graview HQ feature:f-one-menu-as-drawn).
  if (box.getClientRects().length === 0) {
    const bar = box.closest<HTMLElement>("[data-graview-app-bar]");
    // Shown at once, so the keyboard is in the box before the next key; the bar's own state follows the event.
    bar?.setAttribute("data-finding", "");
    bar?.dispatchEvent(new CustomEvent("graview:open-find")); // OPEN_FIND_EVENT (app-bar.tsx)
  }
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(box, words);
  box.dispatchEvent(new Event("input", { bubbles: true }));
  box.focus({ preventScroll: true });
  return true;
}

/** After the next paint: what is kept never holds up what is drawn. */
const afterPaint = (run: () => void): void => {
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => setTimeout(run, 0));
  else setTimeout(run, 0);
};
const freshTellingId = (): string => `tl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/**
 * THE COMMAND BAR AND ITS ANSWER CARD (`quick-ask-door.tsx`), fetched when
 * first opened.
 *
 * One card beside what it is about. Opened, it is the bar: a field that
 * completes the acts on the target, "Show …" for the panels the catalog can
 * draw of it, its places and its records, and — for words that are a
 * question — "Ask: ‘…’". Asked, the same card holds the answer: a few
 * sentences, the places, records and panels that act on it, and the
 * changes it proposes as a ghost on the card, accepted all or some as one
 * batch, with its one undo. Its field
 * stays, for a follow-up: asked there, the answer replaces the one before,
 * and the model is told only that one step back.
 */

export interface QuickAskCardProps {
  readonly face: "scene" | "pages";
  readonly opening: QuickAskOpening;
  readonly close: () => void;
}

/** One row of the bar's list: what it is, how it reads, and what taking it does. */
interface Row {
  readonly id: string;
  readonly kind: "act" | "show" | "place" | "record" | "ask";
  readonly label: string;
  readonly hint?: string;
  readonly take: () => void;
}

/** What the card answered, or is answering — and, where the app lacked what was asked, the plan that would finish it. */
interface Answering {
  readonly said: string;
  readonly result: InlineResult | null;
  readonly plan?: AppPlan | { readonly refused: string };
}

/** Where a plan offered on the card stands: offered, on its way, landed (with its one way back), or set aside. */
type PlanState = { readonly state: "offered" } | { readonly state: "applying" } | { readonly state: "applied"; readonly undo?: () => void | Promise<void>; readonly note?: string } | { readonly state: "declined"; readonly said: string } | { readonly state: "undone" };

/** Words in the follow-up that say yes, or no, to a plan the card asks about. */
const YES = /^(yes|yep|yeah|sure|ok(ay)?|do it|go ahead|please do)\b/i;
const NO = /^(no|nope|don'?t|not now|never ?mind)\b/i;

/**
 * THE RECORDS A LIST OR A PLACE SHOWS (Roadmap f-menu-type-anything): what
 * "these" and "all the tasks in this list" mean — the ones drawn on the
 * page, of the target's kind where it has one; on the scene, every record
 * of the kind this reader may see.
 */
function membersOf(store: { readonly graph: { getNode(id: string): { readonly kind: string } | undefined; allNodes(): readonly { readonly id: string; readonly kind: string }[] } }, target: AiTarget, face: "scene" | "pages"): readonly string[] {
  const kind = target.on === "list" ? target.kind : target.on === "lens" ? target.kind : undefined;
  // A selection is those records; what a record holds the Fast slot reads from the graph (`decideOverTheGraph`).
  if (target.on === "selection") return target.ids;
  if (target.on !== "list" && target.on !== "lens") return [];
  if (face === "pages" && typeof document !== "undefined") {
    const ids = new Set<string>();
    for (const element of document.querySelectorAll("main [data-graview-listed], main [data-graview-record], main [data-graview-pick]")) {
      const id = element.getAttribute("data-graview-listed") ?? element.getAttribute("data-graview-record") ?? element.getAttribute("data-graview-pick");
      const node = id ? store.graph.getNode(id) : undefined;
      if (id && node && (kind === undefined || node.kind === kind)) ids.add(id);
    }
    if (ids.size > 0) return [...ids];
  }
  return kind ? store.graph.allNodes().filter((node) => node.kind === kind).map((node) => node.id) : [];
}

/** Words that say what kind of row is wanted, not which: "show", "go to", "open". */
const LEADING = new Set(["show", "go", "to", "open", "the", "a", "an", "me"]);
const folded = (text: string): string => text.toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "");
/** Whether every word typed (but the leading ones) is in the row's words. */
const fits = (label: string, words: readonly string[]): boolean => {
  const said = folded(label);
  return words.every((word) => said.includes(word));
};
// Never an acronym's: "CVEs open" stays, never "cVEs open".
const sentenceCase = (text: string): string => (text && !/^.\p{Lu}/u.test(text) ? `${text[0]!.toLowerCase()}${text.slice(1)}` : text);

/** How many of each kind of row the bar lists. */
const MOST = { act: 4, show: 3, place: 3, record: 4 } as const;
/** The card's width on a desk, and its distance from what it stands beside and from the window's edges. */
const WIDTH = 360;
const GAP = 12;

export function QuickAskCard({ face, opening, close }: QuickAskCardProps) {
  const env = useInlineEnv();
  const { setMenuAt, aiHere, session, people, seats, onProposeChange, composeChange } = useGraview<AnySchema>();
  const [planState, setPlanState] = useState<PlanState>({ state: "offered" });
  const target = useMemo<AiTarget>(() => opening.target ?? aiTargetOf(opening.pointed ?? { about: [] }, (id) => env.store.graph.has(id)), [opening, env.store]);
  const about = useMemo(() => targetWords(env.store, target, env.places), [env.store, target, env.places]);
  const [words, setWords] = useState("");
  const [active, setActive] = useState(-1);
  const [answering, setAnswering] = useState<Answering | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const pane = useRef<HTMLElement | null>(null);
  const field = useRef<HTMLInputElement | null>(null);
  const mark = useRef<HTMLSpanElement | null>(null);
  const list = useId();
  const live = useRef(true);
  const { ghost: held } = useAiDeskState(env.desk);
  /* WHAT WAS TOLD (Roadmap f-menu-learns): this card's latest telling, kept with the host's door, and the watch on how it ends. */
  const [telling, setTelling] = useState<Telling | null>(null);
  const told = useRef<{ readonly id: string; readonly conversation: string; readonly interaction: string; kept?: boolean; queued?: TellingChange; stop?: () => void } | null>(null);
  /* A change to this card's telling: handed on once it is kept, held until then. */
  const toldSay = useCallback(
    (change: TellingChange) => {
      const now = told.current;
      if (!now || !env.ai.told) return;
      if (now.kept && toldCard.current) toldCard.current.changeTelling(env.ai.told, now.id, change);
      else now.queued = { ...now.queued, ...change };
    },
    [env.ai.told],
  );
  /* Open, and the page idle: the telling's chunk and what the host has kept, so an Enter has its examples at hand without waiting. */
  useEffect(() => {
    const keeps = env.ai.told;
    if (!keeps) return;
    const idle = globalThis as { requestIdleCallback?: (run: () => void, options?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    const go = () => void toldCard.load().then((module) => module.toldListed(keeps), () => undefined);
    if (idle.requestIdleCallback) {
      const asked = idle.requestIdleCallback(go, { timeout: 1500 });
      return () => idle.cancelIdleCallback?.(asked);
    }
    const later = setTimeout(go, 200);
    return () => clearTimeout(later);
  }, [env.ai.told]);
  useEffect(
    () => () => {
      live.current = false;
      // Put away with nothing done: abandoned — unless a change it proposed still waits on the tray, whose answer the watch hears.
      const last = told.current;
      const waitingOn = env.desk.get().ghost;
      if (last && !(waitingOn && waitingOn.ghost.interaction === last.interaction && waitingOn.batch === undefined)) toldSay({ outcome: "abandoned" });
      // Put away with a change still proposed on it: the change waits on the tray at the foot instead.
      const waiting = env.desk.get().ghost;
      if (waiting?.onCard) env.desk.setGhost({ ...waiting, onCard: false });
    },
    [env.desk],
  );

  /*
   * GRAVIEW IS HERE WHILE IT THINKS (Roadmap f-menu-type-anything): from the
   * words asked until this card is put away — its close, Escape, a press
   * away, an answer taken back — the app's AI stands among who is here, as
   * a bot editing does: "Graview, for Ada", at what it was asked about, so
   * the bar says it and the picture marks the thing; the others are told
   * on the presence channel where there is one. A page that dies leaves it
   * to lapse by the presence's own time.
   */
  const thinking = answering !== null;
  useEffect(() => {
    if (!thinking) return;
    const at = recordsOfTarget(target)[0] ?? (target.on === "list" ? `kind:${target.kind}` : target.on === "lens" && target.kind ? `kind:${target.kind}` : null);
    const person = env.principal;
    const name = person.id ? nameOfAuthor(person, { graph: env.store.graph as never, schema: env.store.schema, ...(seats ? { seats } : {}), ...(people ? { people } : {}) }) : undefined;
    aiHere({
      participant: `agent:graview-for-${person.id ?? "anyone"}:${session}`,
      kind: "agent",
      name: "Graview",
      ...(person.id ? { onBehalfOf: person.id, ...(name ? { onBehalfOfName: name } : {}) } : {}),
      over: at,
      robot: { at, mode: "thinking" },
    });
    return () => aiHere(null);
    // Stands from the ask to the card's close; where it is said once, as it began.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thinking]);

  /* THE CATALOG OF THIS TARGET: its panels ("Show …") and places, and the acts the derivation offers this viewer on its records. */
  const catalog = useMemo(() => {
    const ask = askOf(env, target);
    return catalogOf(env.store, target, { principal: env.principal, places: env.places, ...(ask.acts ? { acts: ask.acts } : {}) });
  }, [env, target]);
  const acts = useMemo(() => {
    const ids = recordsOfTarget(target);
    if (ids.length === 0) return [];
    const offered = new Set(catalog.candidates.flatMap((candidate) => (candidate.type === "act" ? [candidate.mutation] : [])));
    return deriveAffordances(env.store, ids, { principal: env.principal, ...(ids.length === 1 ? { focus: ids[0]! } : {}) }).affordances.filter((affordance) => !affordance.destructive && offered.has(affordance.mutation));
  }, [env.store, env.principal, target, catalog]);

  /* Where the keyboard goes when the card is put away: where it was, else the thing it was about, else the face. */
  const putAway = useCallback(() => {
    const back = opening.returnTo;
    const anchor = anchorOf(pane.current, target, face);
    close();
    requestAnimationFrame(() => {
      if (back?.isConnected && !back.closest("[inert]")) return back.focus({ preventScroll: true });
      const home = (anchor && anchor.tabIndex >= 0 ? anchor : null) ?? document.querySelector<HTMLElement>("[data-graview-page-title]") ?? document.querySelector<HTMLElement>("main");
      if (home && home.tabIndex < 0 && !home.hasAttribute("tabindex")) home.setAttribute("tabindex", "-1");
      home?.focus({ preventScroll: true });
    });
  }, [opening.returnTo, target, face, close]);

  const act = useCallback(
    (affordance: Affordance) => {
      if (affordance.open.length > 0) {
        // An act that asks for something is asked in its own form, on the menu at its subject.
        const box = pane.current?.getBoundingClientRect();
        close();
        setMenuAt({ x: box?.left ?? 0, y: box?.top ?? 0, on: (affordance.args["id"] as string | undefined) ?? recordsOfTarget(target)[0], about: recordsOfTarget(target) });
        return;
      }
      try {
        previewAffordance(env.store, affordance, {}, { pressed: env.principal ? { author: env.principal } : {} });
        applyAffordance(env.store, affordance, {}, { author: env.principal });
        putAway();
      } catch (error) {
        setSaid(error instanceof Error ? error.message : String(error));
      }
    },
    [env.store, env.principal, close, putAway, setMenuAt, target],
  );

  const ask = useCallback(
    async (question: string) => {
      const asked = question.trim();
      if (!asked) return;
      // A reply carries what it replies to: the words, the answer, and which records they were read as being about.
      const earlierTurn = answering === null ? opening.follows : undefined;
      const before = answering?.result?.answer
        ? { said: answering.said, answer: answering.result.answer, ...(answering.result.reading ? { reading: answering.result.reading.which } : {}) }
        : earlierTurn?.answer
          ? { said: earlierTurn.ask.said, answer: earlierTurn.answer }
          : undefined;
      /* The conversation it goes on in (feature:f-conversations-in-the-graph): the answer on this card, else the one reopened. */
      const followsId = answering?.result?.interaction.id ?? earlierTurn?.id;
      const inThread = (entry: InlineResult["interaction"]) => (followsId && followsId !== entry.id ? { ...entry, follows: followsId } : entry);
      const place = target.on === "lens" ? env.places.find((one) => one.as === target.place)?.title : target.on === "list" ? undefined : undefined;
      setWords("");
      setActive(-1);
      setSaid(null);
      setAnswering({ said: asked, result: null });
      setPlanState({ state: "offered" });
      const members = membersOf(env.store as never, target, face);
      /* A reply on the card follows the telling before it, in one conversation; one still only previewed was not taken. */
      const earlier = told.current;
      if (earlier) toldSay({ outcome: "abandoned" });
      const started = Date.now();
      // The like 👍 tellings of this app, given to Jev and the light model as examples (Roadmap f-menu-learns): only what is at hand, never waited for.
      // Already fetched by any door (the menu, as it offered a suggestion, or this card as it opened) it is here at once, through the one handle; otherwise waited for a moment, never longer.
      const toldHere = env.ai.told ? (toldCard.current ?? (await Promise.race([toldCard.load().catch(() => undefined), new Promise<undefined>((resolve) => setTimeout(resolve, 50))]))) : undefined;
      const like = env.ai.told && toldHere ? toldHere.examplesHere(env.ai.told, env.store, env.principal, asked, target) : { examples: [], ids: [] as readonly string[] };
      const examples = [...new Set([...(earlier ? [] : (opening.suggested ? [opening.suggested] : [])), ...like.ids])];
      const result = await answerHere(env.ai, {
        ...askOf(env, target, asked),
        said: asked,
        ...(before ? { follows: before } : {}),
        ...(members.length > 0 ? { members } : {}),
        ...(place ? { where: place } : {}),
        ...(like.examples.length > 0 ? { examples: like.examples } : {}),
      });
      env.desk.record(inThread(result.interaction));
      // Its proposed change is a ghost, drawn on this card: accepted there as one batch, with its one undo.
      if (result.ghost && result.ghost.proposals.length > 0) env.desk.setGhost({ ghost: result.ghost, onCard: true });
      /* The app lacks it: the whole plan that would finish the ask, composed and rehearsed before it is said. */
      let plan: Answering["plan"];
      if (result.missing) {
        try {
          const { planFor } = await import("./quick-ask-plan.js");
          // The records the words were read as being about, where the plan says it.
          const from = Date.now();
          const where = place ?? (result.reading && result.reading.which === "held" && target.on === "record" ? result.reading.words.replace(/^the \d+ \S+ in /, "") : undefined);
          plan = await planFor(env, { said: asked, missing: result.missing, members: result.reading?.records ?? members, host: onProposeChange !== undefined, ...(composeChange ? { compose: composeChange } : {}), ...(where ? { where } : {}) });
          // The plan composed and rehearsed, timed beside the slots' stages.
          env.desk.record(inThread({ ...result.interaction, stages: [...(result.interaction.stages ?? []), { stage: "compose", ms: Date.now() - from }] }));
        } catch (error) {
          // The error is the pipeline's; the person is told plainly.
          plan = { refused: `${result.missing.said} That change could not be made here.` };
        }
      }
      if (live.current) setAnswering({ said: asked, result, ...(plan ? { plan } : {}) });
      /*
       * KEPT AS A TELLING, AFTER THE ANSWER IS DRAWN: what was said and
       * decided and how long it took, its id now so how it ends — said as
       * the person goes on — is held until it is kept.
       */
      const keeps = env.ai.told;
      if (!keeps) return;
      const ms = Date.now() - started;
      told.current?.stop?.();
      const now: NonNullable<typeof told.current> = { id: freshTellingId(), conversation: earlier?.conversation ?? "", interaction: result.interaction.id };
      told.current = { ...now, conversation: now.conversation || now.id };
      const mine = told.current;
      afterPaint(() =>
        void toldCard.load().then((module) => {
          const kept = module.keepTelling(keeps, { ...module.tellingDraftOf(env.store, { words: asked, target, result, ...(plan ? { plan } : {}), ms, ...(earlier ? { conversation: earlier.conversation, follows: earlier.id } : {}), examples }), id: mine.id, conversation: mine.conversation }, env.principal);
          if (!kept) return;
          mine.kept = true;
          if (mine.queued) module.changeTelling(keeps, kept.id, mine.queued);
          mine.stop = module.watchTelling(env.desk, keeps, kept);
          if (live.current && told.current === mine) setTelling(kept);
        }, () => undefined),
      );
    },
    [answering, env, target, face, onProposeChange, composeChange, opening.suggested, opening.follows, toldSay],
  );

  /*
   * YES: THE PLAN LANDS AS ONE CHANGE. The host applies the change to the
   * app and the records that finish the ask together, as the person, and
   * hands back its one way back; a host that declines is said on the card.
   */
  const offered = answering?.plan && "question" in answering.plan ? answering.plan : undefined;
  const yes = useCallback(async () => {
    const proposal = offered?.proposal;
    if (!proposal || !onProposeChange || planState.state !== "offered") return;
    setPlanState({ state: "applying" });
    try {
      const answered = await onProposeChange(proposal);
      if (!live.current) return;
      toldSay({ outcome: answered === "declined" ? "declined" : "accepted" });
      if (answered === "declined") setPlanState({ state: "declined", said: "The host declined this change to the app." });
      else setPlanState({ state: "applied", ...(typeof answered === "object" ? { undo: answered.undo, ...(answered.note ? { note: answered.note } : {}) } : {}) });
    } catch (error) {
      if (live.current) setPlanState({ state: "declined", said: error instanceof Error ? error.message : String(error) });
    }
  }, [offered, onProposeChange, planState, toldSay]);
  const no = useCallback(() => {
    toldSay({ outcome: "declined" });
    setPlanState({ state: "declined", said: "Left as it is." });
  }, [toldSay]);
  const undoPlan = useCallback(async () => {
    if (planState.state !== "applied" || !planState.undo) return;
    await planState.undo();
    toldSay({ outcome: "undone" });
    if (live.current) setPlanState({ state: "undone" });
  }, [planState, toldSay]);

  /* Opened with words already (Find's "Ask: ‘…’", Activity's "Ask again"): asked at once. */
  const first = useRef(opening.asked);
  useEffect(() => {
    const asked = first.current;
    first.current = undefined;
    if (asked) void ask(asked);
    // Once, as the card opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* THE ROWS: what fits the words, of each kind, then the words asked. */
  const rows = useMemo<readonly Row[]>(() => {
    const typed = words.trim();
    // An answer card lists nothing until a follow-up is typed: the answer is what it shows.
    if (!typed && answering) return [];
    const wanted = folded(typed).split(/\s+/).filter((word) => word && !LEADING.has(word));
    const showing = /^show\b/i.test(typed);
    const going = /^(go|open)\b/i.test(typed);
    const out: Row[] = [];
    if (!showing && !going) {
      for (const affordance of acts.filter((one) => fits(one.label, wanted)).slice(0, MOST.act)) {
        out.push({ id: `act:${affordance.id}`, kind: "act", label: affordance.label, hint: affordance.open.length > 0 ? "asks more" : "do it", take: () => act(affordance) });
      }
    }
    /*
     * A VIEW THE APP ALREADY HAS, BEFORE A NEW ONE: the places the words
     * fit, best first, ahead of a panel drawn new. One that fits in part is
     * opened with the bar on it, the words asked of it there.
     */
    // A question is asked of the model, Enter on it asking: no view stands ahead of its Ask row.
    const existing = typed && !/\?\s*$/.test(typed) ? existingViewsOf(env.store, target, { principal: env.principal, places: env.places, said: typed }) : [];
    for (const view of existing) {
      out.push({
        id: `place:${view.place}`,
        kind: "place",
        label: view.fit === "full" ? `Open ${view.title}` : `Open and adjust ${view.title}`,
        hint: view.fit === "full" ? "a view you have" : "adjust it",
        take: () => {
          close();
          env.goTo.place(view.place);
          if (view.fit === "partial") openQuickAsk(env.desk, { target: { on: "lens", place: view.place, ...(view.kind ? { kind: view.kind } : {}) }, asked: typed });
        },
      });
    }
    if (!going) {
      const panels = catalog.candidates.filter((candidate): candidate is Extract<AiCandidate, { type: "panel" }> => candidate.type === "panel");
      for (const panel of panels.filter((one) => fits(`show ${one.label}`, wanted)).slice(0, MOST.show)) {
        out.push({
          id: panel.id,
          kind: "show",
          label: `Show ${sentenceCase(panel.label)}`,
          hint: "a panel",
          take: () => {
            close();
            void drawPanel(env, { title: panel.label, recipe: { ...panel.panel, title: panel.label } });
          },
        });
      }
    }
    if (!showing) {
      for (const place of env.places.filter((one) => fits(one.title, wanted) && !existing.some((view) => view.place === one.as)).slice(0, MOST.place)) {
        out.push({ id: `place:${place.as}`, kind: "place", label: `Go to ${place.title}`, take: () => (close(), env.goTo.place(place.as)) });
      }
      if (wanted.length > 0) {
        const hits = search(env.store, typed.replace(/^(go to|open)\s+/i, ""), { principal: env.principal, from: recordsOfTarget(target), limit: MOST.record }).hits;
        for (const hit of hits) {
          if (hit.about !== "node") continue;
          out.push({ id: `record:${hit.id}`, kind: "record", label: hit.label, hint: pluralOf(env.store.schema, hit.kind), take: () => (close(), env.goTo.record(hit.id)) });
        }
      }
    }
    if (typed) out.push({ id: "ask", kind: "ask", label: typed, take: () => void ask(typed) });
    return out;
  }, [words, acts, catalog, env, target, act, ask, close, answering]);

  // Words typed light the first row; with none, nothing is lit until the arrows move.
  useEffect(() => setActive(words.trim() ? 0 : -1), [words]);

  /* PLACED BESIDE WHAT IT IS ABOUT, in the top layer, following it as the picture moves. */
  useLayoutEffect(() => {
    const element = pane.current;
    if (!element) return;
    if (typeof (element as { showPopover?: unknown }).showPopover === "function") {
      try {
        element.showPopover();
      } catch {
        // Shown already, or not in the page yet: the ladder's rung still holds it over the rails.
      }
    }
    field.current?.focus({ preventScroll: true });
    let frame = 0;
    let marked: HTMLElement | null = null;
    /* OPENED FROM THE MENU, IT OPENS WHERE THE MENU STOOD and never moves: placed once, before it is first painted. */
    const from = opening.from;
    if (from) pinAt(element, from);
    const follow = () => {
      const anchor = anchorOf(element, target, face);
      if (from) sayBeside(element, anchor);
      else placeBeside(element, anchor);
      // The thinking mark, on the thing itself while the answer is on its way.
      const on = mark.current ? anchor : null;
      if (marked !== on) {
        marked?.removeAttribute("data-graview-ai-thinking");
        on?.setAttribute("data-graview-ai-thinking", "");
        marked = on;
      }
      if (mark.current) placeOn(mark.current, on);
      frame = requestAnimationFrame(follow);
    };
    follow();
    return () => {
      cancelAnimationFrame(frame);
      marked?.removeAttribute("data-graview-ai-thinking");
    };
  }, [target, face, opening.from]);

  /* A press outside the bar puts it away; an answer stays until it is closed. */
  useEffect(() => {
    if (answering) return;
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && pane.current?.contains(event.target)) return;
      close();
    };
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [answering, close]);

  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown" && rows.length > 0) {
      event.preventDefault();
      setActive((at) => Math.min(rows.length - 1, at + 1));
    } else if (event.key === "ArrowUp" && rows.length > 0) {
      event.preventDefault();
      setActive((at) => Math.max(0, at - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const row = rows[active];
      if (row) row.take();
      // A plan the card asks about takes its answer in words too: "yes", "no"; anything else revises it.
      else if (offered?.proposal && planState.state === "offered" && YES.test(words.trim())) {
        setWords("");
        void yes();
      } else if (offered && planState.state === "offered" && NO.test(words.trim())) {
        setWords("");
        no();
      } else if (words.trim()) void ask(words);
    }
  };

  const result = answering?.result ?? null;
  const lit = rows[active];
  /* Whether this page draws a Find box (the scene's, the pages'): only then does a Fast-only answer offer Find, or say it can look. */
  const [findHere, setFindHere] = useState(false);
  useLayoutEffect(() => {
    if (result?.findInstead === undefined) return;
    setFindHere(((pane.current?.closest("[data-graview-embed]") ?? document) as ParentNode).querySelector(FIND_BOX) !== null);
  }, [result]);
  return (
    <section
      ref={pane}
      popover="manual"
      role="region"
      aria-label={answering ? `Answer about ${about}` : `Tell Graview about ${about}`}
      data-testid="quick-ask"
      data-quick-ask={answering ? "answer" : "bar"}
      data-quick-ask-face={face}
      // Chrome, not scene: no line is ever anchored to it.
      data-graview-offstage=""
      data-graview-overlay=""
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        // The card's Escape is the card's: the scene's back-out does not hear it too.
        event.preventDefault();
        event.stopPropagation();
        putAway();
      }}
      onMouseDown={(event) => event.stopPropagation()}
      style={CARD}
    >
      <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
        <p data-testid="quick-ask-about" style={{ margin: 0, flex: "1 1 auto", minWidth: 0, fontSize: "0.75rem", color: "var(--graview-ink-muted)", overflowWrap: "anywhere" }}>
          About {about}
        </p>
        <button type="button" data-testid="quick-ask-close" aria-label="Close" title="Close" onClick={putAway} style={ICON}>
          <span aria-hidden="true">✕</span>
        </button>
      </div>
      {!answering && opening.follows ? (
        /* A conversation reopened: what was said last, and the field below a reply in it. */
        <div data-testid="quick-ask-earlier" style={{ display: "grid", gap: 4 }}>
          <p style={{ margin: 0, fontSize: "0.8125rem", color: "var(--graview-ink-muted)", fontStyle: "italic", overflowWrap: "anywhere" }}>“{opening.follows.ask.said}”</p>
          <p style={{ margin: 0, fontSize: "0.9375rem", lineHeight: 1.45, color: "var(--graview-ink)", overflowWrap: "anywhere" }}>{opening.follows.answer ?? opening.follows.offered.map((offer) => offer.label).join(", ")}</p>
        </div>
      ) : null}
      {answering ? (
        <div data-testid="quick-answer" style={{ display: "grid", gap: 8 }}>
          <p data-testid="quick-answer-asked" style={{ margin: 0, fontSize: "0.8125rem", color: "var(--graview-ink-muted)", fontStyle: "italic", overflowWrap: "anywhere" }}>
            “{answering.said}”
          </p>
          <p data-testid="quick-answer-text" aria-live="polite" style={{ margin: 0, fontSize: "0.9375rem", lineHeight: 1.45, color: result?.interaction.outcome === "failed" ? "var(--graview-warn)" : "var(--graview-ink)", overflowWrap: "anywhere" }}>
            {result === null
              ? "Thinking…"
              : result.interaction.outcome === "failed"
                ? (result.interaction.failed ?? "The AI could not answer that here.")
                : /* Every answer the card shows is a whole sentence for the person, never the pipeline's own note. */
                  plainly(
                    answering.plan
                      ? "question" in answering.plan
                        ? answering.plan.question
                        : answering.plan.refused
                      : result.findInstead !== undefined && !findHere
                        ? // No Find box on this page: the card promises none (Graview HQ feature:f-menu-first-frames-follow-ups).
                          result.answer?.replace(` ${FIND_CAN_LOOK}`, "")
                        : result.answer,
                    result.ghost && result.ghost.proposals.length > 0 ? "Here is what I would change." : result.offers.length > 0 ? "These may help." : undefined,
                  )}
          </p>
          {result?.taken ? (
            /* A person said as a pronoun, and whom it was taken as, so a reply can correct it. */
            <p data-testid="quick-ask-taken" style={{ margin: 0, fontSize: "0.8125rem", color: "var(--graview-ink-muted)" }}>
              Taking “{result.taken.said}” as {result.taken.as}.
            </p>
          ) : null}
          {result?.reading?.close ? (
            /* A close reading said, so a reply can flip it: "Taking this as the 6 tasks in This week." */
            <p data-testid="quick-ask-reading" style={{ margin: 0, fontSize: "0.8125rem", color: "var(--graview-ink-muted)" }}>
              Taking this as {result.reading.words}.
            </p>
          ) : null}
          {offered ? (
            /* The plan, whole, before it lands: each part said, Yes and No — or, for a seat that may not change the app, who could. */
            <section data-testid="quick-ask-plan" data-plan-state={planState.state} aria-label="What I would do" style={PLAN}>
              <ol style={{ margin: 0, paddingInlineStart: 18, display: "grid", gap: 2 }}>
                {offered.parts.map((part, at) => (
                  <li key={at} data-plan-part={part.part} style={{ fontStyle: planState.state === "applied" ? "normal" : "italic" }}>
                    {part.said}
                  </li>
                ))}
              </ol>
              {offered.proposal && onProposeChange ? (
                planState.state === "offered" || planState.state === "applying" ? (
                  <div style={{ display: "flex", gap: 6 }}>
                    <button type="button" data-testid="quick-ask-plan-yes" disabled={planState.state === "applying"} onClick={() => void yes()} style={OFFER}>
                      Yes
                    </button>
                    <button type="button" data-testid="quick-ask-plan-no" disabled={planState.state === "applying"} onClick={no} style={OFFER}>
                      No
                    </button>
                  </div>
                ) : planState.state === "applied" ? (
                  <div role="status" style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <span data-testid="quick-ask-plan-done">Done, as one change.{planState.note ? ` ${planState.note}` : ""}</span>
                    {planState.undo ? (
                      <button type="button" data-testid="quick-ask-plan-undo" onClick={() => void undoPlan()} style={OFFER}>
                        Undo
                      </button>
                    ) : null}
                  </div>
                ) : (
                  <p role="status" style={{ margin: 0, color: "var(--graview-ink-muted)" }}>
                    {planState.state === "undone" ? "Taken back." : planState.said}
                  </p>
                )
              ) : null}
            </section>
          ) : null}
          {result && result.offers.length > 0 ? (
            <ul aria-label="What acts on it" style={{ margin: 0, padding: 0, listStyle: "none", display: "flex", flexWrap: "wrap", gap: 6 }}>
              {result.offers.map((offer) => (
                <li key={offer.id}>
                  <button
                    type="button"
                    data-testid="quick-answer-offer"
                    data-ai-offer={offer.id}
                    data-ai-offer-type={offer.type}
                    onClick={() => {
                      // Put away as it lands, the way this face goes; a failure is said on the card that offered it.
                      void takeOffer(env, result, offer, close, { onCard: offer.type === "act" || offer.type === "fill" }).then((failed) => {
                        if (failed && live.current) setSaid(failed);
                      });
                    }}
                    style={OFFER}
                  >
                    {offer.type === "panel" ? `Show ${sentenceCase(offer.label)}` : offer.type === "place" ? `Go to ${offer.label}` : offer.type === "act" || offer.type === "fill" ? `${offer.label.replace(/[.?]$/, "")}?` : offer.label}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          {result?.findInstead && (findHere || env.ai.chat) ? (
            /* Beyond the Fast slot alone (Roadmap f-jev-fast-polish): Find, for the same words, where the page has a Find box, and a chat the host connects. */
            <div data-testid="quick-ask-instead" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {findHere ? (
              <button
                type="button"
                data-testid="quick-ask-find"
                onClick={() => {
                  const asked = result.findInstead!;
                  const within = pane.current?.closest("[data-graview-embed]") ?? document;
                  close();
                  requestAnimationFrame(() => {
                    if (!findIn(within, asked)) putAway();
                  });
                }}
                style={OFFER}
              >
                Find “{result.findInstead}”
              </button>
              ) : null}
              {env.ai.chat ? (
                <button
                  type="button"
                  data-testid="quick-ask-chat"
                  onClick={() => {
                    const chat = env.ai.chat!;
                    putAway();
                    try {
                      chat.open(result.findInstead!, about);
                    } catch {
                      // The host's chat that could not open is never the card's failure.
                    }
                  }}
                  style={OFFER}
                >
                  {env.ai.chat.label}
                </button>
              ) : null}
            </div>
          ) : null}
          {held?.onCard && held.ghost.interaction === result?.interaction.id ? <GhostTray placement="card" /> : null}
          {result && telling && env.ai.told && telling.interaction === result.interaction.id ? <Rate told={env.ai.told} telling={telling} /> : null}
        </div>
      ) : null}
      <div style={{ display: "grid", gap: 4 }}>
        <input
          ref={field}
          type="text"
          role="combobox"
          data-testid="quick-ask-input"
          aria-label={answering ? `Reply about ${about}` : `Tell Graview about ${about}, or go somewhere`}
          aria-expanded={rows.length > 0}
          aria-controls={list}
          aria-autocomplete="list"
          {...(lit ? { "aria-activedescendant": `${list}-${active}` } : {})}
          autoComplete="off"
          enterKeyHint="go"
          placeholder={answering || opening.follows ? "Reply…" : "Tell Graview, or go to…"}
          value={words}
          // Read-only while it answers, never disabled: a disabled field lets go of the keyboard.
          readOnly={answering !== null && result === null}
          aria-busy={answering !== null && result === null}
          onChange={(event) => setWords(event.target.value)}
          onKeyDown={onKeyDown}
          style={FIELD}
        />
        <div id={list} role="listbox" aria-label={words.trim() ? `What “${words.trim()}” finds here` : "What can be done here"} hidden={rows.length === 0} style={{ display: rows.length === 0 ? "none" : "grid", gap: 1, maxHeight: 280, overflowY: "auto" }}>
          {rows.map((row, at) => (
            <div
              key={row.id}
              id={`${list}-${at}`}
              role="option"
              aria-selected={at === active}
              data-testid="quick-ask-option"
              data-quick-ask-kind={row.kind}
              data-quick-ask-row={row.id}
              onMouseEnter={() => setActive(at)}
              onMouseDown={(event) => event.preventDefault()}
              onClick={row.take}
              style={{ ...OPTION, background: at === active ? "var(--graview-panel-muted)" : "transparent", ...(row.kind === "ask" ? { borderTop: "1px solid var(--graview-edge)", marginTop: 2 } : {}) }}
            >
              {row.kind === "ask" ? (
                <span>
                  Tell Graview: <span style={{ fontWeight: 600 }}>‘{row.label}’</span>
                </span>
              ) : (
                <span>
                  {row.label}
                  {row.hint ? <span style={{ color: "var(--graview-ink-faint)" }}> · {row.hint}</span> : null}
                </span>
              )}
            </div>
          ))}
        </div>
      </div>
      {said ? (
        <p role="alert" data-testid="quick-ask-refused" style={{ margin: 0, fontSize: "0.8125rem", color: "var(--graview-warn)" }}>
          {said}
        </p>
      ) : null}
      <span style={VISUALLY_HIDDEN} aria-live="polite">
        {rows.length > 0 && words.trim() ? `${rows.length} ${rows.length === 1 ? "way" : "ways"} to go on` : ""}
      </span>
      {/*
       * THINKING, IN PLACE (Roadmap f-menu-type-anything): while words are
       * answered, a small mark on what they are about — the card, the row,
       * the record's heading — not a modal; said politely to a screen reader.
       */}
      {answering !== null && result === null ? (
        <span ref={mark} role="status" data-testid="ai-thinking-mark" style={THINKING}>
          {/* Its pulse is the card's own, fetched with it: nothing a page loads up front; still for a reader who asks for less motion. */}
          <style>{"@keyframes graview-thinking{from{opacity:.35}to{opacity:1}}@media (prefers-reduced-motion:reduce){[data-testid=ai-thinking-mark]>span{animation:none!important}}"}</style>
          <span aria-hidden="true" style={THINKING_DOT} />
          <span>Thinking about {about}…</span>
        </span>
      ) : null}
    </section>
  );
}

/**
 * WHAT THE CARD STANDS BESIDE: the record's card or the kind's district on
 * the scene, else where the record is picked from (a district's row, a
 * page's row), else the page's own heading; nothing for a place, and the
 * card stands under the bar.
 */
function anchorOf(pane: HTMLElement | null, target: AiTarget, face: "scene" | "pages"): HTMLElement | null {
  const root: ParentNode = pane?.closest("[data-graview-embed]") ?? document;
  const ids = target.on === "list" ? [`aggregate:${target.kind}`, `kind:${target.kind}`] : target.on === "lens" && target.kind ? [`aggregate:${target.kind}`] : recordsOfTarget(target);
  for (const id of ids) {
    // The record's own card where the picture draws one; else where it is picked from (a row of a district's list, a page's row or card).
    for (const element of root.querySelectorAll<HTMLElement>(`[data-graview-view="${CSS.escape(id)}"], [data-graview-pick="${CSS.escape(id)}"], [data-graview-record="${CSS.escape(id)}"], [data-graview-listed="${CSS.escape(id)}"]`)) {
      if (pane?.contains(element)) continue;
      const box = element.getBoundingClientRect();
      if (box.width > 0 && box.height > 0) return element;
    }
  }
  if (face === "pages") return root.querySelector<HTMLElement>("main [data-graview-page-title]") ?? root.querySelector<HTMLElement>("main h1");
  return null;
}

/** Beside the anchor where the window has room — its right, else its left — else under it (over it, near the window's foot); under the bar for nothing. */
function placeBeside(pane: HTMLElement, anchor: HTMLElement | null): void {
  const view = { width: document.documentElement.clientWidth || innerWidth, height: innerHeight };
  const width = Math.min(WIDTH, view.width - 2 * GAP);
  const height = pane.getBoundingClientRect().height;
  const at = anchor?.getBoundingClientRect();
  let left: number;
  let top: number;
  let side: string;
  const clampTop = (wanted: number) => Math.max(GAP, Math.min(wanted, view.height - height - GAP));
  if (at && at.width > 0 && at.bottom > 0 && at.top < view.height) {
    if (at.right + GAP + width <= view.width - GAP) {
      left = at.right + GAP;
      top = clampTop(at.top);
      side = "right";
    } else if (at.left - GAP - width >= GAP) {
      left = at.left - GAP - width;
      top = clampTop(at.top);
      side = "left";
    } else {
      left = Math.max(GAP, Math.min(at.left, view.width - width - GAP));
      const below = at.bottom + GAP;
      top = below + height <= view.height - GAP ? below : clampTop(at.top - GAP - height);
      side = below + height <= view.height - GAP ? "below" : "above";
    }
  } else {
    left = (view.width - width) / 2;
    top = clampTop(72);
    side = "top";
  }
  const style = pane.style;
  const next = { left: `${Math.round(left)}px`, top: `${Math.round(top)}px`, width: `${Math.round(width)}px` };
  if (style.left !== next.left) style.left = next.left;
  if (style.top !== next.top) style.top = next.top;
  if (style.width !== next.width) style.width = next.width;
  const beside = anchor?.getAttribute("data-graview-view") ?? anchor?.getAttribute("data-graview-pick") ?? anchor?.getAttribute("data-graview-record") ?? anchor?.getAttribute("data-graview-listed") ?? (anchor ? "page" : "");
  if (pane.getAttribute("data-quick-ask-beside") !== beside) pane.setAttribute("data-quick-ask-beside", beside);
  if (pane.getAttribute("data-quick-ask-side") !== side) pane.setAttribute("data-quick-ask-side", side);
}

/**
 * WHERE THE MENU STOOD: the card's top-left corner is the menu's, growing
 * down and right; it moves left only where it would leave the window, and
 * up only where too little of the window is left below it — once, here,
 * before it is painted. What it holds grows inside it and scrolls past the
 * window's foot; nothing that arrives moves it.
 */
function pinAt(pane: HTMLElement, from: { readonly left: number; readonly top: number }): void {
  const view = { width: document.documentElement.clientWidth || innerWidth, height: innerHeight };
  const width = Math.min(WIDTH, view.width - 2 * GAP);
  const left = from.left + width > view.width - GAP ? Math.max(GAP, view.width - GAP - width) : Math.max(GAP, from.left);
  const room = 240;
  const top = from.top + room > view.height - GAP ? Math.max(GAP, view.height - GAP - room) : Math.max(GAP, from.top);
  pane.style.left = `${Math.round(left)}px`;
  pane.style.top = `${Math.round(top)}px`;
  pane.style.width = `${Math.round(width)}px`;
  pane.style.maxHeight = `${Math.round(view.height - top - GAP)}px`;
  pane.setAttribute("data-quick-ask-side", "where-the-menu-stood");
  pane.setAttribute("data-quick-ask-from", `${Math.round(from.left)},${Math.round(from.top)}`);
}

/** What a pinned card is about, said on it without moving it. */
function sayBeside(pane: HTMLElement, anchor: HTMLElement | null): void {
  const beside = anchor?.getAttribute("data-graview-view") ?? anchor?.getAttribute("data-graview-pick") ?? anchor?.getAttribute("data-graview-record") ?? anchor?.getAttribute("data-graview-listed") ?? (anchor ? "page" : "");
  if (pane.getAttribute("data-quick-ask-beside") !== beside) pane.setAttribute("data-quick-ask-beside", beside);
}

/** The thinking mark, at the top right of what it is on, inside its corner; hidden where there is nothing to stand on. */
function placeOn(mark: HTMLElement, anchor: HTMLElement | null): void {
  const at = anchor?.getBoundingClientRect();
  const on = anchor?.getAttribute("data-graview-view") ?? anchor?.getAttribute("data-graview-pick") ?? anchor?.getAttribute("data-graview-record") ?? anchor?.getAttribute("data-graview-listed") ?? (anchor ? "page" : "");
  if (mark.getAttribute("data-thinking-on") !== on) mark.setAttribute("data-thinking-on", on);
  if (!at || at.width === 0) {
    if (mark.style.visibility !== "hidden") mark.style.visibility = "hidden";
    return;
  }
  const width = mark.getBoundingClientRect().width;
  const left = `${Math.round(Math.max(GAP / 2, at.right - width - 6))}px`;
  const top = `${Math.round(Math.max(GAP / 2, at.top - 10))}px`;
  if (mark.style.left !== left) mark.style.left = left;
  if (mark.style.top !== top) mark.style.top = top;
  if (mark.style.visibility !== "visible") mark.style.visibility = "visible";
}

const THINKING: CSSProperties = {
  position: "fixed",
  visibility: "hidden",
  display: "inline-flex",
  alignItems: "center",
  gap: 6,
  padding: "2px 8px",
  borderRadius: 999,
  fontSize: "0.75rem",
  lineHeight: 1.4,
  whiteSpace: "nowrap",
  color: "var(--graview-ink)",
  background: "var(--graview-float)",
  border: "1px dashed var(--graview-accent)",
  boxShadow: "var(--graview-lift-low)",
  pointerEvents: "none",
};
const THINKING_DOT: CSSProperties = { width: 7, height: 7, borderRadius: 999, background: "var(--graview-accent)", animation: "graview-thinking 1s ease-in-out infinite alternate" };

const PLAN: CSSProperties = { display: "grid", gap: 8, padding: 10, borderRadius: 10, border: "1px dashed var(--graview-accent)", fontSize: "0.875rem" };

const CARD: CSSProperties = {
  position: "fixed",
  inset: "auto",
  // As tall as what it holds: WebKit's own popover height stretched the card to the window's (its max-height).
  height: "auto",
  margin: 0,
  zIndex: layer("popover"),
  boxSizing: "border-box",
  display: "grid",
  gap: 10,
  padding: 12,
  borderRadius: 12,
  border: "1px solid var(--graview-edge)",
  background: "var(--graview-float)",
  color: "var(--graview-ink)",
  boxShadow: "var(--graview-lift-high)",
  maxHeight: "calc(100dvh - 24px)",
  overflowY: "auto",
  fontSize: "0.875rem",
};
const ICON: CSSProperties = { display: "inline-grid", placeItems: "center", width: 28, height: 28, padding: 0, font: "inherit", fontSize: "0.875rem", lineHeight: 1, color: "var(--graview-ink-muted)", background: "transparent", border: "1px solid transparent", borderRadius: 6, boxShadow: "none", cursor: "pointer" };
const FIELD: CSSProperties = { boxSizing: "border-box", width: "100%", height: 36, padding: "0 10px", font: "inherit", fontSize: "max(1rem,16px)", color: "var(--graview-ink)", background: "var(--graview-panel)", border: "1px solid var(--graview-edge)", borderRadius: 8 };
const OPTION: CSSProperties = { display: "flex", alignItems: "center", minHeight: 30, padding: "4px 8px", borderRadius: 6, cursor: "pointer", overflowWrap: "anywhere" };
const OFFER: CSSProperties = { display: "inline-flex", alignItems: "center", minHeight: 30, padding: "2px 10px", font: "inherit", fontSize: "0.8125rem", borderRadius: 8 };

