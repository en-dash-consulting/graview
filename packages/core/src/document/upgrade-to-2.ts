/*
 * FORMAT 1 → 2: A KIND'S LISTS AND THE LENSES BECOME ONE LIST OF VIEWS
 * (docs/pages-and-lenses-are-one.md, "The migration").
 *
 * Format 1 said an app's views in two places: a kind's list under
 * `pages.lists.<kind>`, and every picture as a titled lens in `lenses[]`.
 * Format 2 says them once, in order, as `views.items`:
 *
 *   1. Each kind's `pages.lists` entry is its list item, `{ id: <its address
 *      word>, of: kind, draws: "list" }`, its filters, sort and group as its
 *      options, and its export, roles and the view it opens as (by id).
 *   2. Each titled lens is a view, `{ id: <its title as an address word>,
 *      title, of: on ?? the kinds it binds, draws: name, … }`, every other
 *      key carried as it was.
 *   3. A lens that is only a kind's list (a blocks lens of one
 *      `{ "list": "all('<kind>')" }`) is that kind's list item, keeping its
 *      title, and its id stays an alias so its old address still lands. One
 *      lens a kind's list at most: a second that only lists the same kind
 *      is a view of its own, as is every other titled lens. Two lenses that
 *      draw the same picture stay two views: each is a titled place a
 *      person made, and which to keep is theirs to say — the checker's
 *      `view-duplicates-another` names the pair and offers the edit. Each
 *      lens folded into a list is reported (`FoldedView`), so the host and
 *      `editDocument` can say where a titled place went.
 *   4. `pages.scene` and `pages.pages` go (there is no switch on the one
 *      face); a word of `pages.order`, `primary`, `first` or `hide` that
 *      named a lens by its title names its view by id.
 *   5. An untitled lens is bindings the checker holds, and stays in `lenses`.
 *
 * Pure, and a step of history: it reads JSON and returns JSON, and it never
 * changes once released, so it imports nothing but the rule for what a
 * lens stands on (`lens-stands-on.ts`, itself import-free, shared with
 * add-view so an added view and an upgraded one say `of` alike) — not even
 * the lens table, which may grow after it — and a page that reads a
 * compiled app an older build made (`appFrom`) runs it without the schema.
 */

import { kindsALensStandsOn, ofSaid } from "./lens-stands-on.js";

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);

/** An address word, as `placeSlug` made one when format 2 was written. */
const slug = (title: string): string => title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** The kinds a format-1 lens stood on: its `on`, else what its bindings name (`lens-stands-on.ts`, the rule add-view writes `of` by too). */
const kindsOf = (lens: Json, kinds: readonly string[]): readonly string[] => kindsALensStandsOn({ said: lens["on"], draws: lens["name"], bindings: lens["bindings"] }, kinds);

/** The kind whose whole list a blocks lens is and nothing more, or undefined. */
/** What a lens that is only a kind's list may say and still fold into that list with nothing lost. */
const FOLDS = new Set(["name", "title", "on", "options", "export", "hidden", "create", "bindings"]);

function onlyAList(lens: Json, kinds: readonly string[]): string | undefined {
  if (lens["name"] !== "blocks" || lens["hidden"] === true || lens["create"] === false || lens["roles"] !== undefined) return undefined;
  const blocks = isObject(lens["options"]) ? lens["options"]["blocks"] : undefined;
  if (!Array.isArray(blocks) || blocks.length !== 1 || !isObject(blocks[0])) return undefined;
  const block = blocks[0];
  // Drawn as rows, as a kind's list draws them: a list of cards is a picture of its own, and folding it would lose the cards.
  if (Object.keys(block).some((key) => key !== "list" && key !== "as") || typeof block["list"] !== "string" || (block["as"] !== undefined && block["as"] !== "row")) return undefined;
  // Anything else it says — an arrangement, bindings, another option — a kind's list would not keep, so it stays a picture.
  if (Object.keys(lens).some((key) => !FOLDS.has(key)) || Object.keys(lens["options"] as Json).some((key) => key !== "blocks")) return undefined;
  if (lens["bindings"] !== undefined && !(isObject(lens["bindings"]) && Object.keys(lens["bindings"]).length === 0)) return undefined;
  const said = /^\s*all\(\s*['"]([^'"]+)['"]\s*\)\s*$/.exec(block["list"]);
  return said && kinds.includes(said[1]!) ? said[1]! : undefined;
}

