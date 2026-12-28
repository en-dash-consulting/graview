import type { ArrangementWords } from "./arrangement.js";
import type { EntityBinding } from "./app.js";
import type { KindList } from "./views/types.js";
import { asFormat2 } from "./document/upgrade-to-2.js";

/*
 * AN APP'S VIEWS, ONE LIST (format 2, docs/pages-and-lenses-are-one.md).
 *
 * A kind's list and a declared lens were two things in the declaration —
 * `pages.lists.<kind>` and `lenses[]` with a `title` — and one thing to every
 * face: a view at its own address, standing on its kind's district in the
 * city and coming down to a page. Format 2 says them as one ordered list,
 * `views.items` in a document and `viewItems` on a code declaration:
 *
 *   { "id": "tasks",    "of": "task", "draws": "list", "options": { "group": "done" } }
 *   { "id": "the-week", "title": "The week", "of": "task", "draws": "calendar", "options": { "range": "week" } }
 *   { "id": "glance",   "title": "At a glance", "of": "task", "draws": "blocks", "options": { "blocks": [ … ] } }
 *
 * `id` is the address word: a picture is at `/places/<id>`, and the
 * arrangement (`pages.order`, `primary`, `first`, `hide`) names a view by it.
 * A kind's list keeps the address its kind gives it (`/<plural>`), and its
 * id names it. `draws` is `list`, a lens the framework ships, or
 * `view:<name>` for a host's view. A kind with no list item still has its
 * derived list; only a `hidden: true` list item keeps it off the lists.
 *
 * This module is what every reader reads the list through, so a face, the
 * checker, the describer and the seat cannot read it two ways. It names no
 * checker and no compiler: a page carries it.
 */

/** What a view draws: a kind's list, a lens the framework ships, or a host's view by its manifest name. */
export type ViewDraws = "list" | `view:${string}` | (string & {});

/** The roles a lens binds, per kind (fields) or as whole kinds and edges (entities), as `lenses` say them. */
export type ViewBindings =
  | Readonly<Record<string, Readonly<Record<string, string | { readonly field: string; readonly is: readonly unknown[] }>>>>
  | Readonly<Record<string, EntityBinding>>;

/** One of an app's views: a kind's list, or a picture of one or several kinds. */
export interface ViewItem {
  /** The address word: lower case letters, digits and dashes, one per view in the app. */
  readonly id: string;
  /** What a person calls it. A picture says one; a kind's list is its kind's plural when unsaid. */
  readonly title?: string;
  /** The kind (or kinds) it stands on: a list's kind, a picture's — derived from its bindings where unsaid. */
  readonly of?: string | readonly string[];
  /** `list`, a shipped lens's name, or `view:<name>`. */
  readonly draws: ViewDraws;
  /**
   * What it is drawn with, as data: a lens's options (`SHIPPED_LENSES[name].options`),
   * or a list's `filters`, `sort` and `group`.
   */
  readonly options?: Readonly<Record<string, unknown>>;
  /** A lens's roles, bound to the fields, kinds and relations of the app. */
  readonly bindings?: ViewBindings;
  /** What a picture opens arranged by, in the arrangement grammar. */
  readonly arrangedBy?: ArrangementWords;
  /** Kept off the bar's places, the page list and the home's gallery; still at its address. */
  readonly hidden?: boolean;
  /** False where it offers nobody "Export CSV". On when unsaid, where it lists records. */
  readonly export?: boolean;
  /** False where its page leaves off the forms that begin its kind. */
  readonly create?: boolean;
  /** The roles drawn it, `"visitor"` among them; everybody when unsaid. */
  readonly roles?: readonly string[];
  /** A list's: the view it opens as, by id, drawn under the list's own heading at the list's address. */
  readonly opens?: string;
  /** Other address words that reach it: a lens the format's upgrade folded into this kind's list keeps its old links. */
  readonly aliases?: readonly string[];
}

/** The word `draws` says for a kind's list. */
export const DRAWS_LIST = "list";
/** The prefix `draws` says a host's view by. */
export const DRAWS_VIEW = "view:";

/** The shape an id takes: an address word. */
export const VIEW_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Whether a view is a kind's list. */
export const isListItem = (item: ViewItem): boolean => item.draws === DRAWS_LIST;
/** Whether a view is a host's view (`view:<name>`). */
export const isHostViewItem = (item: ViewItem): boolean => typeof item.draws === "string" && item.draws.startsWith(DRAWS_VIEW);
/** Whether a view is drawn by a lens (shipped or not): neither a list nor a host's view. */
export const isLensItem = (item: ViewItem): boolean => !isListItem(item) && !isHostViewItem(item);

