import { allLabel, appViews, LOCAL_LAYERS, arrangedEntries, hueFor, navDrawnAs, navOf, ofKinds, type AppView, type Nav, type NavPart, jobPath, jobsOffered, kindPath, listItemTitle, listSeenBy, MOST_STANDING, offeredPlaces, onePerPicture, OVERVIEW_SLUG, placeLabel, placePath, pluralLabel, primaryOf, roomsOn, samePicture, sharesItsName, supportingKinds, type AnySchema, type Brand, type GraviewApp, type PagesArrangement, type Place, type Principal, type Store, type ViewItem } from "@graview/core";
import { POPOVER_STYLE, useGraviewIfAny, usePopover } from "@graview/react/provider";
import { useQuickAskDrawn } from "./quick-ask-desk.js";
import { createContext, Suspense, useCallback, useContext, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from "react";
import { AppMark } from "./app-title.js";
import { OneMenu } from "./one-menu.js";
import { useBarParts } from "./bar-parts.js";
import { useHistoryOffered } from "./history-offered.js";
/**
 * A CHANGE MADE AWAY FROM THIS KEYBOARD IS SAID ALOUD, whether or not anybody
 * is shown here (Roadmap f-changes-heard-without-presence). It was said
 * from the bar's "who is here", which is drawn only once somebody is: a
 * change arriving from a served store with nobody shown present redrew the
 * page in silence. The polite region is always on the bar, empty; an op that
 * is not this reader's own fetches what says it (`changeSaid`, with the
 * bar's panes), politely, once, emptied a beat before so the same words
 * said twice are heard twice. Where the keyboard is, it stays.
 */
function TheirChanges() {
  const graview = useGraviewIfAny();
  const panes = useBarParts().app?.panes;
  const [said, setSaid] = useState("");
  // Said a beat after it lands, so the bar may be gone by then: say nothing into a bar that went.
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => {
      here.current = false;
    };
  }, []);
  useEffect(() => {
    const say = (words: string) => {
      if (here.current) setSaid(words);
    };
    return graview?.store.subscribe((_diff, ops) => {
      if (ops.some((op) => op.author.id !== graview.principal.id)) void panes?.load().then((here) => here.sayTheirChange(ops, graview, say), String);
    });
  }, [graview, panes]);
  return (
    <span role="status" className="graview-bar-said">
      {said}
    </span>
  );
}

/*
 * ONE APP BAR ON EVERY FACE (FR-131), THE SCENE AND THE PAGES AS TWO THINGS
 * (FR-137), AND THE PLACES OUT OF THE BAR (FR-138).
 *
 * The bar is the app — its mark and its name, said once, as the page's
 * heading, the way home — then one switch between the app's two faces,
 * "Scene" and "Pages", an icon and a word each; then, on Pages, the place
 * you are on as one control, its name and a chevron, that opens every place
 * the app has: its home first, then its views as one list in the order the
 * app says them, a kind's list and a named lens alike; then the tools, one size, each named: Find,
 * the standing of the rules, and the person.
 *
 * FR-131 laid the places along the bar as tabs, the scene among them as
 * "Overview". On a real app the bar grew with the app — lenses named in
 * sentences beside kind lists — and wrapped, and the scene was one of seven
 * equal words; a reader could no longer see how to get to it. The bar is a
 * fixed row now whatever the app holds: the switch says where the scene is,
 * and the places are two presses away.
 *
 * THE SCENE HAS ITS PLACES TOO (FR-144): what is in view — the whole thing,
 * or the picture showing — and every picture the scene has, in the same
 * control, one list as on Pages (`useScenePlaces`).
 *
 * AND THE PLACES STAND IN THE BAR WHEN THERE IS ROOM (FR-145): measured from
 * the bar's own width, the first places in their order — the one you are on
 * always among them — stand on the row as words, the one you are on
 * underlined, and the rest fold into "More". When too few would stand, the
 * one control comes back. The row stays one row; a phone keeps the control.
 *
 * AND THE BAR CALMER (Roadmap f-app-bar-calm): ten things in seven shapes
 * on Homeflow's bar — the name, a Scene | Pages pill, the pages, Find, "25
 * Suggested", "4 Activity", a host's words, the people and the person. Now
 * the app and its pages on the left, the name naming the app alone — and on
 * the right Find, one inbox (a bell, one count), the host's tools, the people
 * and a host's Share, and the one menu at the end (f-one-menu-top-right),
 * which holds search, the scene and the pages, the scheme, a host's rows and
 * you: every tool the bar's one size, every count a
 * badge, nothing drawn as a primary button. Find stays a box where the bar
 * has room and is the magnifier sooner, below `BAR_FIND_FOLDS`.
 */

/** Which of the places a place is: the home, a kind's list, or a picture; on a host's own page, one of its tabs. */
export type BarPlaceGroup = "home" | "lists" | "pictures" | "tabs";

/** One of the app's places, as the bar's place control lists it: what it is called, and where it is on the routed face. */
export interface BarPlace {
  readonly key: string;
  readonly label: string;
  /** Its path on the routed face. */
  readonly path: string;
  readonly group: BarPlaceGroup;
  /** The kind it is a list or a picture of, for its mark. */
  readonly kind?: string;
  /**
   * Whether it may stand on the bar's row (FR-145, ranked): the main kinds
   * and their pictures do, the machinery folds into "More", and so does a
   * kind with no records yet. Unsaid is yes.
   */
  readonly primary?: boolean;
  /**
   * Kept off the places — a kind's list `pages.hide` names, a picture hidden
   * from the place menu — and so never offered, on the row or in the
   * drop-down, not even while it is the place you are on (`offeredPlaces`);
   * the one control still names it as where you are. Its address, Find and
   * the links to it still reach it.
   */
  readonly hidden?: boolean;
}

/** How many of a home-of-its-own app's jobs stand on the bar's row; the rest are in More (`barPlaces`). */
export const JOBS_STANDING = 2;

/** The key the home's place has (FR-136): the app's front page, first in the list, at the app's own address. */
export const HOME_KEY = "home";
/** The home's address on the routed face: the app's own. */
export const HOME_PATH = "/";
/** The key of the scene's first place (FR-144): the whole thing, no picture in view. */
export const WHOLE_KEY = "scene:whole";

/**
 * THE APP'S PLACES, IN THE LIST'S ORDER (FR-138): the home, then each
 * kind's list and each named picture in the order the app says its views
 * (`navPlaces`, Graview HQ feature:f-nav-one-list-of-places), then how the
 * kinds connect, when they do. What a seat may not see is not offered: a kind
 * kept from it, a disabled module's kind, a picture over either. The scene
 * is not a place here: it is the switch's (FR-137).
 */
export function barPlaces(input: {
  readonly store: Store<AnySchema>;
  readonly principal?: Principal | undefined;
  readonly views?: { places(): readonly Place[]; arrangement?(): PagesArrangement | undefined; items?(): readonly ViewItem[]; homeView?(): unknown } | undefined;
  /**
   * The app, where the bar offers its jobs (`purpose.jobs`) as places while
   * its home is a view of its own: the bars pass it; a list of places that
   * draws no job's page leaves it out.
   */
  readonly app?: Pick<GraviewApp<AnySchema>, "purpose" | "lenses" | "home"> | undefined;
}): readonly BarPlace[] {
  const { store, principal, views, app } = input;
  const kept = store.kindsKeptFrom(principal);
  const live = (store.schema.kinds as readonly string[]).filter((kind) => !store.modules.disabledKinds.has(kind) && !kept.has(kind));
  const arrangement = views?.arrangement?.();
  const all = views?.places() ?? [];
  /*
   * WHICH STAND: what `pages.primary` names, or — unsaid — every kind but
   * the ones that support the others (`supportingKinds`: the ones the home
   * leaves off, the installation's people, notes about other things), with
   * their pictures. Connections is a way to read the declaration, not a
   * place of the work: it folds.
   *
   * AND NOT A KIND WITH NOTHING IN IT YET, declared or derived alike: a
   * tree that has no constraints yet does not say "Constraints" beside the
   * work, and its first record brings it back. A graph with nothing in any
   * kind folds none — nothing yet says which matter. The place you are on
   * stands whatever it holds, and an open list keeps the row it opened
   * over (FR-158).
   */
  const declared = primaryOf(arrangement, store.schema, all);
  const supporting = supportingKinds(store.schema, arrangement, [...store.modules.administered.values()].flatMap((module) => module.kinds ?? []));
  // Which kinds hold anything, from the counts the graph keeps as records come and go: never a walk of every record.
  const stands = (kind: string, as?: string): boolean => (!store.graph.size.nodes || store.graph.count(kind) > 0) && (declared ? (as ? declared.places.has(`${kind}|${as}`) : declared.kinds.has(kind)) : !supporting.has(kind));
  const out: BarPlace[] = [{ key: HOME_KEY, label: "Home", path: HOME_PATH, group: "home", primary: true }];
  // A place at the scene's address is not offered: the address is the scene's (FR-132). Nor one kept off the lists (`hidden`): a link reaches it.
  const pictured = all.filter((place) => live.includes(place.kind) && place.as !== OVERVIEW_SLUG);
  const seen = pictured.filter((place) => !place.hidden);
  /*
   * A DECLARED JOB IS ALWAYS SOMEWHERE (Graview HQ feature:f-declared-job-drawn-somewhere).
   * The derived home opens on the app's jobs; a home of the app's own — a
   * worker view, a home spec — draws what it draws, and "What's waiting on
   * me?" was drawn nowhere a person saw it. While the home is its own, each
   * job this seat's roles hold, over a kind it may see, is a place of its
   * own right after Home, at `/~jobs/<name>`: its records and its act. Not
   * one a place this seat is offered already answers — that place is the
   * job's, and the bar offers it once. The first `JOBS_STANDING` with
   * records stand on the row, unless `pages.primary` says which places do;
   * the rest fold into More, so the questions never push every list off.
   */
  const ownHome = (app?.home?.length ?? 0) > 0 || views?.homeView?.() !== undefined;
  if (app && ownHome) {
    const offered = (title: string) => seen.some((place) => place.title === title);
    let standing = 0;
    for (const job of jobsOffered(app, principal?.roles, offered)) {
      // A job that says `bar: false` stands nowhere on the bar, and takes no place on its row (Graview HQ feature:f-job-without-a-bar-item).
      if (!live.includes(job.kind) || job.bar === false) continue;
      const stands = declared === undefined && standing < JOBS_STANDING && (!store.graph.size.nodes || store.graph.count(job.kind) > 0);
      if (stands) standing += 1;
      out.push({ key: `job:${job.name}`, label: job.bar ?? job.ask, path: jobPath(job.name), group: "lists", kind: job.kind, primary: stands });
    }
  }
  /*
   * A PLACE TITLED AS A KIND'S LIST IS (`pages-place-named-as-a-list`):
   * the place the declaration drew is the one by that name — it stands, as
   * `openingOf` and `pages.primary` already read the word — and the kind's
   * list folds into More as "All root causes", still at its address. Two
   * tabs both reading "Root causes" left a reader to guess which was which.
   */
  const titled = new Set(onePerPicture(seen).map((place) => placeLabel(place, all, store.schema).toLowerCase()));
  // Two DIFFERENT pictures of one name say whose, at `?of=` and beside the name (as the routed face addresses and lists them).
  const pathOf = (place: Place) => placePath(place.as, sharesItsName(place, all) ? kindPath(store.schema, place.kind).slice(1) : undefined);
  const hidden = new Set(arrangement?.hide ?? []);
  /*
   * THE KINDS' LISTS, AND A HOST'S VIEW WHERE `pages.order` NAMES IT
   * (`view:<name>`): the view stands among the lists at its place in the
   * order — a way in the app is about, not one more picture at the foot —
   * on the bar's row unless `pages.primary` says other places. A kind
   * `pages.hide` keeps off is marked `hidden`, and the bar offers it nowhere.
   */
  const arranged = arrangedEntries(live, arrangement?.order, seen);
  /*
   * A FORM FOR A KIND STANDS WITH ITS LIST (Roadmap f-frame-form-grouped-by-kind):
   * a host's view that may ask for an act making its kind's records — "Add
   * a dish", a view of the dishes pressing "add-dish" — is a way in to the
   * kind, listed right after the kind's list rather than at the foot. A
   * view that only pictures, or changes records it did not make, stays a
   * picture.
   */
  const makes = new Map(store.allMutations().map((act) => [act.name, (act.creates ?? []) as readonly string[]]));
  const forms = onePerPicture(pictured).filter((place) => place.lens === "view" && (place.acts ?? []).some((act) => makes.get(act)?.includes(place.kind)) && !arranged.some((entry) => entry.view && samePicture(entry.view, place)));
  const formsOf = (kind: string) => forms.filter((place) => place.kind === kind);
  for (const { kind, view } of arranged) {
    if (view) {
      out.push({ key: `place:${view.kind}:${view.as}`, label: placeLabel(view, all, store.schema), path: pathOf(view), group: "lists", kind, primary: declared ? declared.places.has(`${kind}|${view.as}`) : true });
      continue;
    }
    // A kind's own list said for roles this seat holds none of is not offered, as a lens is not (Graview HQ feature:f-kind-list-roles); its records and their pages still are.
    // A list its item titles ("This week") is named so, as the routed face heads it (`listItemTitle`).
    const label = listItemTitle(views?.items?.(), kind) ?? pluralLabel(store.schema, kind);
    const named = titled.has(label.toLowerCase());
    if (listSeenBy(views?.items?.(), kind, principal)) out.push({ key: `kind:${kind}`, label: named ? allLabel(store.schema, kind) : label, path: kindPath(store.schema, kind), group: "lists", kind, primary: named || hidden.has(kind) ? false : stands(kind), ...(hidden.has(kind) ? { hidden: true } : {}) });
    for (const form of formsOf(kind)) out.push({ key: `place:${form.kind}:${form.as}`, label: placeLabel(form, all, store.schema), path: pathOf(form), group: "lists", kind, primary: stands(kind, form.as), hidden: form.hidden });
  }
  /*
   * Each picture once: one over several kinds is one entry, under the first
   * of them this seat sees. One kept off the lists (`hidden`) is marked, here
   * only to say where you are when it is open, and offered nowhere
   * (`offeredPlaces`, Roadmap f-hidden-view-leaves-the-bar).
   */
  for (const place of onePerPicture(pictured)) {
    if (arranged.some((entry) => entry.view && samePicture(entry.view, place)) || forms.includes(place)) continue;
    const path = pathOf(place);
    const standing = [place.kind, ...(place.over ?? [])].some((kind) => live.includes(kind) && stands(kind, place.as));
    if (!out.some((held) => held.path === path)) out.push({ key: `place:${place.kind}:${place.as}`, label: placeLabel(place, all, store.schema), path, group: "pictures", kind: place.kind, primary: standing, hidden: place.hidden });
  }
  const connects = live.some((kind) => Object.keys((store.schema.tryDefinition(kind)?.edges ?? {}) as object).length > 0);
  if (connects) out.push({ key: "connections", label: "Connections", path: "/map", group: "pictures", primary: false });
  // One list in the order the app says its views (`navPlaces`), whichever way the bar draws it.
  return views ? navPlaces(out, appViews({ viewItems: views.items?.(), schema: store.schema, pages: arrangement })) : out;
}