/** A titled lens the upgrade folded into a kind's list: its title, the list it is now (by id) and that list's kind. Its old address word is the list's alias. */
export interface FoldedView {
  readonly title: string;
  readonly into: string;
  readonly kind: string;
  /** Whether the list took its title (false where the list already had one). */
  readonly titled: boolean;
  /** Whether its old address still lands, on the list (false where another view already answered it). */
  readonly lands: boolean;
}

/** What a step says it did beside the document it returns. */
export interface UpgradeNotes {
  readonly folded: FoldedView[];
}

export function upgradeToFormat2(document: Json, notes?: UpgradeNotes): Json {
  const doc: Json = structuredClone(document);
  const kindSpecs = isObject(doc["kinds"]) ? doc["kinds"] : {};
  const kinds = Object.keys(kindSpecs);
  const listWord = (kind: string): string => {
    const plural = isObject(kindSpecs[kind]) ? kindSpecs[kind]["plural"] : undefined;
    return slug(typeof plural === "string" ? plural : `${kind}s`) || slug(kind) || kind;
  };
  const pages: Json = isObject(doc["pages"]) ? doc["pages"] : {};
  const lists: Json = isObject(pages["lists"]) ? pages["lists"] : {};
  const hide = new Set(Array.isArray(pages["hide"]) ? (pages["hide"] as unknown[]).filter((one): one is string => typeof one === "string") : []);
  const ids = new Set<string>();
  const fresh = (wanted: string, fallback: string, avoid: ReadonlySet<string> = new Set()): string => {
    const base = wanted || fallback;
    let id = base;
    for (let n = 2; ids.has(id) || avoid.has(id); n += 1) id = `${base}-${n}`;
    ids.add(id);
    return id;
  };
  // A picture keeps its address: a list's id, which is no address, gives way to a lens's title.
  const pictured = new Set((Array.isArray(doc["lenses"]) ? (doc["lenses"] as unknown[]) : []).flatMap((one) => (isObject(one) && typeof one["title"] === "string" && slug(one["title"]) ? [slug(one["title"])] : [])));

  /* A lens that is only a kind's list (3. below) gives that list its address word as its id, so its old address is the list's own. */
  const foldedInto = new Map<string, string>();
  for (const one of Array.isArray(doc["lenses"]) ? (doc["lenses"] as unknown[]) : []) {
    if (!isObject(one) || typeof one["title"] !== "string" || !slug(one["title"])) continue;
    const kind = onlyAList(one, kinds);
    if (kind !== undefined && !hide.has(kind) && !foldedInto.has(kind)) foldedInto.set(kind, slug(one["title"]));
  }
  const pictureWords = (kind: string): ReadonlySet<string> => new Set([...pictured].filter((word) => word !== foldedInto.get(kind)));

  /* 1. Each kind's list it said something of, in the kinds' order: `pages.order` first, then as declared. */
  const order = Array.isArray(pages["order"]) ? (pages["order"] as unknown[]).filter((one): one is string => typeof one === "string" && kinds.includes(one)) : [];
  const listItems = new Map<string, Json>();
  const listItem = (kind: string): Json => {
    let item = listItems.get(kind);
    if (!item) {
      item = { id: fresh(foldedInto.get(kind) ?? listWord(kind), kind, pictureWords(kind)), of: kind, draws: "list" };
      listItems.set(kind, item);
    }
    return item;
  };
  for (const kind of [...new Set([...order, ...kinds])]) {
    const list = lists[kind];
    if (!isObject(list)) continue;
    const item = listItem(kind);
    const options: Json = {};
    for (const key of ["filters", "sort", "group"]) if (list[key] !== undefined) options[key] = list[key];
    if (Object.keys(options).length > 0) item["options"] = options;
    for (const key of ["export", "roles", "opens"]) if (list[key] !== undefined) item[key] = list[key];
    // Whatever else a list said, carried as it was: the checker says what it does not know.
    for (const [key, value] of Object.entries(list)) if (!["filters", "sort", "group", "export", "roles", "opens"].includes(key)) item[key] = value;
  }
  // A list said of a kind the document does not declare: carried as it was, for the checker to name.
  for (const [kind, list] of Object.entries(lists)) {
    if (kinds.includes(kind) || !isObject(list)) continue;
    const item: Json = { id: fresh(slug(kind), "list", pictured), of: kind, draws: "list" };
    const options: Json = {};
    for (const key of ["filters", "sort", "group"]) if (list[key] !== undefined) options[key] = list[key];
    if (Object.keys(options).length > 0) item["options"] = options;
    for (const [key, value] of Object.entries(list)) if (!["filters", "sort", "group"].includes(key)) item[key] = value;
    listItems.set(`\u0000${kind}`, item);
  }

  /* 2. Each titled lens, as a view; 5. an untitled one stays a lens. */
  const lenses = Array.isArray(doc["lenses"]) ? (doc["lenses"] as unknown[]) : [];
  const kept: unknown[] = [];
  const pictures: Json[] = [];
  /** What each lens title said is now: the id of the view that answers to it. */
  const renamed = new Map<string, string>();
  const listFolded = new Set<string>();
  for (const one of lenses) {
    const title = isObject(one) && typeof one["title"] === "string" ? one["title"].trim() : "";
    if (!isObject(one) || title === "") {
      if (isObject(one) && "title" in one) {
        const { title: _blank, ...rest } = one;
        kept.push(rest);
      } else kept.push(one);
      continue;
    }
    const of = kindsOf(one, kinds);
    const list = onlyAList(one, kinds);
    /* 3. Only a kind's list: that kind's list item, keeping its title, its own address an alias — the first such lens of a kind; a second is a view, so no title is lost. */
    if (list !== undefined && !hide.has(list) && !listFolded.has(list)) {
      listFolded.add(list);
      const item = listItem(list);
      const alias = slug(title);
      const titled = item["title"] === undefined || item["title"] === title;
      if (item["title"] === undefined) item["title"] = title;
      const lands = alias === item["id"] || (alias !== "" && !ids.has(alias));
      if (alias && alias !== item["id"] && !ids.has(alias)) {
        ids.add(alias);
        item["aliases"] = [...((item["aliases"] as string[] | undefined) ?? []), alias];
      }
      if (one["export"] === false && item["export"] === undefined) item["export"] = false;
      renamed.set(title.toLowerCase(), item["id"] as string);
      notes?.folded.push({ title, into: item["id"] as string, kind: list, titled, lands });
      continue;
    }
    const { name, title: _title, on: _on, ...rest } = one;
    const id = fresh(slug(title), `view-${pictures.length + 1}`);
    const item: Json = { id, title, ...ofSaid(of), draws: name, ...rest };
    renamed.set(title.toLowerCase(), id);
    if (!renamed.has(slug(title))) renamed.set(slug(title), id);
    pictures.push(item);
  }
  // A view's own title, a lens folded into it, or its address word: the id the arrangement names it by now.
  const idFor = (word: unknown): unknown => {
    if (typeof word !== "string") return word;
    return renamed.get(word.trim().toLowerCase()) ?? word;
  };
  for (const item of listItems.values()) if (item["opens"] !== undefined) item["opens"] = idFor(item["opens"]);

  /* 4. The arrangement names views by id; the switch's words go. */
  const nextPages: Json = { ...pages };
  delete nextPages["lists"];
  delete nextPages["scene"];
  delete nextPages["pages"];
  // Two words that name one view now (a picture folded into another) are said once.
  for (const key of ["order", "primary", "hide"]) if (Array.isArray(nextPages[key])) nextPages[key] = [...new Set((nextPages[key] as unknown[]).map(idFor))];
  if (nextPages["first"] !== undefined) nextPages["first"] = idFor(nextPages["first"]);
  if (Object.keys(nextPages).length > 0) doc["pages"] = nextPages;
  else delete doc["pages"];

  if (kept.length > 0) doc["lenses"] = kept;
  else delete doc["lenses"];
  const items = [...listItems.values(), ...pictures];
  if (items.length > 0) doc["views"] = { ...(isObject(doc["views"]) ? doc["views"] : {}), items };
  return doc;
}

/**
 * A document read in format 2 without the upgrade's dispatcher
 * (`upgrade.ts`): a format-1 document upgraded in memory, anything else as
 * handed. What a page reads a document's views with (`viewsOfDocument`)
 * and builds a compiled app an older build made from (`appFrom`), so
 * neither carries `upgradeDocument` up front.
 */
export const asFormat2 = <D>(document: D): D => (isObject(document) && document["format"] === "graview-document" && document["formatVersion"] === 1 ? ({ ...upgradeToFormat2(document), formatVersion: 2 } as D) : document);
