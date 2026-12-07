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
export const ADD_ON_SECTIONS = ["kinds", "acts", "rules", "pages"] as const;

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
  }
  const allowed = new Set(["format", "formatVersion", "id", "starter", "title", "pitch", "requires", "document", "skill"]);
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

/**
 * THE ADD-ON MERGED INTO A DOCUMENT. A kind the document lacks comes whole;
 * a kind it has gains the add-on's fields, relations and computed values;
 * acts and rules come by name; a list setting comes by kind, and the pages'
 * `hide` and `order` gain what they lack. A name already there with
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
      kinds[kind] = spec;
      added.push(`kind ${kind}`);
      continue;
    }
    if (!isObject(there)) continue;
    for (const [key, value] of Object.entries(spec)) {
      if ((KIND_MAPS as readonly string[]).includes(key) && isObject(value)) {
        const map = (there[key] ??= {}) as Json;
        for (const [name, entry] of Object.entries(value)) {
          if (map[name] === undefined) {
            map[name] = entry;
            added.push(`${key === "fields" ? "field" : key === "edges" ? "relation" : "computed"} ${kind}.${name}`);
          } else if (!same(map[name], entry)) {
            problems.push(`kinds.${kind}.${key}.${name}: this app already has one, and it is not the one ${addOn.id} brings`);
          }
        }
      } else if (there[key] === undefined) {
        there[key] = value;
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
        map[name] = entry;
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
      if (key === "lists" && isObject(value)) {
        const lists = (mine["lists"] ??= {}) as Json;
        for (const [kind, setting] of Object.entries(value)) {
          if (lists[kind] === undefined) {
            lists[kind] = setting;
            added.push(`list ${kind}`);
          } else if (!same(lists[kind], setting)) {
            problems.push(`pages.lists.${kind}: this app already sets that list another way`);
          }
        }
      } else if ((key === "hide" || key === "order") && Array.isArray(value)) {
        const list = Array.isArray(mine[key]) ? [...(mine[key] as unknown[])] : [];
        for (const one of value) if (!list.includes(one)) list.push(one);
        if (!same(list, mine[key] ?? [])) added.push(`pages.${key}`);
        mine[key] = list;
      } else if (mine[key] === undefined) {
        mine[key] = value;
        added.push(`pages.${key}`);
      } else if (!same(mine[key], value)) {
        problems.push(`pages.${key}: this app already says something else`);
      }
    }
  }

  return problems.length > 0 ? { ok: false, problems } : { ok: true, document: next, added };
}