/** Which of the places a path on the routed face is: its own, a record's kind's, or none (Find, the problems). */
export function barPlaceAt(places: readonly BarPlace[], path: string): string | null {
  const [pathname = "/", search = ""] = path.split("?");
  const exact = places.find((place) => place.path === (search ? `${pathname}?${search}` : pathname)) ?? places.find((place) => place.path === pathname);
  if (exact) return exact.key;
  const first = `/${pathname.split("/").filter(Boolean)[0] ?? ""}`;
  // A record's page is under its kind's list.
  return places.find((place) => place.group === "lists" && place.path === first)?.key ?? null;
}

/**
 * WHERE A FACE PUTS ITS FIND BOX (FR-131). The bar draws the place; the
 * face drawn under it — the scene's Find, or the routed face's — puts its
 * own box there, so Find is one box in one place whichever face is drawn.
 */
export interface BarFind {
  readonly slot: HTMLElement;
  /** A phone's bar: the box opens over the bar's row when it is asked for. */
  readonly compact: boolean;
  /**
   * Where the face puts a tool of its own, after Find and before the
   * standing: the scene's Activity — what happened, the turns to take back,
   * the seat's agent — which only the scene's face holds, so a page that
   * opens on the pages never fetches it.
   */
  readonly own: HTMLElement | null;
  /**
   * Where the face puts Chat: on the bar, between the search and the
   * person's indicator, never in the one menu (Graview HQ
   * feature:f-chat-beside-the-indicator). Nothing there, and it takes no room.
   */
  readonly chat?: HTMLElement | null;
  /**
   * The one menu's control, the mark (Graview HQ feature:f-one-menu-as-drawn):
   * `own` is among the menu's items, so a tool drawn there opens its pane
   * from the mark, and the keyboard goes back to the mark (`useFromTheMark`).
   */
  readonly opener?: HTMLElement | null;
  /** The parts the app's nav leaves out (`pages.nav.omit`): the inbox and Talk are not drawn in `own` where it names them. */
  readonly omit?: ReadonlySet<NavPart> | undefined;
  /** Says whether this face puts no box in the slot (its shell placed Find itself, or goes without): the bar then draws no search. */
  readonly none?: (none: boolean) => void;
  /** Says the words were left behind — another page was gone to: a box open over the row is put away, unless the keyboard is in it. */
  readonly left?: () => void;
}
export const BarFindContext = createContext<BarFind | null>(null);
/** The bar's place for a Find box, when a bar above this face has one. */
export const useBarFind = (): BarFind | null => useContext(BarFindContext);

/** How a place is reached: a link when it has an address, a press when the bar decides. */
export interface BarGo {
  /** The address a place's link carries; none, and the entry is a button. */
  readonly href?: (path: string) => string | undefined;
  /** Goes to a place; a link's ordinary press is handed here rather than followed. */
  readonly go?: (place: BarPlace) => void;
}

/** One of the switch's two faces: what it is called, whether it is drawn, and the way to it. */
export interface BarFace {
  readonly label: string;
  readonly current: boolean;
  readonly go: () => void;
  /** A hand or the keyboard reaching for it (the pointer over it, or on it, or the keyboard on it): fetch what drawing it needs before the press. */
  readonly reach?: () => void;
}

/** THE SWITCH (FR-137): the scene and the pages, the app's two faces. */
export interface BarFaces {
  readonly scene: BarFace;
  readonly pages: BarFace;
}

/**
 * ONE OF A HOST'S BUTTONS ON THE BAR (FR-227, Roadmap
 * f-host-buttons-in-the-app-bar): a press, named by its label, with a mark
 * beside the word where the host gives one — an emoji, a glyph, or an
 * inline `<svg>`, hidden from a reader who cannot see it. A host's only —
 * never a declaration's, never a sandboxed view's: it reaches the bar from
 * `barActions` on an embed, a frame or the Shell, and from nowhere else.
 */
export interface BarAction {
  readonly label: string;
  readonly icon?: string;
  /**
   * THE MARK ALONE (Roadmap f-app-bar-calm): drawn as one of the bar's
   * tools, its label the button's name and its tooltip — Graview Cloud's
   * "Send feedback" as a speech bubble. Needs an `icon`; without one the
   * label is drawn. Folded into the list on a narrow bar, the label is said
   * beside the mark.
   */
  readonly iconOnly?: boolean;
  readonly onSelect: () => void;
}

/**
 * ONE ITEM OF THE ONE MENU (Graview HQ feature:f-one-menu-as-drawn): a
 * short label — "Sharing", "Rename", "Graverse" — drawn as one cell of its
 * part's grid, with no line under it. A link (`href`, and `target` if it
 * opens elsewhere) or a press (`onSelect`), with a mark above its label
 * where the host gives one — an emoji, a glyph or an inline `<svg>`. Given
 * both, the link is followed and `onSelect` is told.
 */
export interface BarMenuItem {
  readonly label: string;
  readonly icon?: string;
  readonly href?: string;
  readonly target?: string;
  readonly onSelect?: () => void;
  /**
   * Its own items — Rename and Move under App settings — drawn under it as a
   * small group it opens and closes (a disclosure: `aria-expanded`, the
   * keyboard walking into the group once it is open). An item with items
   * opens them rather than going anywhere itself.
   */
  readonly items?: readonly BarMenuItem[];
}

/**
 * THE FRAMEWORK'S OWN ITEMS OF THE APP'S PART, named so a host can place or
 * leave them out (`BarMenu.app`, `BarMenu.omit`): Sharing, the face's
 * conversations and the host's support where it stands there, the face's
 * tools (Notifications, the standing), the scene and the pages,
 * History, Activity (right after History unless the host places it),
 * Search where it stands in the app's part, the host's buttons where it
 * has no part of its own, Display, and the keeper's ways in.
 */
export type BarBuiltIn = "share" | "conversations" | "tools" | "faces" | "history" | "activity" | "search" | "buttons" | "display" | "keeping";

/** One of the framework's own items, placed among the host's in `BarMenu.app`. */
export interface BarMenuBuiltIn {
  readonly builtIn: BarBuiltIn;
}

/**
 * THE WORKSPACE'S CARD, A SECTION OF ITS OWN: "This workspace", headed by
 * its name (and its mark where given), holding its own short items — Switch,
 * Other apps, Settings. Drawn after the app's part and before the host's,
 * between rules; only where it holds an item.
 */
export interface BarMenuCard {
  readonly label: string;
  readonly icon?: string;
  readonly items: readonly BarMenuItem[];
}

/**
 * THE HOST'S PART OF THE MENU, the last section: headed by the host's logo
 * (`mark`, drawn whole as given) and, where it says one, its words
 * (`label`); then its items — Graverse, Account settings, Search, and the
 * support chat last. Its card (`card`) is a section of its own before it.
 */
export interface BarMenuHost {
  /** The head's words beside the logo. Unsaid, no words: the rule and the logo head the part, and the mark's label names it for a reader. */
  readonly label?: string;
  readonly card?: BarMenuCard;
  readonly items?: readonly BarMenuItem[];
}

/**
 * WHERE SEARCH STANDS IN THE MENU, A HOST'S CHOICE: `"host"` — an item of
 * the host's part, as the sketch has it (the default where there is a
 * host's part); `"app"` — an item of the app's part (the default where
 * there is none); `"first"` — a box at the card's top, whose words go on in
 * this app's Find. `"none"`: no Search in the menu at all — the host's
 * own search stands elsewhere — and Find is still ⌘K's.
 */
export type BarMenuSearchAt = "host" | "app" | "first" | "none";

/**
 * SEARCH IN THE MENU (Graview HQ feature:f-one-menu-as-drawn). "Search"
 * opens this app's Find over the bar's row; the host's search beyond the
 * app — the hub's find everywhere, a workspace's search — is an item of its
 * own beside it where the host gives one (`label` and `onSearch`, handed
 * what was typed in a `"first"` box, else nothing).
 */
export interface BarMenuSearch {
  readonly at?: BarMenuSearchAt;
  /** Where Search stands among the host's items, where it stands in the host's part: 0 is first. Unsaid, last — after the host's items and buttons. */
  readonly index?: number;
  /** The host's search beyond this app: its words ("Search everywhere"). */
  readonly label?: string;
  readonly onSearch?: (words: string) => void;
}

/**
 * THE HOST'S MARK (Graview HQ feature:f-one-menu-as-drawn): the host's
 * full logo — an inline `<svg>`, an image's address, an emoji or a glyph —
 * drawn whole as given, at its own width, at the head of the host's part of
 * the menu, and the host's name, which a reader hears for it. The menu itself opens from the person's
 * indicator at the bar's top right — a tile holding the person (`avatar`,
 * else their initials), and nothing else — the same on
 * every page whatever the host.
 */
export interface BarMark {
  readonly icon: string;
  readonly label: string;
}

/**
 * THE ONE MENU, AS A HOST FILLS IT (Graview HQ feature:f-one-menu-as-drawn):
 * a card opened from the mark at the bar's top right, in two parts. The
 * app's — headed by its mark and its name, the person's avatar in the
 * corner — a grid of short items: the framework's own (the scene and the
 * pages, History, Notifications, Display, the keeper's ways in) and
 * then the host's (`app`: Sharing, Settings, Rename). A rule, then the
 * workspace's card (`host.card`) as a section of its own; a rule, then the
 * host's (`host`), headed by its logo: its items. Search stands where
 * `search.at` says.
 */
