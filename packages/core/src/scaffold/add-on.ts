/*
 * AN ADD-ON (Graview HQ feature:f-software-factory-starter-devkit): a piece
 * of a starter taken when it is needed, not shipped up front. A starter is a
 * graview-template kept trim; each add-on is the part of a declaration it
 * brings — whole kinds, fields and relations on the starter's kinds, acts,
 * rules and list settings — and, beside it, the skill an assistant reads
 * once it is taken. Taking one merges that part into the project's document
 * and changes nothing already there: an entry the document already has is
 * left alone when it is the same, and refused when it differs.
 *
 * This module writes nothing and compiles nothing. It reads an add-on and
 * merges it into a document; the command (`graview add-on`) judges the
 * result with the compiler and the checker before it writes a byte.
 */

export const ADD_ON_FORMAT = "graview-add-on";
export const ADD_ON_FORMAT_VERSION = 1;

/** What an add-on may bring into a document: nothing else is merged. */
export const ADD_ON_SECTIONS = ["kinds", "acts", "rules", "pages", "views", "brand"] as const;

/** The maps on a kind an add-on may add entries to, when the kind is already there. */
const KIND_MAPS = ["fields", "edges", "computed"] as const;

type Json = Record<string, unknown>;

export interface AddOn {
  readonly format: typeof ADD_ON_FORMAT;
  readonly formatVersion: typeof ADD_ON_FORMAT_VERSION;
  /** Its name, as `graview add-on <id>` takes it. */
  readonly id: string;
  /** The starter it is part of: a template id. */
  readonly starter: string;
  readonly title: string;
  readonly pitch: string;
  /** The add-ons it needs taken first, by id. */
  readonly requires?: readonly string[];
  /** The part of a declaration it brings. */
  readonly document: Json;
  /** The skill written into the project when it is taken: its directory under `.claude/skills/` and `.agents/skills/`. */
  readonly skill?: string;
  /**
   * What the starter's own views read once it is taken, by view name: the
   * kinds and edges it brings, added to `reads` in the project's
   * `views/<name>.manifest.json` where that view is there. A view is handed
   * only what its manifest reads, so this is how a view the starter came
   * with draws an add-on's records once, and only once, they exist.
   */
  readonly views?: Readonly<Record<string, { readonly reads?: { readonly kinds?: readonly string[]; readonly edges?: readonly string[] } }>>;
}

const isObject = (value: unknown): value is Json => typeof value === "object" && value !== null && !Array.isArray(value);
const KEBAB = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

/** Parse an add-on, or say each thing wrong with it. */
export function readAddOn(raw: unknown): { readonly ok: true; readonly addOn: AddOn } | { readonly ok: false; readonly problems: readonly string[] } {
  if (!isObject(raw)) return { ok: false, problems: ["an add-on is a JSON object"] };
  const problems: string[] = [];
  if (raw["format"] !== ADD_ON_FORMAT) problems.push(`format is "${ADD_ON_FORMAT}"`);
  if (raw["formatVersion"] !== ADD_ON_FORMAT_VERSION) problems.push(`formatVersion is ${ADD_ON_FORMAT_VERSION}`);
  for (const key of ["id", "starter"] as const) {
    if (typeof raw[key] !== "string" || !KEBAB.test(raw[key])) problems.push(`${key} is lower-case words joined by hyphens`);
  }
  for (const key of ["title", "pitch"] as const) {
    if (typeof raw[key] !== "string" || raw[key].length === 0) problems.push(`${key} is a sentence`);
  }
  const requires = raw["requires"];
  if (requires !== undefined && (!Array.isArray(requires) || requires.some((one) => typeof one !== "string" || !KEBAB.test(one)))) problems.push("requires lists add-on ids");
  if (raw["skill"] !== undefined && (typeof raw["skill"] !== "string" || !KEBAB.test(raw["skill"]))) problems.push("skill is a directory name: lower-case words joined by hyphens");
  const document = raw["document"];
  if (!isObject(document)) problems.push("document is the part of a declaration it brings");
  else {
    for (const key of Object.keys(document)) {
      if (!(ADD_ON_SECTIONS as readonly string[]).includes(key)) problems.push(`document.${key}: an add-on brings only ${ADD_ON_SECTIONS.join(", ")}`);
    }
    const brand = document["brand"];
    if (brand !== undefined && (!isObject(brand) || Object.keys(brand).some((key) => key !== "accents"))) problems.push("document.brand: an add-on brings only the accents of its own kinds");
  }
  const views = raw["views"];
  if (views !== undefined) {
    const list = (value: unknown) => value === undefined || (Array.isArray(value) && value.every((one) => typeof one === "string" && one.length > 0));
    const fine =
      isObject(views) &&
      Object.entries(views).every(([name, view]) => KEBAB.test(name) && isObject(view) && Object.keys(view).every((key) => key === "reads") && (view["reads"] === undefined || (isObject(view["reads"]) && Object.keys(view["reads"]).every((key) => key === "kinds" || key === "edges") && list(view["reads"]["kinds"]) && list(view["reads"]["edges"]))));
    if (!fine) problems.push("views: by view name, the kinds and edges each view reads once it is taken ({ reads: { kinds, edges } })");
  }
  const allowed = new Set(["format", "formatVersion", "id", "starter", "title", "pitch", "requires", "document", "skill", "views"]);
  for (const key of Object.keys(raw)) if (!allowed.has(key)) problems.push(`${key}: an add-on has no such key`);
  return problems.length > 0 ? { ok: false, problems } : { ok: true, addOn: raw as unknown as AddOn };
}