/** The kinds a view says it stands on, as a list; empty where it says none. */
export function ofKinds(item: Pick<ViewItem, "of">): readonly string[] {
  const of: unknown = item.of;
  if (typeof of === "string") return [of];
  return Array.isArray(of) ? of.filter((one): one is string => typeof one === "string") : [];
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** An app's views as it declares them: none where it declares none, and only what reads as a view. */
export function itemsOf(app: { readonly viewItems?: readonly ViewItem[] | undefined } | undefined): readonly ViewItem[] {
  const items: unknown = app?.viewItems;
  return Array.isArray(items) ? items.filter((one): one is ViewItem => isRecord(one) && typeof one["draws"] === "string") : [];
}

/** The list item of a kind, where the app declares one (the first, where it wrongly declares two). */
export function listItemOf(items: readonly ViewItem[] | undefined, kind: string): ViewItem | undefined {
  return (items ?? []).find((item) => isListItem(item) && ofKinds(item)[0] === kind);
}

/**
 * HOW A KIND'S LIST OPENS, read from its list item: its `filters`, `sort`
 * and `group` (its options), whether it offers "Export CSV", the view it
 * opens as and the roles it is drawn for. Undefined where the kind has no
 * list item: it opens as it is derived.
 */
export function kindListOf(items: readonly ViewItem[] | undefined, kind: string): KindList | undefined {
  const item = listItemOf(items, kind);
  if (!item) return undefined;
  const options = isRecord(item.options) ? item.options : {};
  return {
    ...(options["filters"] !== undefined ? { filters: options["filters"] as KindList["filters"] } : {}),
    ...(options["sort"] !== undefined ? { sort: options["sort"] as KindList["sort"] } : {}),
    ...(options["group"] !== undefined ? { group: options["group"] as KindList["group"] } : {}),
    ...(item.export !== undefined ? { export: item.export } : {}),
    ...(item.opens !== undefined ? { opens: item.opens } : {}),
    ...(item.roles !== undefined ? { roles: item.roles } : {}),
  };
}

/** Every kind's list item, by kind: how each list the app declares opens. */
export function kindListsOf(items: readonly ViewItem[] | undefined): Readonly<Record<string, KindList>> {
  const out: Record<string, KindList> = {};
  for (const item of items ?? []) {
    const kind = isListItem(item) ? ofKinds(item)[0] : undefined;
    if (kind !== undefined && !Object.hasOwn(out, kind)) out[kind] = kindListOf(items, kind)!;
  }
  return out;
}

/** The kinds whose list item says `hidden: true`: kept off the lists, as `pages.hide` keeps a kind. */
export function hiddenListKinds(items: readonly ViewItem[] | undefined): readonly string[] {
  return (items ?? []).flatMap((item) => (isListItem(item) && item.hidden === true ? ofKinds(item).slice(0, 1) : []));
}

/** A view named by a word of the arrangement or an address: its id, one of its aliases, or its title. */
export function itemNamed(items: readonly ViewItem[] | undefined, word: string): ViewItem | undefined {
  const said = word.trim();
  const all = items ?? [];
  return all.find((item) => item.id === said) ?? all.find((item) => (item.aliases ?? []).includes(said)) ?? all.find((item) => typeof item.title === "string" && item.title.trim().toLowerCase() === said.toLowerCase());
}

/**
 * THE ARRANGEMENT AS A FACE READS IT, beside the views: a kind's list named
 * by its item's id in `pages.order` or `pages.hide` is that kind, and a list
 * item `hidden: true` keeps its kind off the lists as `pages.hide` does.
 * Every other word is as the declaration says it.
 */
export function arrangedPagesOf<P extends { readonly order?: readonly string[]; readonly hide?: readonly string[] }>(pages: P | undefined, items: readonly ViewItem[] | undefined): P | undefined {
  const lists = (items ?? []).filter(isListItem);
  const hidden = hiddenListKinds(items);
  if (lists.length === 0) return pages;
  const kindOf = (word: string): string => {
    const item = lists.find((one) => one.id === word || (one.aliases ?? []).includes(word));
    return item ? (ofKinds(item)[0] ?? word) : word;
  };
  const order = pages?.order?.map(kindOf);
  const hide = [...new Set([...(pages?.hide ?? []).map(kindOf), ...hidden])];
  const said = pages as { readonly primary?: readonly string[]; readonly first?: string } | undefined;
  const primary = said?.primary?.map(kindOf);
  const first = typeof said?.first === "string" ? kindOf(said.first) : undefined;
  if (!pages && hide.length === 0) return undefined;
  return { ...(pages ?? ({} as P)), ...(order ? { order } : {}), ...(hide.length > 0 ? { hide } : {}), ...(primary ? { primary } : {}), ...(first !== undefined ? { first } : {}) };
}

/** One of the app's views as a nav lists it: a declared item, or a kind's list nobody declared (`derived`). */
export type AppView = ViewItem & { readonly derived?: true };

/**
 * THE APP'S VIEWS, IN THE ORDER THE APP SAYS THEM — the one list a nav (a
 * bar, a pill, a side nav, a phone's sheet) lists what an app shows from,
 * one flat column: a reader is not told which are lists and which are
 * pictures. `views.items` says the order: each view where it is said, a
 * kind's list where its item is. The lists `pages.order` names lead the
 * lists, in its order, where the first list is said (an owner's "Projects
 * comes first" is so in the nav), and a kind's list no item says (`{ id: <its kind>, of, draws: "list", derived: true }`)
 * follows the declared list before it, or leads where none is before it.
 * Every one is here, kept off the lists or not (`hidden`), and drawn for a
 * role or not (`roles`): which a seat is offered is the nav's to judge, as
 * the bar does.
 */
export function appViews(app: { readonly viewItems?: readonly ViewItem[] | undefined; readonly schema: { readonly kinds: readonly string[] }; readonly pages?: { readonly order?: readonly string[] } | undefined }): readonly AppView[] {
  const items = itemsOf(app);
  const kinds = app.schema.kinds;
  const arranged = arrangedPagesOf(app.pages, items)?.order ?? [];
  const listed = [...new Set([...arranged.filter((kind) => kinds.includes(kind)), ...kinds])];
  const lists: AppView[] = listed.map((kind) => listItemOf(items, kind) ?? { id: kind, of: kind, draws: DRAWS_LIST, derived: true });
  const out: AppView[] = [];
  const ordered = new Set(arranged);
  const emit = (list: AppView) => {
    if (!out.includes(list)) out.push(list);
  };
  // A list, and after it the derived ones up to the next a declared item says.
  const listAt = (at: number) => {
    emit(lists[at]!);
    for (let after = at + 1; after < lists.length && lists[after]!.derived; after++) emit(lists[after]!);
  };
  // Derived lists before the first declared one lead; with no declared list at all, every list leads, as before any picture.
  const firstSaid = lists.findIndex((list) => !list.derived);
  lists.slice(0, firstSaid < 0 ? lists.length : firstSaid).forEach(emit);
  // The lists `pages.order` names lead the lists: where the first list is said, they are, in that order.
  const named = lists.filter((list) => ordered.has(ofKinds(list)[0] ?? ""));
  for (const item of items) {
    if (!isListItem(item)) out.push(item);
    else if (lists.includes(item)) {
      named.forEach((list) => listAt(lists.indexOf(list)));
      listAt(lists.indexOf(item));
    }
  }
  lists.forEach(emit);
  return out;
}

/** What a kind's list item calls the list, where it says: its kind's plural otherwise, which the caller knows. */
export function listItemTitle(items: readonly ViewItem[] | undefined, kind: string): string | undefined {
  const title: unknown = listItemOf(items, kind)?.title;
  return typeof title === "string" && title.trim().length > 0 ? title.trim() : undefined;
}

/**
 * The views a document says (`views.items`, format 2), as it says them:
 * none where it says none. A document of an older format is read as it
 * upgrades (in memory, the one handed untouched), so a format-1 document's
 * lists and titled lenses are its views here too and no host needs a
 * reader of its own.
 */
export function viewsOfDocument(document: unknown): readonly Record<string, unknown>[] {
  const read = asFormat2(document);
  const views = typeof read === "object" && read !== null ? (read as { views?: unknown }).views : undefined;
  const items = typeof views === "object" && views !== null && !Array.isArray(views) ? (views as { items?: unknown }).items : undefined;
  return Array.isArray(items) ? items.filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null && !Array.isArray(item)) : [];
}

/** The views a document says that a lens draws: not a kind's list, nor a host's view. */
export function lensViewsOfDocument(document: unknown): readonly Record<string, unknown>[] {
  return viewsOfDocument(document).filter((item) => typeof item["draws"] === "string" && item["draws"] !== DRAWS_LIST && !item["draws"].startsWith(DRAWS_VIEW));
}