export interface BarMenu {
  readonly mark?: BarMark;
  /**
   * A FEW WORDS ABOVE EVERY PART OF THE MENU (Graview HQ
   * feature:f-menu-how-to-use-banner): a host's "How to use", its title,
   * one line and a link, drawn at the card's top, above a search box placed
   * first too. It opens expanded; once a person folds it, it stays folded
   * for them on every page and every visit (kept in this browser under
   * `rememberAs`).
   */
  readonly banner?: BarMenuBanner;
  /**
   * Who is at this page, by name, where there is no app to say (Graview HQ
   * feature:f-host-pages-wear-the-bar): their initials in the indicator's
   * tile, and the indicator's name. Inside an app the person is the one who
   * sits at it, and this is not read.
   */
  readonly person?: string;
  /**
   * The host's own notifications, on a page with no app: one row in the menu
   * and a badge on the indicator, as an app's inbox has. Inside an app the
   * row is the app's (`notifications` on the embed, the frame or the Shell),
   * and this one is not drawn, so one menu may be handed to both.
   */
  readonly notifications?: BarNotifications;
  /** The person's picture, in the indicator's tile at the bar's top right and in the app part's corner: an image's address or an inline `<svg>`. Unsaid, their initials. */
  readonly avatar?: string;
  /**
   * Items about the app — Sharing, Settings, App settings with Rename and
   * Move under it — after Sharing and before the face's own. A
   * `{ builtIn }` among them places one of the framework's own items there;
   * the framework's items left unnamed keep their places.
   */
  readonly app?: readonly (BarMenuItem | BarMenuBuiltIn)[];
  /** The framework's own items of the app's part to leave out — `["display"]` where the host offers the scheme elsewhere. */
  readonly omit?: readonly BarBuiltIn[];
  readonly host?: BarMenuHost;
  readonly search?: BarMenuSearch;
}

/** The words a host puts above every part of the one menu (`BarMenu.banner`). */
export interface BarMenuBanner {
  readonly title: string;
  /** One line under the title. */
  readonly body: string;
  /** Where to read more: opened in place, unless `target` says where. */
  readonly link?: BarMenuBannerLink;
  /** Whether a person may fold it to its title. Unsaid, they may. */
  readonly collapsible?: boolean;
  /** The name it is remembered folded under in this browser, so two hosts' banners are folded apart. Unsaid, one name for every banner. */
  readonly rememberAs?: string;
}

/** The banner's link: its words, where it goes, and where it opens. */
export interface BarMenuBannerLink {
  readonly label: string;
  readonly href: string;
  readonly target?: string;
}

/** A host's notifications, as one row of the menu: where they are read, and how many are unread. */
export interface BarNotifications {
  /** The host's page of them; without one, a press (`onSelect`). */
  readonly href?: string;
  readonly target?: string;
  readonly onSelect?: () => void;
  /** How many are unread: the badge, and the count said in the indicator's name. None at 0. */
  readonly unread?: number;
}

/** The menu's parts in the order they are drawn: a search box first only where the host asks for one there. */
export type BarMenuPart = "search" | "app" | "card" | "host";

/**
 * WHICH OF THE MENU'S PARTS ARE DRAWN, IN ORDER: a search box first only
 * where the host says `search.at: "first"`; the app's part wherever the
 * framework or the host has an item there; the host's part wherever it has
 * a mark-headed item, its card or the search placed there.
 */
export function menuParts(input: {
  readonly menu?: BarMenu | undefined;
  /** Whether the bar holds this app's Find, which the menu's search opens. */
  readonly finds: boolean;
  /** Whether the framework has an item of its own for the app's part. */
  readonly app: boolean;
}): readonly BarMenuPart[] {
  const { menu, finds, app } = input;
  const at = searchAt(menu);
  const searches = at !== "none" && (finds || Boolean(menu?.search?.onSearch));
  const out: BarMenuPart[] = [];
  if (searches && at === "first") out.push("search");
  if (app || (menu?.app?.length ?? 0) > 0 || (searches && at === "app")) out.push("app");
  if (cardHolds(menu)) out.push("card");
  if (hostHolds(menu) || (searches && at === "host" && menu?.host !== undefined)) out.push("host");
  return out;
}

/** One run of the app's part, in the order it is drawn: the host's items, or one of the framework's own. */
export type BarAppSegment = { readonly items: readonly BarMenuItem[] } | { readonly builtIn: BarBuiltIn };

/** Whether an entry of `BarMenu.app` names one of the framework's own items. */
export const isBuiltIn = (entry: BarMenuItem | BarMenuBuiltIn): entry is BarMenuBuiltIn => "builtIn" in entry;

/* The framework's own items of the app's part where the host names none: Sharing before the host's, the rest after them. */
const BUILT_IN_BEFORE: readonly BarBuiltIn[] = ["share"];
// Activity is not among them: it follows History, wherever History stands (`appOrder`).
const BUILT_IN_AFTER: readonly BarBuiltIn[] = ["conversations", "tools", "faces", "history", "search", "buttons", "display", "keeping"];

/**
 * THE APP'S PART IN ORDER (Graview HQ feature:f-one-menu-as-drawn): the
 * host's `app` entries where it puts them, a `{ builtIn }` among them placing
 * one of the framework's own there; the framework's items it names nowhere
 * keep their places — Sharing first, the rest after the host's, Activity
 * right after History (Graview HQ feature:f-menu-activity-flyout) — and
 * those in `omit` are not drawn.
 */
export function appOrder(menu: BarMenu | undefined): readonly BarAppSegment[] {
  const entries = menu?.app ?? [];
  const omit = new Set(menu?.omit ?? []);
  const named = new Set(entries.filter(isBuiltIn).map((one) => one.builtIn));
  const out: BarAppSegment[] = [];
  const add = (entry: BarMenuItem | BarMenuBuiltIn) => {
    if (isBuiltIn(entry)) {
      if (!omit.has(entry.builtIn)) out.push({ builtIn: entry.builtIn });
      // Where History stands, Activity after it, unless the host placed Activity itself; History left out, Activity still where it would have been.
      if (entry.builtIn === "history" && !named.has("activity") && !omit.has("activity")) out.push({ builtIn: "activity" });
      return;
    }
    const last = out.at(-1);
    if (last && "items" in last) out[out.length - 1] = { items: [...last.items, entry] };
    else out.push({ items: [entry] });
  };
  for (const one of BUILT_IN_BEFORE) if (!named.has(one)) add({ builtIn: one });
  for (const entry of entries) add(entry);
  for (const one of BUILT_IN_AFTER) if (!named.has(one)) add({ builtIn: one });
  return out;
}

/** Whether the workspace's card holds an item: it is drawn only then. */
const cardHolds = (menu: BarMenu | undefined): boolean => (menu?.host?.card?.items.length ?? 0) > 0;

/** Whether the host's part has items of the host's own in it. */
const hostHolds = (menu: BarMenu | undefined): boolean => (menu?.host?.items?.length ?? 0) > 0;

/** Where search stands: the host's choice, else the host's part where there is one, else the app's. */
export function searchAt(menu: BarMenu | undefined): BarMenuSearchAt {
  return menu?.search?.at ?? (menu?.host !== undefined ? "host" : "app");
}

/** One of the schemes a person may choose: the system's, or light or dark whatever it says. */
export type SchemeChoice = "system" | "light" | "dark";

/**
 * THE SCHEME, CHOSEN IN THE APP MENU (Roadmap f-scheme-choice-mount): the
 * one chosen and the way to choose another. `offers` narrows the choices —
 * the Shell, which owns no system setting of its own, offers light and
 * dark. The host keeps the choice and applies it; the menu only asks.
 */
export interface BarScheme {
  readonly value: SchemeChoice;
  readonly onChoose: (value: SchemeChoice) => void;
  readonly offers?: readonly SchemeChoice[];
}

/**
 * A HOST'S SHARE, BESIDE THE PEOPLE (Roadmap f-app-bar-calm, which takes in
 * f-bar-status-item): a button with a small mark and a word — "Share" unless
 * the host says other — whose popover says in a sentence who can open the
 * app, with a link to where that changes. The sentence is the button's
 * description too: said on hover and to a screen reader.
 */
export interface BarShare {
  /** The button's word: "Share" when unsaid. */
  readonly label?: string;
  /** The mark: `"lock"` (only some people), `"globe"` (anyone), `"people"`, or the host's own glyph or inline `<svg>`. A lock when unsaid. */
  readonly mark?: "lock" | "globe" | "people" | (string & {});
  /** Who can open the app, in a sentence. */
  readonly description: string;
  /** Where that changes: a link (`href`, `target`) or a press (`onSelect`). */
  readonly link?: BarShareLink;
  /** A second link drawn beside the first — "Copy link" beside "Sharing settings" — the same shape. */
  readonly secondLink?: BarShareLink;
}

/**
 * A HOST'S STATUS ON THE BAR (Roadmap f-bar-status-item): one quiet item
 * beside the host's tools that says something about the app — Graview
 * Cloud's who can open it, "Only you", "Workspace", "Public" — with its
 * explanation on hover and as its accessible description, never only on a
 * press. A link where it has an `href`, else words a keyboard can reach. On
 * a phone's bar its word folds away behind its mark, the description still
 * its name's companion. Set again with `setStatus` without a reload.
 */
export interface BarStatus {
  /** The word on the bar: "Only you". */
  readonly label: string;
  /** The mark: `"lock"`, `"globe"`, `"people"`, or the host's own emoji, glyph or inline `<svg>`. None, and the word stays on a phone's bar too. */
  readonly icon?: "lock" | "globe" | "people" | (string & {});
  /** What it means, in a sentence: said on hover and to a screen reader. */
  readonly description: string;
  /** Where to go to change it, if anywhere. */
  readonly href?: string;
  readonly target?: string;
}

/** One link in Share's popover: a link (`href`, `target`) or a press (`onSelect`). */
export interface BarShareLink {
  readonly label: string;
  readonly href?: string;
  readonly target?: string;
  readonly onSelect?: () => void;
}

/** One size for every tool on the bar (FR-131). */
export const TOOL = 30;
/** The bar's one row, its rule under it included, on a desk and a phone alike (FR-138). */
export const BAR_HEIGHT = 48;

/** Below this width of its own the bar is a phone's: the place is the page's first line. */
export const BAR_PHONE = 640;
/** Below this width of its own Find is the magnifier, which opens the box over the row (Roadmap f-app-bar-calm): sooner than a phone's. */
export const BAR_FIND_FOLDS = 900;

/** The room between two places standing on the row (FR-145). */
export const PLACE_GAP = 4;
/** The fewest places that stand on the row: fewer, and the one control says the same in less room. */
export const FEWEST_STANDING = 2;

/**
 * WHICH PLACES STAND ON THE ROW (FR-145), from their widths and the room —
 * RANKED: only the primary places stand (`primary`, every one when unsaid),
 * and never more than `most` (`MOST_STANDING`) however wide the row; the
 * place the reader is on stands too, in its own place in the order. Every
 * one of those when they fit, with "More" after them when anything folds;
 * else the first ones, the current one always among them (the last of the
 * first ones giving way to it); else none — null, the one control. Fewer
 * than `FEWEST_STANDING` is none. A width that is not measured (nothing
 * laid out) is none too.
 *
 * Ten words of equal weight on a bar — Home, Lists, Tasks, Rules, Reasons,
 * People, Invitations and three pictures — said nothing about which of
 * them the app is about; the bar says it now, and the rest are one press
 * further, in "More".
 */
export function placesThatStand(input: {
  /** Each place's width as it would stand, in the order of the list. */
  readonly widths: readonly number[];
  /** Where the current place is in the list; -1 for none. */
  readonly current: number;
  /** The room the row has for them. */
  readonly room: number;
  /** "More"'s width. */
  readonly more: number;
  readonly gap?: number;
  /** Which places may stand, by their place in the list; every one when unsaid. */
  readonly primary?: readonly boolean[];
  /** The most that stand. */
  readonly most?: number;
}): readonly number[] | null {
  const { widths, current, room, more, gap = PLACE_GAP, primary, most = MOST_STANDING } = input;
  if (widths.length === 0 || !(room > 0) || !(more > 0) || widths.some((width) => !(width > 0))) return null;
  const span = (set: readonly number[], folded: boolean) => set.reduce((sum, at) => sum + widths[at]!, 0) + gap * Math.max(0, set.length - 1) + (folded ? gap + more : 0);
  // The first `count` of a list, the current place kept among them in its own place in the order.
  const first = (list: readonly number[], count: number): readonly number[] =>
    current < 0 || !list.includes(current) || list.slice(0, count).includes(current) ? list.slice(0, count) : [...list.filter((at) => at !== current).slice(0, count - 1), current].sort((a, b) => a - b);
  const ranked = first(widths.map((_, at) => at).filter((at) => primary?.[at] !== false || at === current), most);
  if (span(ranked, ranked.length < widths.length) <= room) return ranked.length >= FEWEST_STANDING ? ranked : null;
  for (let count = ranked.length - 1; count >= FEWEST_STANDING; count--) {
    const set = first(ranked, count);
    if (span(set, true) <= room) return set;
  }
  return null;
}