export interface AddOnMerge {
  readonly ok: true;
  /** The document with the add-on in it: a new object; the one handed in is not changed. */
  readonly document: Json;
  /** What it added, said as `kind lease`, `field job-run.through`, `act take-lease` …; empty when the document had all of it already. */
  readonly added: readonly string[];
}

export interface AddOnRefused {
  readonly ok: false;
  readonly problems: readonly string[];
}

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/**
 * WHETHER A DOCUMENT HAS AN ADD-ON ALREADY: every name it brings is there —
 * its kinds, their fields, relations and computed values, its acts and its
 * rules — whatever has been said under them since. An add-on taken and then
 * reworded in the project is still taken.
 */
export function addOnTaken(document: Json, addOn: AddOn): boolean {
  const kinds = (document["kinds"] ?? {}) as Json;
  for (const [kind, spec] of Object.entries((addOn.document["kinds"] ?? {}) as Json)) {
    const there = kinds[kind];
    if (!isObject(there) || !isObject(spec)) return false;
    for (const map of KIND_MAPS) {
      for (const name of Object.keys((spec[map] ?? {}) as Json)) if (!isObject(there[map]) || there[map][name] === undefined) return false;
    }
  }
  for (const section of ["acts", "rules"] as const) {
    const mine = (document[section] ?? {}) as Json;
    for (const name of Object.keys((addOn.document[section] ?? {}) as Json)) if (mine[name] === undefined) return false;
  }
  return true;
}

/**
 * THE ADD-ON MERGED INTO A DOCUMENT. A kind the document lacks comes whole;
 * a kind it has gains the add-on's fields, relations and computed values;
 * acts and rules come by name; a view (`views.items`) comes by id — a
 * kind's list by its kind — and the pages' `hide` and `order` gain what
 * they lack. A name already there with
 * something else under it is refused, never overwritten. An add-on that
 * extends a kind the document lacks (a part of a kind with no `noun`) is
 * refused too: it was made for another starter's document.
 */