/*
 * THE BAR FITS ITS BOX. Every rule here reads the bar's own width (it is
 * its own container), never the screen's: an embed in a 650 px box on a
 * 1440 desk is a narrow bar, not a desk's bar squeezed. When the row is
 * short, Find gives first (a small box that says its shortcut, drawn wide
 * while it is used), then the place down to 9em of its name (whole in its
 * title), then the app's name, which wraps between its words onto a second
 * line and never inside one; the one menu's control keeps its size. Whether
 * the places stand is weighed with the name as it would stand on one line
 * (`nameGiven`), never as it is drawn now: the name drawn on two lines because
 * the places stood would fold them, and the name back on one would stand
 * them again, frame after frame.
 *
 * Where the places stand on the row (FR-145), Find gives first — down to
 * its least — then the places fold into "More", then into the one control,
 * which gives as above.
 *
 * The order is the shrink factors: Find 600, the place 100, the app 1. A
 * factor under 1 would not do — the free space is scaled by the factors
 * left when the others have reached their least, so an app at 0.001 would
 * give 0.1% of what is still needed and the row would run out of its box.
 * At 1 the app gives a fraction of a pixel while the others still can,
 * which would wrap its last word; its 2 px spacer (`::after`) takes that.
 * The tools (`display:contents`) stand on the row themselves, so Find's
 * box is what gives, not a column around it.
 */
/** How far the pill stands in from the bar's left edge, and from the one menu's control at its right (Graview HQ feature:f-nav-styles-declared). */
export const PILL_INSET = 8;
/** The pill's inset on a phone, where every pixel of the row is Find's when it opens. */
export const PILL_INSET_PHONE = 4;
/** How wide a side nav's rail is on a desk. */
export const SIDE_NAV_WIDTH = 232;

const BAR_CSS = `
.graview-bar{display:block;margin:0;padding:0;container:graview-bar/inline-size;flex:0 0 auto;position:relative;background:var(--graview-bar);border-bottom:1px solid var(--graview-edge);color:var(--graview-ink);font-family:var(--graview-font-body,system-ui)}
.graview-bar-row{display:flex;flex-wrap:nowrap;align-items:center;gap:16px;height:${BAR_HEIGHT - 1}px;margin:0;padding:0 16px}
.graview-bar-home,.graview-bar-place,.graview-bar-item,.graview-bar-at{display:inline-flex;align-items:center;box-sizing:border-box;min-width:0;margin:0;border:0;background:none;box-shadow:none;font:inherit;letter-spacing:normal;text-transform:none;text-decoration:none;color:var(--graview-ink);cursor:pointer;text-align:left}
.graview-bar-app{display:flex;align-items:center;gap:2px;flex:0 1 auto;max-width:50%}
.graview-bar-app::after{content:"";flex:0 100000 auto;width:2px;min-width:0}
.graview-bar-name{margin:0;display:flex;font-family:var(--graview-font-display,var(--graview-font-body,system-ui));font-size:.9375rem;font-weight:600;line-height:1.25}
.graview-bar-home{gap:8px;min-width:auto;min-height:30px;padding:0;letter-spacing:-.005em}
.graview-bar-app-name{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;text-overflow:ellipsis;overflow-wrap:normal;word-break:normal}
.graview-bar-said{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.graview-bar-mid{display:flex;flex:1 100 0;min-width:0}
.graview-bar-mid[data-place]{min-width:9em;flex-basis:auto}
.graview-bar-place-at{position:relative;display:inline-flex;min-width:0;max-width:100%}
.graview-bar-place{gap:6px;height:30px;max-width:100%;padding:0 8px;border:1px solid transparent;border-radius:8px;font-size:.875rem;font-weight:600}
.graview-bar-place:hover{border-color:var(--graview-edge);color:var(--graview-ink)}
.graview-bar-place-words{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.graview-bar-mid[data-places=standing]{flex:0 0 auto}
.graview-bar-places{display:flex;align-items:center;gap:${PLACE_GAP}px;min-width:0;margin:0;padding:0}
.graview-bar-at{gap:6px;flex:0 0 auto;height:30px;padding:0 8px;border-block:2px solid transparent;border-radius:0;font-size:.875rem;font-weight:500;white-space:nowrap;color:var(--graview-ink-muted)}
.graview-bar-at:is(:hover,[aria-current],[aria-expanded=true]){color:var(--graview-ink)}
.graview-bar-at[aria-current]{font-weight:600;border-bottom-color:var(--graview-accent)}
.graview-bar-ruler{position:absolute;left:0;top:0;display:flex;width:0;height:0;overflow:hidden;visibility:hidden;pointer-events:none}
.graview-bar-ruler .graview-bar-at{font-weight:600}
.graview-bar-ruler>.graview-bar-name{flex:none;white-space:nowrap;letter-spacing:-.005em}
.graview-bar-list{display:grid;align-content:start;width:min(320px,calc(100vw - 24px));height:auto;max-height:min(70vh,560px);overflow:auto;margin:0;padding:6px;border-radius:10px;border:1px solid var(--graview-edge);background:var(--graview-float);box-shadow:var(--graview-lift-high);color:var(--graview-ink)}
.graview-bar-list[hidden]{display:none}
.graview-bar-list p{margin:8px 8px 2px;font-size:.6875rem;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--graview-ink-muted)}
.graview-bar-list ul,.graview-bar-list li{display:grid;margin:0;padding:0;list-style:none}
.graview-bar-item{align-items:flex-start;gap:10px;width:100%;padding:7px 8px;border-radius:7px;font-size:.875rem;line-height:1.3;overflow-wrap:anywhere}
.graview-bar-item:hover{background:color-mix(in srgb,var(--graview-ink) 7%,transparent)}
.graview-bar-item[aria-current]{font-weight:600;background:color-mix(in srgb,var(--graview-accent) 14%,transparent)}
.graview-bar-mark{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;width:14px;height:1.3em;color:var(--graview-ink-muted)}
.graview-bar :focus-visible{outline:2px solid var(--graview-accent);outline-offset:1px}
.graview-bar-tools{display:contents}
.graview-bar-end{display:flex;align-items:center;gap:8px;flex:0 0 auto;margin-left:auto}
.graview-bar-end>.graview-bar-menu-at{margin-right:-6px}
.graview-bar-chat{display:contents}
.graview-bar-chat>button{position:relative}
.graview-bar-chat>button::before{content:"";position:absolute;inset:-7px -4px}
.graview-bar-chat>button:hover{background:color-mix(in srgb,var(--graview-ink) 7%,transparent)!important;color:var(--graview-ink)!important}
.graview-bar-end:not(:has(>.graview-bar-find input))>.graview-bar-chat[data-awaited]:empty{display:block;width:${TOOL}px}
.graview-bar-host-mark{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;width:16px;height:16px;font-size:.9375rem;line-height:1}
.graview-bar-host-mark svg{width:16px;height:16px}
.graview-bar-find{position:relative;display:flex;box-sizing:border-box;width:12rem;flex:0 0 auto;--graview-bar-find-end:3.25em}
.graview-bar-find[hidden]{display:none}
.graview-bar-end:not(:has(>.graview-bar-find input))>:is(.graview-bar-find,.graview-bar-find-open){visibility:hidden}
.graview-bar-find-slot{display:flex;flex:1;min-width:0}
.graview-bar-find-keys{position:absolute;right:10px;line-height:30px;pointer-events:none;font-size:.75rem;color:var(--graview-ink-faint)}
.graview-bar-find:is(:focus-within,:has(input:not(:placeholder-shown))){--graview-bar-find-end:10px}
:is(:focus-within,:has(input:not(:placeholder-shown)))>.graview-bar-find-keys{display:none}
.graview-bar-find-open{display:none;position:relative}
.graview-bar-find-open::before{content:"";position:absolute;inset:-7px}
.graview-bar-find-open:hover{background:color-mix(in srgb,var(--graview-ink) 7%,transparent)!important;color:var(--graview-ink)!important}
.graview-bar[data-finding] :is(.graview-bar-app,.graview-bar-mid,.graview-bar-views,.graview-nav-side){display:none}
@media (pointer:coarse){.graview-bar-find-keys{display:none}}
.graview-bar:is([data-nav-drawn=pill],[data-nav-drawn=side]){--graview-badge-ring:var(--graview-ground)}
.graview-bar[data-nav-drawn=pill]{background:var(--graview-ground);border-bottom-color:transparent}
.graview-bar[data-nav-drawn=pill]>.graview-bar-row{box-sizing:border-box;height:${BAR_HEIGHT - 12}px;margin:6px var(--graview-nav-pill-end,${PILL_INSET}px) 5px ${PILL_INSET}px;padding:0 6px 0 12px;border:1px solid var(--graview-edge);border-radius:999px;background:var(--graview-bar)}
.graview-bar[data-nav-drawn=pill] .graview-bar-end{position:absolute!important;top:0;bottom:1px;right:${PILL_INSET}px;margin:0}
.graview-bar[data-nav-drawn=pill] .graview-bar-end>.graview-bar-menu-at{margin:0}
@container graview-bar (max-width: ${BAR_FIND_FOLDS - 0.02}px){
.graview-bar-find:not(:focus-within){display:none}
.graview-bar-find-open{display:inline-flex}
.graview-bar[data-finding] .graview-bar-find-open{display:none}
.graview-bar[data-finding] .graview-bar-end{flex:1 1 auto;min-width:0}
.graview-bar[data-finding] .graview-bar-find{display:flex;flex:1 1 auto;width:auto;min-width:0}
.graview-bar[data-nav-drawn=pill][data-finding] .graview-bar-end{left:${PILL_INSET}px}
.graview-bar[data-nav-drawn=pill][data-finding]>.graview-bar-row{border-color:transparent;background:none}
}
.graview-nav-side{position:absolute;left:0;top:100%;box-sizing:border-box;width:${SIDE_NAV_WIDTH}px;height:var(--graview-nav-side-height,auto);overflow:auto;margin:0;padding:12px 8px;background:var(--graview-bar);border-right:1px solid var(--graview-edge);font-size:.875rem}
.graview-nav-side ul{display:grid;gap:2px;margin:0;padding:0;list-style:none}
.graview-nav-side li{display:grid}
.graview-nav-side p{margin:12px 8px 4px;font-size:.6875rem;font-weight:600;letter-spacing:.06em;text-transform:uppercase;color:var(--graview-ink-muted)}
.graview-nav-side .graview-bar-item[aria-current]{box-shadow:inset 3px 0 0 var(--graview-accent)}
.graview-bar-list[data-sheet]{width:var(--graview-bar-width,100vw);max-width:100vw;border-radius:0 0 12px 12px;background:linear-gradient(var(--graview-float),var(--graview-float)),var(--graview-ground)}
.graview-bar-views{display:flex;flex:0 1 auto;min-width:0}
[data-graview-nav-side] [data-graview-one-place]:not([data-graview-away]){display:block!important;box-sizing:border-box;padding-inline-start:calc(var(--graview-nav-side,0px) + 16px)!important}
.graview-bar[data-nav-drawn=side]{background:var(--graview-ground);border-bottom-color:transparent}
.graview-bar[data-nav-drawn=side] .graview-nav-side{top:0;height:calc(100% + var(--graview-nav-side-height,0px));padding-top:${BAR_HEIGHT + 4}px}
.graview-bar[data-nav-drawn=side] .graview-bar-app{position:relative;z-index:${LOCAL_LAYERS.raised};max-width:${SIDE_NAV_WIDTH - 32}px}
@container graview-bar (max-width: ${BAR_PHONE - 1}px){
.graview-bar-row{gap:10px;padding:0 12px}
.graview-bar-app{max-width:none;flex:1 1 auto;min-width:28px}
.graview-bar-home{min-width:28px}
.graview-bar-name,.graview-bar-app-name{min-width:0}
.graview-bar-mid{display:none}
}
@container graview-bar (max-width: ${BAR_PHONE - 1}px){
.graview-bar[data-nav-drawn=pill]>.graview-bar-row{width:fit-content;max-width:calc(100% - var(--graview-nav-pill-end,${PILL_INSET_PHONE}px) - ${PILL_INSET_PHONE}px);margin-left:${PILL_INSET_PHONE}px;padding:0 4px 0 10px;gap:4px}
.graview-bar[data-nav-drawn=pill] .graview-bar-app{flex:0 1 auto}
.graview-bar[data-nav-drawn=pill] .graview-bar-home{min-width:0}
.graview-bar[data-nav-drawn=pill] .graview-bar-app-name{display:block;white-space:nowrap}
.graview-bar[data-nav-drawn=pill] .graview-bar-views{flex-shrink:100;font-size:.875rem;min-width:min(100%,calc(var(--graview-place-least,0px) + 26px))}
.graview-bar[data-nav-drawn=pill] .graview-bar-views .graview-bar-place{height:28px;padding:0 4px;font-weight:500;color:var(--graview-ink-muted)}
.graview-bar[data-nav-drawn=pill] .graview-bar-end{right:${PILL_INSET_PHONE}px}
.graview-bar[data-nav-drawn=pill][data-finding] .graview-bar-end{left:${PILL_INSET_PHONE}px}
}
@container graview-bar (max-width: 300px){
.graview-bar-row{gap:4px;padding:0 10px}
}`;

/** A tool's own box: one size, square, its name in words for whoever cannot see the mark. */
export const toolStyle: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  gap: 6,
  minWidth: TOOL,
  height: TOOL,
  padding: 0,
  borderRadius: 8,
  border: "1px solid transparent",
  background: "none",
  boxShadow: "none",
  color: "var(--graview-ink-muted)",
  font: "inherit",
  fontSize: "0.875rem",
  cursor: "pointer",
  flex: "0 0 auto",
};

/**
 * THE BAR. The app at the left — its mark, its name as the page's heading,
 * the way home — then, on Pages, the place you are on (FR-138), and the
 * tools at the right: the Find a face puts in it, the inbox, a host's
 * buttons, the people and a host's Share, then `tools` (the standing), and
 * last the one menu (f-one-menu-top-right): search, This app (the scene and
 * the pages, FR-137), This workspace and Global. One row of one height on a desk and a phone; on a phone the
 * place is the page's first line, under the bar.
 */
export function AppBar({
  brand,
  name,
  heading = 1,
  home,
  faces,
  places,
  current,
  reach,
  tools,
  chat,
  find = true,
  description,
  findBox,
  onFind,
  scenePlaces,
  skips,
  named = true,
  history = true,
  actions,
  menu,
  appItems = NO_ITEMS,
  hostItems = NO_ITEMS,
  keeping,
  profileHref,
  signature = false,
  person = true,
  scheme,
  share,
  status,
  nav: navGiven,
  placesLabel,
}: {
  readonly brand: Brand | undefined;
  readonly name: string;
  /** Whether the app's mark and name are drawn, the way home: not under a host's own bar that says them. */
  readonly named?: boolean;
  /**
   * Whether the one menu offers History, the app's timeline (Roadmap
   * f-host-opens-history), where the face keeps a playback. Never under a
   * host's own bar that says the app's name: the host offers it there, from
   * its own menu, by `showHistory()`.
   */
  readonly history?: boolean;
  /** The level the app's name is said at: 1 when the page is the app's, `false` when the host's own heading already says it. */
  readonly heading?: 1 | 2 | 3 | 4 | 5 | 6 | false;
  /** The way home, and whether the reader is there. */
  readonly home: { readonly href?: string | undefined; readonly go?: (() => void) | undefined; readonly current: boolean };
  /** The switch between the scene and the pages; none where the face cannot draw the scene. */
  readonly faces?: BarFaces | undefined;
  readonly places: readonly BarPlace[];
  /** The key of the place the reader is on; null at Find, at the problems. */
  readonly current: string | null;
  readonly reach: BarGo;
  /** The standing and the person, after Find. */
  readonly tools: ReactNode;
  /** Chat's button, for a face drawn inside the bar's own tree; otherwise the face puts its own there (`BarFind.chat`). */
  readonly chat?: ReactNode;
  /** Whether a face puts a Find box in the bar. */
  readonly find?: boolean;
  /** The line under the app's name (the brand's `subtitle`): said on the home, and as the name's hover here. */
  readonly description?: string | undefined;
  /** A Find box the bar is handed to draw in its place, for a face drawn inside the bar's own tree; otherwise the face puts its own there. */
  readonly findBox?: ReactNode;
  /** Told where the bar keeps the Find box, for the face under it (`BarFindContext`). */
  readonly onFind?: (find: BarFind | null) => void;
  /**
   * On the scene, what it can show (FR-144): the whole thing and each
   * picture, the one in view, and the way to each (`useScenePlaces`). None,
   * and the scene's bar names no place.
   */
  readonly scenePlaces?: { readonly places: readonly BarPlace[]; readonly current: string | null; readonly reach: BarGo } | undefined;
  /** The ways past the bar (`SkipLinks`), the first stops Tab reaches: the face says where they go. */
  readonly skips?: ReactNode;
  /**
   * THE HOST'S BUTTONS (FR-227): presses drawn on the row before the tools,
   * where the bar has their width over a phone's, and folded into one
   * control that lists them where it does not. None, and nothing is drawn.
   */
  readonly actions?: readonly BarAction[] | undefined;
  /**
   * THE ONE MENU AS THE HOST FILLS IT (Graview HQ feature:f-one-menu-top-right):
   * its mark, its search beyond this app, and its rows for This app, This
   * workspace and Global. None, and the menu holds the framework's own.
   */
  readonly menu?: BarMenu | undefined;
  /** The face's own items for the app's part of the menu: the app's rooms, its conversations, the host's support. */
  readonly appItems?: readonly BarMenuItem[] | undefined;
  /** The face's own rows for the host's part, its last: the host's support chat. They draw the host's part where the host hands none. */
  readonly hostItems?: readonly BarMenuItem[] | undefined;
  /** The ways into the app for the seat that keeps it — the installation, the studio — in This app; each draws nothing for any other seat. */
  readonly keeping?: ReactNode;
  /** Where a person's own record is on the routed face, said under who you are. */
  readonly profileHref?: ((userId: string) => string) | undefined;
  /** A quiet "Built with Graview" at the menu's foot, where the host asks for one. */
  readonly signature?: boolean | undefined;
  /** Whether the menu says who you are and offers the seats (Global): where a provider is. */
  readonly person?: boolean | undefined;
  /** THE SCHEME, CHOSEN IN THE APP MENU (Roadmap f-scheme-choice-mount); none, and the menu offers none. */
  readonly scheme?: BarScheme | undefined;
  /** A HOST'S SHARE, after the people (Roadmap f-app-bar-calm); none, and nothing is drawn. */
  readonly share?: BarShare | undefined;
  /** A HOST'S STATUS beside its tools (Roadmap f-bar-status-item); none, and nothing is drawn. */
  readonly status?: BarStatus | undefined;
  /**
   * HOW THE NAV IS DRAWN (Graview HQ feature:f-nav-styles-declared): the
   * declaration's `pages.nav`, read from the provider's arrangement when
   * not handed. The bar, a pill that ends before the one menu, or a side
   * nav listing the app's views; every style the pill on a phone.
   */
  readonly nav?: Nav | undefined;
  /** What the places are called to a reader: "The app’s places" unless told (a host's own page names its tabs). */
  readonly placesLabel?: string | undefined;
}) {
  const bar = useRef<HTMLElement>(null);
  const graview = useGraviewIfAny();
  const Here = useBarParts().app?.Here;
  // Anybody else here, by the provider's presence (FR-155); none where no provider is.
  const company = graview?.who.size;
  // One nav for as long as the declaration says the same of it: what reads it (the face's Find, the inbox) is told again only when it changes.
  const declaredNav: unknown = graview?.views.arrangement?.()?.nav;
  const navWords = JSON.stringify(declaredNav ?? null);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const nav = useMemo(() => navGiven ?? navOf({ nav: declaredNav }), [navGiven, navWords]);
  // Whether a face will offer Chat here, as `talkOffered` judges it: its room is kept while the face is fetched.
  const chatStore = graview?.store;
  const awaitsChat = Boolean(chatStore && !chatStore.readOnly && !nav.omit.has("talk") && Object.keys(roomsOn(chatStore) ?? {}).length > 0);
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [own, setOwn] = useState<HTMLElement | null>(null);
  const [chatAt, setChatAt] = useState<HTMLElement | null>(null);
  const [compact, setCompact] = useState(false);
  // How Find draws what it finds: a sheet as wide as the bar below `BAR_FIND_FOLDS`, the wide strip and its panel above.
  const [narrow, setNarrow] = useState(false);
  /*
   * THE SEARCH BOX STANDS IN THE BAR, JUST LEFT OF THE PERSON'S INDICATOR
   * (Graview HQ feature:f-search-box-beside-the-indicator): a box where the
   * bar has room for one, and below `BAR_FIND_FOLDS` a magnifier a tool's
   * size that opens the box over the row — as Search in the one menu, ⌘K
   * and `/` do — put away again as the keyboard leaves it with nothing
   * typed. It stands with the indicator, never among the app's places: at
   * the end of a full bar, outside a pill with the indicator, and beside a
   * side nav on its own.
   */
  const folded = narrow;
  const [finding, setFinding] = useState(false);
  /*
   * THE BAR DRAWS A SEARCH ONLY WHERE A FACE PUTS ONE: its room is kept,
   * unseen, until the face's box is in it, so nothing moves as it comes; a
   * face whose shell placed Find itself, or goes without, says so (`none`).
   */
  const [none, setNone] = useState(false);
  const finds = find && !none;
  // Opened over the row only where the box is folded: wide again, the box stands on its own.
  useEffect(() => {
    if (!narrow) {
      setFinding(false);
      return;
    }
    // Folded while the keyboard is in the box (a window narrowed, a tablet turned): it stays, opened over the row. The rule that folds it leaves a box in use drawn (`:focus-within`): undrawn for one frame, it would lose the keyboard mid-word.
    const active = document.activeElement;
    if (active instanceof Node && findAt.current?.contains(active)) setFinding(true);
  }, [narrow]);
  // The one menu's control, the mark: what a pane opened from the menu hangs from, and where Find gives the keyboard back.
  const [menuOpener, setMenuOpener] = useState<HTMLElement | null>(null);
  // Which places stand on the row, by their place in the list ("0,1,2"); null, the one control (FR-145).
  const [standing, setStanding] = useState<string | null>(null);
  // The places on the face drawn: the routed face's, or the scene's (FR-144) — a scene with no pages to switch to has its places too.
  const onPages = faces ? faces.pages.current : !scenePlaces;
  /*
   * A PLACE KEPT OFF THE LISTS (`hidden`) IS OFFERED NOWHERE (Roadmap
   * f-hidden-view-leaves-the-bar): hidden from the place menu while it is
   * the one open, it leaves the row and the drop-down at once, and the one
   * control names it only as where you are.
   */
  // A side nav is the routed face's: the scene's own places keep their one control.
  const side = nav.style === "side" && onPages;
  // Left out where the app says so (`pages.nav.omit`); a side nav is its places, and never leaves them out (`navOf`).
  const from = nav.omit.has("places") ? undefined : onPages ? { places, current, reach } : scenePlaces;
  /* EVERY NAV LISTS THE APP'S VIEWS IN THE ORDER THE APP SAYS THEM (`appViews`): the row, More, the one control, the rail and a phone's sheet alike. */
  const app = graview?.app;
  const views = onPages && app ? appViews(app as never) : null;
  const offered = from && (views ? navPlaces(offeredPlaces(from.places), views) : offeredPlaces(from.places));
  const shown = from && offered && { ...from, places: offered, here: from.places.find((place) => place.key === from.current)?.label };
  const list = shown && shown.places.length > 0 ? shown : null;
  const currentAt = list ? list.places.findIndex((place) => place.key === list.current) : -1;
  // Which places may stand, as one word for the weighing to depend on ("110010…").
  const ranks = list ? list.places.map((place) => (place.primary === false ? "0" : "1")).join("") : "";
  const weigh = useCallback(() => {
    const element = bar.current;
    if (!element) return;
    const stand = standsIn(element, currentAt, ranks);
    if (stand !== undefined) setStanding(stand);
  }, [currentAt, ranks]);
  useLayoutEffect(() => {
    const element = bar.current;
    if (!element) return;
    const read = () => {
      const width = element.getBoundingClientRect().width;
      setCompact(width < BAR_PHONE);
      setNarrow(width < BAR_FIND_FOLDS);
      // What hangs from the bar as wide as it (a phone's Find sheet) is told the bar's width, not the screen's.
      element.style.setProperty("--graview-bar-width", `${Math.round(width)}px`);
      pillEnds(element);
      weigh();
    };
    read();
    // The brand's face, once it has come, is wider or narrower than the one the row was first weighed in.
    const fonts = typeof document === "undefined" ? undefined : document.fonts;
    void fonts?.ready.then(weigh);
    fonts?.addEventListener?.("loadingdone", weigh);
    if (typeof ResizeObserver === "undefined") return () => fonts?.removeEventListener?.("loadingdone", weigh);
    const watch = new ResizeObserver(read);
    watch.observe(element);
    // What stands beside the places — the tools, a count on the standing — changes their room without changing the bar's width.
    for (const tool of element.querySelectorAll(".graview-bar-tools > *")) watch.observe(tool);
    // And a tool that comes later — who else is here, a host's buttons — is watched from when it does.
    const tools = element.querySelector(".graview-bar-tools");
    const arrivals = typeof MutationObserver === "undefined" || !tools ? null : new MutationObserver(() => {
      for (const tool of tools.children) watch.observe(tool);
    });
    arrivals?.observe(tools!, { childList: true });
    return () => {
      arrivals?.disconnect();
      watch.disconnect();
      fonts?.removeEventListener?.("loadingdone", weigh);
    };
  }, [weigh]);
  const findAt = useRef<HTMLDivElement>(null);
  const leftBehind = useCallback(() => {
    if (!findAt.current?.contains(document.activeElement)) setFinding(false);
  }, []);
  const told = useRef(onFind);
  told.current = onFind;
  const barFind = useMemo<BarFind | null>(
    () => (find && slot ? { slot, compact: narrow, own, chat: chatAt, opener: menuOpener, none: setNone, left: leftBehind, ...(nav.omit.size > 0 ? { omit: nav.omit } : {}) } : null),
    [find, slot, narrow, own, chatAt, menuOpener, nav.omit, leftBehind],
  );
  useLayoutEffect(() => void told.current?.(barFind), [barFind]);
  useLayoutEffect(() => () => told.current?.(null), []);
  /*
   * WHERE THE KEYBOARD GOES BACK TO, Escape pressed in an empty box: the
   * control it came from (the magnifier, a field, a link), else the mark.
   */
  const cameFrom = useRef<HTMLElement | null>(null);
  // Whether the box is being given the keyboard by `openFind`, which has said already where it came from.
  const opening = useRef(false);
  const narrowNow = useRef(narrow);
  narrowNow.current = narrow;
  const openFind = useCallback((from?: HTMLElement | null) => {
    const active = typeof document === "undefined" ? null : document.activeElement;
    const inBox = active instanceof Node && Boolean(findAt.current?.contains(active));
    if (!inBox) {
      cameFrom.current = from ?? (active instanceof HTMLElement && active !== document.body ? active : null);
      opening.current = true;
    }
    if (narrowNow.current) setFinding(true);
    /*
     * Shown and given the keyboard at once, not a frame later: chosen from the
     * menu, the menu has just given the keyboard back to its control, and a
     * box drawn a frame later left it there.
     */
    const box = slot?.querySelector<HTMLInputElement>("input");
    if (narrowNow.current) slot?.closest<HTMLElement>("[data-graview-app-bar]")?.setAttribute("data-finding", "");
    box?.focus({ preventScroll: true });
    if (box && document.activeElement === box) return;
    requestAnimationFrame(() => slot?.querySelector<HTMLInputElement>("input")?.focus());
  }, [slot]);
  /*
   * Put away by Escape, the box gives the keyboard back to where it came
   * from — the magnifier, a field — or else to the mark, never to the
   * page's body. A control in the one menu, put away by now, is the mark.
   */
  const opener = useRef<HTMLElement | null>(null);
  opener.current = menuOpener;
  const escaping = useRef(false);
  const giveBack = useCallback(() => {
    const back = cameFrom.current;
    cameFrom.current = null;
    requestAnimationFrame(() => {
      const shown = back && back.isConnected && (back.checkVisibility?.() ?? true) && !back.closest('[data-testid="app-menu"], [hidden]');
      (shown ? back : opener.current)?.focus();
    });
  }, []);
  const putAway = useCallback(() => {
    setFinding(false);
    if (!escaping.current) return;
    escaping.current = false;
    giveBack();
  }, [giveBack]);
  /* A press away from Find while it is open over the row puts it away, its words with it, as any pane of the bar's is. */
  useEffect(() => {
    if (!finding) return;
    const away = (event: Event) => {
      const target = event.target instanceof Element ? event.target : null;
      // Anywhere but the box and what it opened: the bar's own ground beside it too.
      if (!target || target.closest(".graview-bar-find, [data-graview-popover]")) return;
      const box = slot?.querySelector<HTMLInputElement>("input");
      if (box && document.activeElement === box) box.blur();
      setFinding(false);
    };
    document.addEventListener("pointerdown", away, true);
    return () => document.removeEventListener("pointerdown", away, true);
  }, [finding, slot]);
  // Search in the one menu: the box, opened over the row where it is folded.
  const menuFind = useCallback(() => openFind(), [openFind]);
  /* Asked for from elsewhere — ⌘K or `/` while the box is put away (find.tsx) — it opens over the row. */
  useEffect(() => {
    const element = bar.current;
    if (!element) return;
    const asked = () => openFind();
    element.addEventListener(OPEN_FIND_EVENT, asked);
    return () => element.removeEventListener(OPEN_FIND_EVENT, asked);
  }, [openFind]);
  /*
   * HEARD ON THE ELEMENT ITSELF, not through React: the face's box is a
   * portal from the face drawn under the bar, so its keys and its blur
   * bubble through the face's tree and never reach a handler written here.
   * Escape empties the box first (the box's own handler); pressed again in
   * an empty box, it gives the keyboard back — and, folded
   * (`BAR_FIND_FOLDS`), puts the box away, as the keyboard leaving it with
   * nothing typed does.
   */
  useEffect(() => {
    const at = findAt.current;
    if (!at) return;
    const typed = () => Boolean(at.querySelector<HTMLInputElement>("input")?.value);
    // Whether the box held words as Escape was pressed: then the key empties it, and goes no further.
    let held = false;
    // Each time the keyboard comes into the box from outside it: from a control, or from nowhere (a press on the box), unless `openFind` said.
    const came = (event: FocusEvent) => {
      const from = event.relatedTarget;
      if (from instanceof Node && at.contains(from)) return;
      if (opening.current) opening.current = false;
      else cameFrom.current = from instanceof HTMLElement ? from : null;
    };
    const left = (event: FocusEvent) => {
      if (!folded) return;
      const next = event.relatedTarget;
      if (next instanceof Node && at.contains(next)) return;
      if (!typed()) putAway();
    };
    const marked = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape") return;
      held = typed();
      if (!held) escaping.current = true;
    };
    const escaped = (event: globalThis.KeyboardEvent) => {
      if (event.key !== "Escape" || held) return;
      // Weighed once the face's own handler (React's, at its root, after this one) has had the key.
      queueMicrotask(() => {
        if (folded) putAway();
        else {
          escaping.current = false;
          giveBack();
        }
      });
    };
    at.addEventListener("focusin", came);
    at.addEventListener("focusout", left);
    at.addEventListener("keydown", marked, true);
    at.addEventListener("keydown", escaped);
    return () => {
      at.removeEventListener("focusin", came);
      at.removeEventListener("focusout", left);
      at.removeEventListener("keydown", marked, true);
      at.removeEventListener("keydown", escaped);
    };
  }, [folded, putAway, giveBack]);
  const Heading = heading === false ? "span" : (`h${heading}` as const);
  const Home = (home.href !== undefined ? "a" : "button") as "a";
  const press = (go: (() => void) | undefined) => (event: MouseEvent) => {
    if (!go || !plain(event)) return;
    event.preventDefault();
    go();
  };
  // The place control: in the bar on a desk, as the page's first line on a phone; the places themselves on the row when they fit (FR-145).
  const scene = !onPages;
  /*
   * ON A PLACE KEPT OFF THE LISTS, THE ONE CONTROL, at every width: it says
   * where you are ("People"), and the row of places it is not among would
   * say nowhere. Saying where you are is not offering it.
   */
  const drawnAs = navDrawnAs(nav, compact);
  // A side nav's places are its rail on a desk, and one control in the pill on a phone, its list a sheet: none stand on the row.
  const stands = list && !compact && !side && standing !== null && !(currentAt < 0 && list.here) ? standing.split(",").map(Number).filter((at) => at < list.places.length) : null;
  const placeControl = list && !side ? <Places places={list.places} current={list.current} here={list.here} reach={list.reach} scene={scene} stands={stands} label={placesLabel} /> : null;
  const rail = list && side && !compact ? list : null;
  // On a phone every style is the pill (`navDrawnAs`): the place you are on stands in it after the app's name, its list a sheet.
  const sheet = list && compact ? <Places places={list.places} current={list.current} here={list.here} reach={list.reach} scene={scene} stands={null} label={placesLabel} sheet /> : null;
  const said = list ? list.places.map((place) => place.label).join("\n") : "";
  // What the row holds changed — the name, the places, the face, the brand — so the places and the words may fit now, or no longer.
  useLayoutEffect(weigh, [weigh, name, brand, said, list?.current, onPages, compact, folded, find]);
  // The pill ends before the menu's control wherever the row changes under it.
  useLayoutEffect(() => {
    if (bar.current) pillEnds(bar.current);
  }, [drawnAs, said, compact, folded]);
  useSideNavRoom(bar, rail !== null);
  // History is This app's wherever the face keeps a playback (Roadmap f-host-opens-history), unless the declaration switches it off.
  const offersHistory = useHistoryOffered() && history && named;
  /*
   * THE MENU'S SEARCH IS THIS APP'S FIND (Graview HQ feature:f-one-menu-top-right):
   * what is typed at the menu's top is handed to the bar's own Find box —
   * opened over the row where it is the magnifier — with the keyboard, so
   * there is one search and its answers are the ones Find gives.
   */
  const findWith = useCallback(
    (words: string) => {
      const box = slot?.querySelector<HTMLInputElement>("input");
      if (!box) return;
      if (folded) setFinding(true);
      requestAnimationFrame(() => {
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
        set?.call(box, words);
        box.dispatchEvent(new Event("input", { bubbles: true }));
        box.focus();
        box.setSelectionRange?.(words.length, words.length);
      });
    },
    [slot, folded],
  );
  return (
    <>
      <header
        ref={bar}
        className="graview-bar"
        data-testid="app-bar"
        data-graview-app-bar=""
        data-nav={nav.style}
        data-nav-drawn={drawnAs}
        {...(finding && folded ? { "data-finding": "" } : {})}
      >
        <style>{BAR_CSS}</style>
        {skips}
        <div className="graview-bar-row">
          {named ? <div className="graview-bar-app">
            <Heading className="graview-bar-name">
              {/* A link where home has an address; a press where the embed keeps its places in memory. */}
              <Home
                {...(home.href !== undefined ? { href: home.href, onClick: press(home.go) } : { type: "button" as const, onClick: home.go })}
                data-testid="app-home"
                {...(home.current ? { "aria-current": "page" as const } : {})}
                title={description ? `${name} — ${description}` : `${name} — home`}
                className="graview-bar-home"
              >
                <AppMark brand={brand} size={20} />
                <span className="graview-bar-app-name" data-testid="app-name">
                  {name}
                </span>
              </Home>
            </Heading>
          </div> : null}
          {/* On a phone: the place you are on, in the pill, every place a sheet from it. */}
          {/* The place gives its room before the app's name does, down to its first ten letters (`--graview-place-least`). */}
          {sheet ? <div className="graview-bar-views" style={{ ["--graview-place-least" as string]: `${Math.min([...(list?.here ?? "Places")].length, 10)}ch` }}>{sheet}</div> : null}
          {/* A side nav on a desk: the app's views down the page's left, under the bar. */}
          {rail ? <SideNav places={rail.places} current={rail.current} reach={rail.reach} /> : null}
          <div className="graview-bar-mid" {...(stands ? { "data-places": "standing" } : !compact && placeControl ? { "data-place": "" } : {})}>
            {compact ? null : placeControl}
          </div>
          {/* The places as they would stand, unseen, for the row to be weighed by (FR-145). */}
          {!compact && list && list.places.length > 1 ? (
            <span className="graview-bar-ruler" aria-hidden="true" data-graview-bar-ruler="">
              {list.places.map((place) => (
                <span key={place.key} className="graview-bar-at">
                  {place.label}
                </span>
              ))}
              <span className="graview-bar-at">
                {MORE}
                <Chevron />
              </span>
            </span>
          ) : null}
          {/* The app's name on one line, unseen, for the row to be weighed by as if it stood so (`nameGiven`). */}
          {named ? (
            <span className="graview-bar-ruler" aria-hidden="true">
              <span className="graview-bar-name">{name}</span>
            </span>
          ) : null}
          <div className="graview-bar-tools">
            <TheirChanges />
            {/* Search and the person's indicator, together at the row's end and never among the app's places: outside a pill, beside a side nav. */}
            <div className="graview-bar-end" data-testid="app-bar-end">
            {find ? (
              <>
                {finds ? <FindOpen open={openFind} /> : null}
                <div ref={findAt} className="graview-bar-find" data-testid="app-find" hidden={!finds}>
                  {/* The face's box goes here; the shortcut is said over its end until it is used. */}
                  <div ref={setSlot} className="graview-bar-find-slot">
                    <BarFindContext.Provider value={barFind}>{findBox}</BarFindContext.Provider>
                  </div>
                  {finds ? <FindKeys /> : null}
                </div>
              </>
            ) : null}
            {/*
              * CHAT, on the bar between the search and the indicator (Graview HQ
              * feature:f-chat-beside-the-indicator): the face's own button, put
              * here by the face. Its room is kept until the face's search is in,
              * so nothing moves as the two come.
              */}
            <div ref={setChatAt} className="graview-bar-chat" data-graview-bar-chat="" {...(awaitsChat ? { "data-awaited": "" } : {})}>
              {chat}
            </div>
            {/*
              * THE ONE MENU, at the bar's right end (Graview HQ feature:f-one-menu-as-drawn):
              * the mark opens a card that holds everything the bar does not —
              * Search and Notifications (the face's own tool, drawn into
              * `own`), the host's buttons, its Share and status, who else is
              * here, the standing and the person.
              */}
            <OneMenu
              name={name}
              brand={brand}
              compact={compact}
              faces={faces}
              scheme={scheme}
              history={offersHistory}
              menu={menu}
              appItems={appItems}
              hostItems={hostItems}
              keeping={keeping}
              profileHref={profileHref}
              signature={signature}
              person={person}
              openFind={finds ? menuFind : undefined}
              findWith={finds ? findWith : undefined}
              setOwn={setOwn}
              actions={actions}
              status={status}
              share={share}
              here={
                company && Here && !nav.omit.has("people") ? (
                  <Suspense fallback={null}>
                    <Here scene={!onPages} compact />
                  </Suspense>
                ) : null
              }
              tools={tools}
              onOpener={setMenuOpener}
            />
            </div>
          </div>
        </div>
      </header>
    </>
  );
}