export function mergeAddOn(document: Json, addOn: AddOn): AddOnMerge | AddOnRefused {
  const next = JSON.parse(JSON.stringify(document)) as Json;
  const added: string[] = [];
  const problems: string[] = [];
  const part = addOn.document;

  const kinds = (next["kinds"] ??= {}) as Json;
  for (const [kind, spec] of Object.entries((part["kinds"] ?? {}) as Json)) {
    if (!isObject(spec)) continue;
    const there = kinds[kind];
    if (there === undefined) {
      if (spec["noun"] === undefined) {
        problems.push(`kinds.${kind}: ${addOn.id} adds to the "${kind}" kind, which this app does not have (it is made for the ${addOn.starter} starter)`);
        continue;
      }
      kinds[kind] = copy(spec);
      added.push(`kind ${kind}`);
      continue;
    }
    if (!isObject(there)) continue;
    for (const [key, value] of Object.entries(spec)) {
      if ((KIND_MAPS as readonly string[]).includes(key) && isObject(value)) {
        const map = (there[key] ??= {}) as Json;
        for (const [name, entry] of Object.entries(value)) {
          if (map[name] === undefined) {
            map[name] = copy(entry);
            added.push(`${key === "fields" ? "field" : key === "edges" ? "relation" : "computed"} ${kind}.${name}`);
          } else if (!same(map[name], entry)) {
            problems.push(`kinds.${kind}.${key}.${name}: this app already has one, and it is not the one ${addOn.id} brings`);
          }
        }
      } else if (there[key] === undefined) {
        there[key] = copy(value);
        added.push(`${key} of ${kind}`);
      } else if (!same(there[key], value)) {
        problems.push(`kinds.${kind}.${key}: this app already says something else`);
      }
    }
  }

  for (const section of ["acts", "rules"] as const) {
    const brought = (part[section] ?? {}) as Json;
    if (Object.keys(brought).length === 0) continue;
    const map = (next[section] ??= {}) as Json;
    for (const [name, entry] of Object.entries(brought)) {
      if (map[name] === undefined) {
        map[name] = copy(entry);
        added.push(`${section === "acts" ? "act" : "rule"} ${name}`);
      } else if (!same(map[name], entry)) {
        problems.push(`${section}.${name}: this app already has one, and it is not the one ${addOn.id} brings`);
      }
    }
  }

  const pages = part["pages"];
  if (isObject(pages)) {
    const mine = (next["pages"] ??= {}) as Json;
    for (const [key, value] of Object.entries(pages)) {
      if ((key === "hide" || key === "order") && Array.isArray(value)) {
        const list = Array.isArray(mine[key]) ? [...(mine[key] as unknown[])] : [];
        for (const one of value) if (!list.includes(one)) list.push(one);
        if (!same(list, mine[key] ?? [])) added.push(`pages.${key}`);
        mine[key] = list;
      } else if (mine[key] === undefined) {
        mine[key] = copy(value);
        added.push(`pages.${key}`);
      } else if (!same(mine[key], value)) {
        problems.push(`pages.${key}: this app already says something else`);
      }
    }
  }

  /* Its views: a kind's list said once per kind, any other view once per id. */
  const views = isObject(part["views"]) ? part["views"]["items"] : undefined;
  if (Array.isArray(views)) {
    const mine = (next["views"] ??= {}) as Json;
    const items = (Array.isArray(mine["items"]) ? mine["items"] : (mine["items"] = [])) as Json[];
    for (const item of views) {
      if (!isObject(item)) continue;
      const list = item["draws"] === "list";
      const there = items.find((one) => isObject(one) && (list ? one["draws"] === "list" && one["of"] === item["of"] : one["id"] === item["id"]));
      if (there === undefined) {
        if (items.some((one) => isObject(one) && one["id"] === item["id"])) {
          problems.push(`views.items: this app already has a view whose id is "${String(item["id"])}"`);
          continue;
        }
        items.push(copy(item) as Json);
        added.push(list ? `list ${String(item["of"])}` : `view ${String(item["id"])}`);
      } else if (!same(there, item)) {
        problems.push(list ? `views.items: this app already sets the list of ${String(item["of"])} another way` : `views.items: this app already has a view "${String(item["id"])}", and it is not the one ${addOn.id} brings`);
      }
    }
  }

  /* The accents of its own kinds, where the app has not given them one, so a kind it brings reads as its own color. */
  const accents = isObject(part["brand"]) ? part["brand"]["accents"] : undefined;
  if (isObject(accents)) {
    const brand = (next["brand"] ??= {}) as Json;
    const mine = (brand["accents"] ??= {}) as Json;
    for (const [kind, hue] of Object.entries(accents)) {
      if (mine[kind] === undefined) {
        mine[kind] = hue;
        added.push(`accent ${kind}`);
      }
    }
  }

  return problems.length > 0 ? { ok: false, problems } : { ok: true, document: next, added };
}

/**
 * A view's manifest with what an add-on brings it to read: each kind and
 * edge added once, after those it read already. Unchanged (the same object)
 * when it read all of them.
 */
export function widenViewReads(manifest: Json, reads: { readonly kinds?: readonly string[]; readonly edges?: readonly string[] }): Json {
  const had = isObject(manifest["reads"]) ? manifest["reads"] : {};
  const more = (key: "kinds" | "edges") => {
    const before = Array.isArray(had[key]) ? (had[key] as string[]) : [];
    const added = (reads[key] ?? []).filter((one) => !before.includes(one));
    return added.length === 0 ? undefined : [...before, ...added];
  };
  const kinds = more("kinds");
  const edges = more("edges");
  if (!kinds && !edges) return manifest;
  return { ...manifest, reads: { ...had, ...(kinds ? { kinds } : {}), ...(edges ? { edges } : {}) } };
}