const NO_ITEMS: readonly BarMenuItem[] = [];

/**
 * GOING TO THE OTHER FACE WITHOUT A BUTTON ON THE ROW (Roadmap
 * f-app-bar-calm, f-make-any-page-better). The scene and the pages are rows
 * of the one menu, drawn only while it is open, so a part that must switch
 * faces — Better UI asked in the scene, opened on its page — cannot press
 * them. It dispatches this on the one menu's control
 * (`[data-testid="app-menu-open"]`, which says `data-pages` where the bar
 * holds both faces), with the face as its detail, and the bar goes there as
 * the menu's row would.
 */
export const FACE_EVENT = "graview:go-to-face";

/**
 * FIND, ASKED FOR WHILE ITS BOX IS PUT AWAY (Graview HQ
 * feature:f-one-menu-as-drawn): ⌘K or `/` dispatches this on the app bar
 * (`[data-graview-app-bar]`), and the bar opens the box over its row with
 * the keyboard in it, as Search in the one menu does.
 */
export const OPEN_FIND_EVENT = "graview:open-find";






/**
 * HOW FAR THE ROW RUNS PAST ITS END, in pixels: what stands last on it — a
 * tool, the person — measured against the row's own end inside its padding.
 * Find's end was the measure of the room, and Find stops giving at its
 * least: once the tools after it had more than the row left (the scene's
 * Activity arriving after the places were weighed, an iPad's 1024 px with
 * five places standing), Find's end went past the row with them, the room
 * read as enough, and the person stood off the screen. What runs over is
 * room the places do not have.
 */
function overrun(header: HTMLElement): number {
  const row = header.querySelector<HTMLElement>(".graview-bar-row");
  // The row's own box: the bar's, or the pill's, which ends before the menu's control.
  const box = header.dataset["navDrawn"] === "pill" && row ? row.getBoundingClientRect() : header.getBoundingClientRect();
  if (!row || !(box.width > 0)) return 0;
  const end = box.right - (parseFloat(getComputedStyle(row).paddingRight) || 0);
  let last = end;
  for (const one of row.querySelectorAll<HTMLElement>(":scope > *, .graview-bar-tools > *")) {
    if (one.classList.contains("graview-bar-tools") || one.classList.contains("graview-bar-ruler") || one.classList.contains("graview-bar-said") || one.classList.contains("graview-nav-side") || getComputedStyle(one).position === "absolute") continue;
    const rect = one.getBoundingClientRect();
    if (rect.width > 0) last = Math.max(last, rect.right);
  }
  return Math.max(0, last - end);
}

/**
 * THE ROOM THE APP'S NAME HAS GIVEN, weighed by the name as it would stand
 * on one line: how much narrower the app is drawn now than it would stand
 * so (its mark, its gap, its words unwrapped off the ruler and the 2 px
 * spacer beside them) — the room the name has given to what stands after
 * it. Null when the name is wider on one line than its room (the app's
 * `max-width`, half the row inside its padding), when it is on two lines
 * whatever stands beside it. Weighing by the name as it is drawn would
 * weigh the row by what the weighing did: places standing squeeze the name
 * onto two lines, a name on two lines folds the places, the name is back
 * on one, and the places stand again.
 */
function nameGiven(header: HTMLElement): number | null {
  const app = header.querySelector<HTMLElement>(".graview-bar-app");
  const probe = header.querySelector(".graview-bar-ruler>.graview-bar-name");
  if (!app || !probe) return 0;
  const width = (one: Element | null) => one?.getBoundingClientRect().width ?? 0;
  const one = width(app.firstElementChild) - width(header.querySelector(".graview-bar-app-name")) + width(probe) + 2;
  // Half the row inside its own padding: the bar's even 16 px, or the pill's uneven inset.
  const row = app.parentElement!;
  const padded = getComputedStyle(row);
  const room = (parseFloat(getComputedStyle(app).maxWidth) / 100) * (row.clientWidth - (parseFloat(padded.paddingLeft) || 0) - (parseFloat(padded.paddingRight) || 0)) || Infinity;
  return one > room + 0.5 ? null : Math.max(0, one - width(app));
}

/** A press a page should follow itself: the main button, no key held (a new tab, a new window, a download). */
const plain = (event: MouseEvent): boolean => event.button === 0 && !(event.metaKey || event.ctrlKey || event.shiftKey || event.altKey);

/** Find's shortcut as the keyboard says it: ⌘K on a Mac (and an iPad's keyboard), Ctrl K elsewhere. */
function findKeys(): string {
  const platform = globalThis.navigator?.platform ?? "";
  return /Mac|iPhone|iPad|iPod/.test(platform) ? "⌘K" : "Ctrl K";
}

/** Find's shortcut said over its box's end: `/` where the quick ask holds ⌘K (Roadmap f-quick-ask-framework), else ⌘K. */
function FindKeys() {
  return (
    <span className="graview-bar-find-keys" data-testid="app-find-keys" aria-hidden="true">
      {useFindKeys()}
    </span>
  );
}
const useFindKeys = (): string => (useQuickAskDrawn(useGraviewIfAny()?.aiDesk) ? "/" : findKeys());

/** The magnifier Find folds to on a narrow bar: the same shortcut in its title. */
function FindOpen({ open }: { readonly open: (from: HTMLElement) => void }) {
  const keys = useFindKeys();
  return (
    <button
      type="button"
      className="graview-bar-find-open"
      data-testid="app-find-open"
      aria-label="Find"
      title={`Find (${keys})`}
      aria-keyshortcuts={keys === "/" ? "/" : "/ Meta+K Control+K"}
      onClick={(event) => open(event.currentTarget)}
      style={{ ...toolStyle, display: undefined }}
    >
      <FindMark />
    </button>
  );
}

/** A mark of the bar's, drawn in the ink it stands in, hidden from whoever reads its words. */
function Mark({ size, box = size, children }: { readonly size: number; readonly box?: number; readonly children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox={`0 0 ${box} ${box}`} aria-hidden="true" focusable="false" style={{ flex: "0 0 auto" }}>
      {children}
    </svg>
  );
}

/** The scene's mark: a plot of the city, seen from above at an angle. */
function SceneMark() {
  return (
    <Mark size={14}>
      <path d="M7 1.5 L12.5 4.5 L7 7.5 L1.5 4.5 Z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M1.5 7.5 L7 10.5 L12.5 7.5" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" strokeLinecap="round" />
    </Mark>
  );
}

/** A magnifier: the mark for Find where there is no room for its box. */
function FindMark() {
  return (
    <Mark size={16}>
      <circle cx="7" cy="7" r="4.75" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <path d="M10.5 10.5 L14 14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </Mark>
  );
}

/** The way a menu opens: a chevron drawn, not a glyph a face may draw as a dot. */
function Chevron() {
  return (
    <Mark size={10}>
      <path d="M2 3.5 L5 6.5 L8 3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </Mark>
  );
}


/** A place's mark in the list: the home's house, a kind's plot in its own hue. */
function PlaceMark({ place }: { readonly place: BarPlace }) {
  // The scene's whole thing: the scene's own mark, as on the switch (FR-144).
  if (place.key === WHOLE_KEY) return <SceneMark />;
  if (place.group === "home") {
    return (
      <Mark size={13} box={14}>
        <path d="M2 6.5 L7 2 L12 6.5 V12 H2 Z" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round" />
      </Mark>
    );
  }
  // A kind's plot, as the scene draws it from altitude (the mark FR-117 gave a kind with no drawing); a picture of it wears its outline; how the kinds connect, the ink's.
  const hue = place.kind ? `hsl(${Math.round(hueFor(place.kind))} 55% 52%` : "rgb(128 128 128";
  return (
    <span
      aria-hidden="true"
      style={{
        display: "inline-block",
        width: 12,
        height: 8,
        clipPath: "polygon(50% 0, 100% 50%, 50% 100%, 0 50%)",
        background: place.group === "lists" ? `${hue})` : `linear-gradient(${hue}), ${hue})) center / 6px 4px no-repeat, ${hue} / 0.35)`,
      }}
    />
  );
}

/** The word the places that do not stand on the row fold under (FR-145). */
const MORE = "More";



/**
 * ONE PLACE, AS THE BAR OFFERS IT — in the list, or standing on the row: a
 * link where it has an address, a press where the bar decides; marked
 * `aria-current` where the reader is. Whichever way it is drawn it is
 * `app-place-<key>` and says its path (`data-place-path`), once in the bar.
 */
function PlaceEntry({ place, current, reach, standing, done }: { readonly place: BarPlace; readonly current: string | null; readonly reach: BarGo; readonly standing: boolean; readonly done: () => void }) {
  const at = place.key === current;
  const href = reach.href?.(place.path);
  const Entry = (href !== undefined ? "a" : "button") as "a";
  return (
    <Entry
      className={standing ? "graview-bar-at" : "graview-bar-item"}
      data-testid={`app-place-${place.key}`}
      data-place-path={place.path}
      {...(at ? { "aria-current": "page" as const } : {})}
      {...(href !== undefined ? { href } : { type: "button" as const })}
      onClick={(event: MouseEvent) => {
        done();
        if (!reach.go) return;
        if (href !== undefined && !plain(event)) return;
        event.preventDefault();
        reach.go(place);
      }}
    >
      {/* A host's tab has no mark: a kind's plot says nothing of it. */}
      {standing || place.group === "tabs" ? null : (
        <span className="graview-bar-mark">
          <PlaceMark place={place} />
        </span>
      )}
      {/* Where the reader is, said where a harness and a reader find it whichever way the places are drawn. */}
      {standing && at ? <span data-testid="app-place-current">{place.label}</span> : <span>{place.label}</span>}
    </Entry>
  );
}

/**
 * THE PLACES OF A LIST, ONE COLUMN (Graview HQ feature:f-nav-one-list-of-places):
 * in the order they come, with no heading — a reader is not told which are
 * lists and which are pictures, which is how the app is built and nothing
 * a visitor needs. Each entry says its group (`data-place-group`) for a
 * harness, and nothing a person reads.
 */
function PlaceList({ places, current, reach, done }: { readonly places: readonly BarPlace[]; readonly current: string | null; readonly reach: BarGo; readonly done: () => void }) {
  if (places.length === 0) return null;
  return (
    <ul>
      {places.map((place) => (
        <li key={place.key} data-place-group={place.group}>
          <PlaceEntry place={place} current={current} reach={reach} standing={false} done={done} />
        </li>
      ))}
    </ul>
  );
}

/**
 * THE PLACE YOU ARE ON, AND EVERY OTHER (FR-138): one control, the place's
 * name and a chevron, that opens the app's places — the home first, then
 * every view in the app's order, each with its mark, a long name wrapped
 * rather than cut. Every place is two presses away, and the bar is one row
 * of one height however many there are. On the scene, what is in view and
 * every picture it can show (FR-144).
 *
 * WHERE THEY FIT, THE PLACES THEMSELVES (FR-145): the ones that stand, as
 * words in their order, the one you are on underlined; then "More", which
 * opens the rest, one list as the one control's is — no "More" when
 * every place stands. "More" is `app-places-open` and its list
 * `app-places`, as the one control and its list are, so a place that does
 * not stand is reached by the same two presses either way.
 */
function Places({ places, current, here: named, reach, scene, stands: weighed, label, sheet = false }: { readonly places: readonly BarPlace[]; readonly current: string | null; readonly here?: string | undefined; readonly reach: BarGo; readonly scene: boolean; readonly stands: readonly number[] | null; readonly label?: string | undefined; readonly sheet?: boolean }) {
  const popover = usePopover("places");
  /*
   * THE LIST RENDERS ONCE AS IT OPENS (FR-158). The row is weighed again
   * whenever its room may have changed — a face arriving, a count on the
   * standing, someone else coming in; were that answer taken while the list
   * is open, entries would move between the row and the list under a press
   * already on its way, and the press land on an element no longer in the
   * document. While it is open the places stay as they stood when it opened.
   */
  const held = useRef(weighed);
  if (!popover.open) held.current = weighed;
  const stands = held.current;
  const here = places.find((place) => place.key === current);
  // Where you are, though a place kept off the lists is not among them.
  const said = here?.label ?? named ?? "Places";
  const rest = stands ? places.filter((_, at) => !stands.includes(at)) : places;
  // The place menu (Roadmap f-place-menu-views): each place's Open, and Hide and Delete where the viewer may tidy it.
  const gestures = usePlaceGestures(places, current, scene);
  // What the drop-down's foot lists, Hidden and Recently deleted: the list opens for them when every place stands on the row.
  /*
   * WHETHER THE PLACES' FOOT MAY HAVE ANYTHING TO LIST — a hidden place, a
   * deleted view — so the list opens for it when every place stands; what
   * this viewer may bring back the foot says itself. Read as drawn: what
   * the host lists changes the registry the provider hands down.
   */
  const graview = useGraviewIfAny();
  const TidyFoot = useBarParts().app?.TidyFoot;
  const tidied = graview?.keptViews?.current();
  const tidies = Boolean(tidied && (tidied.removed.length > 0 || graview!.views.places().some((place) => place.hidden) || (tidied.may.declared && (graview!.views.arrangement?.()?.hide?.length ?? 0) > 0)));
  return (
    <nav className={stands ? "graview-bar-places" : "graview-bar-place-at"} aria-label={label ?? (scene ? "What the scene shows" : "The app’s places")} {...(stands ? { "data-testid": "app-places-standing" } : {})} {...gestures}>
      {stands?.map((at) => <PlaceEntry key={places[at]!.key} place={places[at]!} current={current} reach={reach} standing done={() => undefined} />)}
      {rest.length > 0 || tidies ? (
        <>
          <button
            type="button"
            className={stands ? "graview-bar-at" : "graview-bar-place"}
            data-testid="app-places-open"
            {...popover.trigger}
            onClick={popover.toggle}
            aria-label={stands ? `${MORE} — ${rest.length} more ${scene ? "views" : "places"}` : `${said} — ${scene ? "what the scene shows" : "every place"}`}
            title={stands ? rest.map((place) => place.label).join(", ") : said}
          >
            {stands ? (
              MORE
            ) : (
              // In a phone's pill the place gives its room before the app's name does, down to its first ten letters.
              <span className="graview-bar-place-words" data-testid="app-place-current" {...(sheet ? { style: { minWidth: `${Math.min([...said].length, 10)}ch` } } : {})}>
                {said}
              </span>
            )}
            <Chevron />
          </button>
          <div {...popover.pane} data-testid="app-places" hidden={!popover.open} className="graview-bar-list" {...(sheet ? { "data-sheet": "" } : {})} style={POPOVER_STYLE}>
            <PlaceList places={rest} current={current} reach={reach} done={() => popover.setOpen(false)} />
            {tidies && TidyFoot && popover.open ? (
              <Suspense fallback={null}>
                <TidyFoot id={popover.pane.id} scene={scene} reach={reach} done={() => popover.setOpen(false)} />
              </Suspense>
            ) : null}
          </div>
        </>
      ) : null}
    </nav>
  );
}

/**
 * A NAV'S PLACES, IN THE APP'S ORDER (Graview HQ features f-nav-styles-declared,
 * f-nav-one-list-of-places): the home and the jobs it asks, then each of the
 * app's views as `appViews` lists them — in the order `views.items` says
 * them, a kind's list where its item is — and last whatever else the bar
 * offers (Connections). The row, More, the one control, a phone's sheet and
 * the side nav all list them so. A place the bar keeps beside the one
 * before it — a form right after its kind's list, a host's view where
 * `pages.order` puts it — goes with that one. Only what the bar offers
 * this seat: `barPlaces` has judged that.
 */
export function navPlaces(places: readonly BarPlace[], views: readonly AppView[]): readonly BarPlace[] {
  const out: BarPlace[] = [];
  const kept = (place: BarPlace) => place.group === "lists" && place.key.startsWith("place:");
  const take = (place: BarPlace | undefined) => {
    if (!place || out.includes(place)) return;
    out.push(place);
    for (let at = places.indexOf(place) + 1; at < places.length && kept(places[at]!); at++) if (!out.includes(places[at]!)) out.push(places[at]!);
  };
  for (const place of places) if (place.group === "home" || place.key.startsWith("job:")) take(place);
  for (const view of views) {
    if (view.draws === "list") take(places.find((place) => place.key === `kind:${ofKinds(view)[0] ?? ""}`));
    else take(places.find((place) => place.key.startsWith("place:") && place.key.endsWith(`:${view.id}`)));
  }
  for (const place of places) take(place);
  return out;
}

/**
 * THE SIDE NAV ON A DESK (Graview HQ feature:f-nav-styles-declared): a rail
 * at the page's left, under the bar, that lists every place the bar would
 * offer — the home, then the app's views in their order — each with its
 * mark, the one you are on marked current. Nothing the one menu holds is
 * here: the rail is where you go, the menu is everything else.
 */
function SideNav({ places, current, reach }: { readonly places: readonly BarPlace[]; readonly current: string | null; readonly reach: BarGo }) {
  const gestures = usePlaceGestures(places, current, false);
  const id = useId();
  const home = places.filter((place) => place.group === "home");
  const rest = places.filter((place) => place.group !== "home");
  const entry = (place: BarPlace) => (
    <li key={place.key}>
      <PlaceEntry place={place} current={current} reach={reach} standing={false} done={() => undefined} />
    </li>
  );
  return (
    <nav className="graview-nav-side" data-graview-nav-side="" data-testid="app-nav-side" aria-label="The app’s views" {...gestures}>
      <ul>{home.map(entry)}</ul>
      {rest.length > 0 ? (
        <>
          <p id={`${id}-views`}>Views</p>
          <ul aria-labelledby={`${id}-views`}>{rest.map(entry)}</ul>
        </>
      ) : null}
    </nav>
  );
}

/**
 * THE PILL ENDS BEFORE THE ONE MENU'S CONTROL: the row is the pill, and the
 * control stands outside it at the bar's right end, so the pill keeps
 * clear of it by the control's width and a gap either side
 * (`--graview-nav-pill-end`).
 */
function pillEnds(header: HTMLElement): void {
  // Opened over the row, the search is as wide as the bar: the pill keeps the end it had.
  if (header.getAttribute("data-nav-drawn") !== "pill" || header.hasAttribute("data-finding")) return;
  const menu = header.querySelector<HTMLElement>(".graview-bar-end");
  const wide = menu?.getBoundingClientRect().width ?? 0;
  const inset = header.getBoundingClientRect().width < BAR_PHONE ? PILL_INSET_PHONE : PILL_INSET;
  header.style.setProperty("--graview-nav-pill-end", `${Math.round(wide > 0 ? wide + 2 * inset : inset)}px`);
}

/**
 * THE ROOM THE RAIL TAKES. The rail hangs from the bar down to the foot of
 * the window, or of the box the face is held to; the one face's page keeps
 * clear of it (`--graview-nav-side`, read by the page and its level
 * control), said where the face is — the box, or the document.
 */
function useSideNavRoom(bar: { readonly current: HTMLElement | null }, drawn: boolean): void {
  useLayoutEffect(() => {
    const header = bar.current;
    const rail = header?.querySelector<HTMLElement>("[data-graview-nav-side]");
    if (!drawn || !header || !rail) return;
    // The face's own root: the box it is held to, the embed it is drawn in, or — a face that owns the page — the document. Never a host's page around an embed.
    const root = header.closest<HTMLElement>("[data-graview-one-face-box]") ?? header.closest<HTMLElement>("[data-graview-embed]") ?? header.ownerDocument.documentElement;
    const tall = () => {
      const foot = root.hasAttribute("data-graview-one-face-box") ? root.getBoundingClientRect().bottom : window.innerHeight;
      header.style.setProperty("--graview-nav-side-height", `${Math.max(0, Math.round(foot - header.getBoundingClientRect().bottom))}px`);
    };
    tall();
    root.style.setProperty("--graview-nav-side", `${Math.round(rail.getBoundingClientRect().width)}px`);
    root.setAttribute("data-graview-nav-side", "");
    window.addEventListener("resize", tall);
    window.addEventListener("scroll", tall, { passive: true });
    return () => {
      window.removeEventListener("resize", tall);
      window.removeEventListener("scroll", tall);
      root.style.removeProperty("--graview-nav-side");
      root.removeAttribute("data-graview-nav-side");
      header.style.removeProperty("--graview-nav-side-height");
    };
  }, [bar, drawn]);
}

/**
 * THE PLACE MENU'S GESTURES (Roadmap f-place-menu-views), heard once on the
 * places: a right-click, Shift+F10 or the menu key, or a finger resting on a
 * place opens its menu, as on Pages; Shift held keeps the browser's own.
 * Only the gesture is heard here — a place by its path, or the one control,
 * which is the place you are on; which place, whether a finger rested, and
 * the menu itself (`placeGesture`) are fetched with the bar's panes on the
 * first.
 */
function usePlaceGestures(places: readonly BarPlace[], current: string | null, scene: boolean) {
  const setMenuAt = useGraviewIfAny()?.setMenuAt;
  const panes = useBarParts().app?.panes;
  const heard = (event: MouseEvent | KeyboardEvent | PointerEvent) => {
    const element = (event.target as Element).closest?.<HTMLElement>("[data-place-path],[data-testid=app-places-open]");
    if (!element || !setMenuAt || !panes) return;
    // A finger resting is only a finger until it has rested: when it lifted, for `placeGesture` to tell.
    const lifted = { at: 0 };
    if (event.type === "pointerdown") document.addEventListener("pointerup", () => (lifted.at ||= Date.now()), { once: true });
    else event.preventDefault();
    const native = event.nativeEvent;
    void panes?.load().then((here) => here.placeGesture(native, element, places, current, scene, setMenuAt, lifted), String);
  };
  return {
    onContextMenu: (event: MouseEvent) => event.shiftKey || heard(event),
    onKeyDown: (event: KeyboardEvent) => (event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey)) && heard(event),
    onPointerDown: (event: PointerEvent) => event.pointerType !== "mouse" && event.isPrimary && heard(event),
  };
}

/**
 * WHICH PLACES STAND ON THE ROW, WEIGHED FROM THE ROW AS DRAWN (FR-145):
 * the places' widths read off the ruler (each at its weight as the place
 * you are on, so marking one never moves the others), and the room from
 * where the places begin to the search and the one menu's mark at the row's
 * end. The same answer whichever way the places are drawn, so the row
 * never flips between the two at one width. The places begin where they
 * would with the app's name on one line (`nameGiven`), so they stand only
 * where they leave it there, and the name they would squeeze onto two lines
 * never folds them back. Not weighed while Find is open over the row, the
 * places put away (`undefined`); none on a phone's bar, when the app's name
 * is wider on one line than its room, or where nothing is laid out (null).
 */
function standsIn(header: HTMLElement, current: number, ranks: string): string | null | undefined {
  const ruler = header.querySelector<HTMLElement>("[data-graview-bar-ruler]");
  const mid = header.querySelector<HTMLElement>(".graview-bar-mid");
  if (!ruler || !mid) return null;
  if (header.hasAttribute("data-finding")) return undefined;
  if (header.getBoundingClientRect().width < BAR_PHONE) return null;
  const given = nameGiven(header);
  if (given === null) return null;
  const widths = [...ruler.children].map((one) => one.getBoundingClientRect().width);
  const more = widths.pop() ?? 0;
  const from = mid.getBoundingClientRect().left + given;
  // To the search and the one menu's mark, which keep one width together, less the row's gap; with neither, the middle's own room.
  const mark = header.querySelector<HTMLElement>(".graview-bar-end")?.getBoundingClientRect();
  const room = (mark && mark.width > 0 ? mark.left - from - 16 : mid.getBoundingClientRect().width - given) - overrun(header);
  const primary = [...ranks].map((rank) => rank !== "0");
  return placesThatStand({ widths, current, room: Math.floor(room), more, primary })?.join(",") ?? null;
}
