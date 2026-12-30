import { PERSON_SEAT } from "../graph/archived.js";
import { isTouchedField, isToucherField } from "../graph/touched.js";
import { dayAsRead, DATE_VALUE, isMoment, ISO_MOMENT, momentAsRead, momentAtAGlance } from "../days.js";
import { kindDateField, type DatedField } from "../kind-date.js";
import { fieldWords, labelOf, nounOf, type ReadableField } from "./define-node.js";
import { valueWords } from "./value-words.js";
import { filesOf, isVideo, videoWords } from "./files.js";
import { isAppLinkField } from "./app-link.js";
import { linkedRefsOf, linkedRelationOf } from "./linked.js";
import { repeatingDateAsRead } from "../repeat-words.js";
import { isRepeatField } from "../repeat.js";
import { isMarkdownField } from "./markdown.js";
import { excerptOf } from "../excerpt-of.js";
import { fieldSays, typedHref, typedWords, workedOutAmount, workedOutHidden } from "./field-words.js";
import { amountOf } from "./amount-mark.js";
import { sayAmount } from "../document/amount.js";
import type { AnyNodeDefinition, PageFields } from "./types.js";

/*
 * A RECORD READ AS A PERSON READS IT: its fields in words, in the order and
 * the sections its page declares, prose told from a line, and two records
 * of one name told apart. A file of its own (FR-179) — a face reads a
 * record as it draws one, and the seat as it answers, each fetched as it is
 * first drawn or asked; a page's first chunk, which draws the bar and the
 * frame, carries none of it (`@graview/core/words`).
 */

/**
 * WHAT TELLS TWO SAME-NAMED THINGS APART, among the nodes a person is
 * choosing from. A single and its album are both "Blue Hour", and every
 * picker, every ask and the Find strip listed "Blue Hour, Blue Hour": a
 * choice nobody could make. For each node whose name another in the list
 * shares, the first fact that differs between them — "single" and "album",
 * or the dates — else its kind, else its id. Nodes with a name of their
 * own get nothing.
 */
export function tellApart(
  nodes: readonly ({ id: string; kind: string } & Record<string, unknown>)[],
  definitionOf: (kind: string) => AnyNodeDefinition | undefined,
): Map<string, string> {
  const apart = new Map<string, string>();
  const byName = new Map<string, typeof nodes[number][]>();
  for (const node of nodes) {
    const name = labelOf(definitionOf(node.kind), node).trim().toLowerCase();
    byName.set(name, [...(byName.get(name) ?? []), node]);
  }
  for (const same of byName.values()) {
    if (same.length < 2) continue;
    const byKind = new Map<string, typeof same>();
    for (const node of same) byKind.set(node.kind, [...(byKind.get(node.kind) ?? []), node]);
    for (const [kind, alike] of byKind) {
      // One of its kind among namesakes of other kinds: the kind is what differs.
      if (alike.length === 1) {
        apart.set(alike[0]!.id, nounOf(definitionOf(kind), kind));
        continue;
      }
      const facts = alike.map((node) => new Map(readableFields(node, definitionOf(node.kind)).map((field) => [field.key, field.alone])));
      const keys = [...new Set(facts.flatMap((fact) => [...fact.keys()]))];
      // A word before a number: "single" and "album" say more than two dates.
      const wordy = (key: string) => facts.every((fact) => !/\d/.test(fact.get(key) ?? ""));
      const ordered = [...keys.filter(wordy), ...keys.filter((key) => !wordy(key))];
      const says = (at: number, chosen: readonly string[]) => chosen.map((key) => facts[at]!.get(key) ?? "").filter(Boolean).join(" · ");
      const tells = (chosen: readonly string[]) => new Set(alike.map((_, at) => says(at, chosen))).size === alike.length && alike.every((_, at) => says(at, chosen) !== "");
      const one = ordered.find((key) => tells([key]));
      /*
       * NEVER ITS ID (the twelfth walk): three films called "Small Harbor"
       * with no one fact telling all three apart read "film:small-harbor"
       * in every picker. Two facts together, else a fact of its own, else
       * which of them it is, in the order they were made.
       */
      const two = one ? undefined : ordered.flatMap((first, at) => ordered.slice(at + 1).map((second) => [first, second])).find((pair) => tells(pair));
      alike.forEach((node, at) => {
        if (one || two) return void apart.set(node.id, says(at, one ? [one] : two!));
        const own = ordered.find((key) => {
          const value = facts[at]!.get(key);
          return value !== undefined && value !== "" && facts.every((fact, other) => other === at || fact.get(key) !== value);
        });
        apart.set(node.id, own ? facts[at]!.get(own)! : `${at + 1} of ${alike.length}`);
      });
    }
  }
  return apart;
}


/** Resolves a node's prose description, used for a11y and tool text. */
export function describeNode(
  definition: AnyNodeDefinition | undefined,
  node: { id: string; kind: string } & Record<string, unknown>,
): string {
  if (definition?.describe) {
    return definition.describe(node);
  }
  return `${node.kind} ${labelOf(definition, node)}`;
}


/** Never shown: identity, the name, which the heading already is, and whose record a person is, which is the seat's and the host's to know. */
const NOT_A_FIELD = new Set(["id", "kind", "label", PERSON_SEAT]);


/**
 * HOW A SURFACE SAYS WHO MADE OR TOUCHED A RECORD (`readableFields`'s
 * `who`), as a template says it: the record it names by its label, else
 * "someone" — never the seat's id.
 */
export function whoIn(
  graph: { getNode(id: string): ({ id: string; kind: string } & Record<string, unknown>) | undefined },
  schema: { tryDefinition(kind: string): unknown },
): (toucher: string) => string {
  return (toucher) => {
    const person = graph.getNode(toucher);
    return person ? labelOf(schema.tryDefinition(person.kind) as never, person) : "someone";
  };
}

/** Whether `line` carries `value` as whole words: "2027 Subaru Forester" says "Subaru" and "2027", not "Sub". */
function saysAsWords(line: string, value: string): boolean {
  if (value.length === 0) return false;
  const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[\\s·,(/])${escaped}($|[\\s·,)/])`).test(line);
}

/**
 * WHICH of a node's fields a person sees, and HOW each one reads.
 *
 * One implementation, because there were two: the record on a page and the
 * summary on a card each decided this for themselves, and every rule — hide an
 * ordering key, format minutes as a time, render a boolean as a word, drop a
 * value the heading already said — had to be written into both and kept in
 * step by hand. They diverged the day the second one was written, which is how
 * a summary card ended up showing a list's ordering key as a chip reading "0"
 * while the page beside it did not.
 *
 * `said` is what the surrounding view has already put on screen. A value the
 * heading already carries is not information twice, it is the same sentence
 * twice — and where the heading is a SHORTENED form of a field, an exact
 * comparison never catches it, so the summary's stem is compared too.
 */
export function readableFields(
  node: Record<string, unknown>,
  definition: AnyNodeDefinition | undefined,
  options: {
    /** How many a GLANCE shows. Unset, every field: a record is read whole (W-156). */
    readonly limit?: number;
    readonly said?: readonly (string | undefined)[];
    /**
     * A GLANCE drops a value the heading already says as a WORD, not only as
     * the whole heading: a vehicle's summary is headed "2027 Subaru Forester
     * Sport", and "Year 2027 · Subaru" under it spent two of its three facts
     * saying the heading again while the price never appeared. A record's
     * full facts keep every field — that is where each is changed.
     */
    readonly glance?: boolean;
    /**
     * PROSE SAID BY ITS START (FR-180): a long text or Markdown read as its
     * first paragraph, line or about 160 characters, the syntax taken out.
     * A glance always is; a line about a record (a seat's answer, a table's
     * cell) asks for it without a glance's choice of fields.
     */
    readonly excerpt?: boolean;
    /** The app's locale its days are said in (FR-178): a reader's a host passed wins, and the page's when unsaid. */
    readonly locale?: string | undefined;
    /**
     * NO READER IS THERE (Roadmap f-better-bare-app-defaults): a model, a
     * static page, a description a server writes. A glance names a
     * moment's zone only to a reader whose clock is another; with nobody's
     * clock to judge by, it always names it.
     */
    readonly noReader?: boolean;
    /** The app's time zone its instants are said in (Roadmap f-app-time-zone): a person's a host passed wins, and the page's when unsaid. */
    readonly timeZone?: string | undefined;
    /**
     * FIELDS HELD BLANK THAT ARE STILL SAID, as empty slots (Roadmap
     * request:record-pages-draw-writable-but-blank-facts-as-empty-editable-slots):
     * the fields with no value a record's page may fill — those an act this
     * seat may run writes. Each is read `blank`, with its label and no
     * value, where the declaration orders it. Never on a glance.
     */
    readonly blanks?: readonly string[];
    /**
     * READ AS THE RECORD'S PAGE READS IT (Graview HQ
     * feature:f-record-page-leads-with-what-it-asks): a worked-out value
     * with nothing in it — 0, empty, none — is given no row unless the
     * kind's page names it. HQ's feature page said "Requests behind it 0",
     * "Paired halves 0", "Docket order 0", a row each. A list, a
     * spreadsheet or a seat's answer still reads the 0.
     */
    readonly page?: boolean;
    /**
     * WHO MADE OR LAST TOUCHED A RECORD, AS A PERSON (`createdBy`,
     * `updatedBy`, where a glance or a page names one): the record of the
     * people kind it names, by its label, else "someone" — never the seat's
     * id. A surface with a graph in hand passes it; with none, it is someone.
     */
    readonly who?: (toucher: string) => string;
  } = {},
): readonly ReadableField[] {
  const display = definition?.display;
  const skip = new Set([...NOT_A_FIELD, ...(display?.hide ?? [])]);
  /*
   * A FIELD CALLED `label` IS THE NAME ONLY WHERE IT IS WHAT THE RECORD IS
   * CALLED. A release named by its `name` whose `label` is "Parlophone"
   * keeps its record label as a fact like any other field.
   */
  if (typeof node["label"] === "string" && definition?.label && !labelOf(definition, node as { id: string; kind: string }).includes(node["label"])) skip.delete("label");
  const said = (options.said ?? []).filter((text): text is string => Boolean(text));
  const stems = said
    .filter((text) => text.endsWith("…"))
    .map((text) => text.replace(/…$/, "").trim())
    .filter((stem) => stem.length > 12);

  const fields: ReadableField[] = [];
  const shapeOf = (definition?.fields as { shape?: Record<string, unknown> } | undefined)?.shape;
  /*
   * IN THE ORDER THE DECLARATION SAYS, NOT THE ORDER THE RECORD WAS WRITTEN
   * IN (FR-148). This read `Object.entries(node)`, so a record created with
   * three of its fields and given two more later read Status, Summary, Due,
   * Draft, Subject line — the order of its writes, which nobody chose.
   * A glance says what the declaration chose for it first (`display.glance`);
   * a record's page, what its page chose (`display.page`); then the fields
   * as the kind declares them, its computed ones after.
   */
  // Unchosen, a glance leads with who made the record and when, where the kind's roles say (`fieldRoles.who`, `.when`).
  const roles = definition?.fieldRoles;
  /*
   * THE KIND'S DATE LEADS (Roadmap f-better-bare-app-defaults). A schedule
   * item with an `at` and nothing declaring when it is read "Dinner · Nov
   * 26…" only where `at` happened to be declared first. Unchosen, a glance
   * leads with the kind's date as `kindDateField` picks it — the one
   * `composeDesign` sorts and leads a row with: its `when` role's date or
   * moment, else its first that is not bookkeeping (`updatedAt`) — after
   * who made it.
   */
  const when = options.glance && !display?.glance ? (kindDateField(datedFields(definition), roles?.["when"])?.name ?? roles?.["when"]) : roles?.["when"];
  const chosen = options.glance ? (display?.glance ?? [roles?.["who"], when].filter((key): key is string => !!key)) : pageOrder(display?.page);
  /*
   * A GLANCE THE DECLARATION CHOSE IS SAID EXACTLY: its fields and no
   * others. It was the order only, so a card went on to say whatever came
   * next in the kind — a finding's confidence, after its author took it
   * out of the glance, still read "Critical · Security · High".
   */
  const exact = options.glance && display?.glance !== undefined;
  const blanks = new Set(options.glance ? [] : (options.blanks ?? []));
  const keys = [...new Set(exact ? chosen : [...chosen, ...declaredOrder(definition), ...Object.keys(node)])].filter((key) => Object.hasOwn(node, key) || blanks.has(key));
  const entries = keys.map((key) => [key, node[key]] as const);
  for (const [key, value] of entries) {
    if (skip.has(key)) continue;
    // When it was made and last touched, and by whom (`touched.ts`), is said where the declaration asks for it, and not as one of the record's own fields.
    if (isTouchedField(key) && !chosen.includes(key)) continue;
    // A computed field kept off what a record says of itself (FR-217): still worked out for a sort, a rule or a view.
    if (workedOutHidden(definition, key)) continue;
    // Worked out to nothing, on a page that does not name it: no row of its own.
    if (options.page && !chosen.includes(key) && isWorkedOut(definition, key) && workedOutToNothing(node[key])) continue;
    /*
     * A BLANK THE PAGE MAY FILL IS AN EMPTY SLOT where the field stands, so a
     * new record's allocation is set from its own page; a blank nothing here
     * may write is not said at all.
     */
    // Another app's address or a record in one (FR-171) is picked where it is drawn, never typed into a slot.
    const declared = shapeOf?.[key];
    if (blanks.has(key) && !isAppLinkField(declared) && !linkedRelationOf(declared) && (value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0))) {
      fields.push({ key, label: fieldWords(definition, key), value: "", stored: "", alone: "", long: false, blank: true });
      continue;
    }
    if (value === undefined || value === null) continue;
    const format = display?.format?.[key];
    // A picture or a document (FR-162) is drawn, not said on a glance; its words are its names.
    const files = format ? [] : filesOf(value);
    if (files[0] && options.glance) continue;
    // Another app's address (FR-171) is drawn as the app, not said on a glance.
    const schema = (definition?.fields as { shape?: Record<string, unknown> } | undefined)?.shape?.[key];
    const app = !format && typeof value === "string" && isAppLinkField(schema) ? value : undefined;
    const markdown = !format && typeof value === "string" && isMarkdownField(schema);
    if (app && options.glance) continue;
    /*
     * A RECORD IN ANOTHER APP (FR-171) is drawn as that record — its card and
     * describe line, read there as the viewer — never as what the link keeps
     * (`house:h1`); a glance leaves it out of its words, as it does an app.
     */
    const relation = format ? undefined : linkedRelationOf(schema);
    const linked = relation ? { relation, refs: linkedRefsOf(value, relation) } : undefined;
    if (linked && (options.glance || linked.refs.length === 0)) continue;
    /*
     * A NESTED OBJECT HAS NO ONE-LINE RENDERING, and inventing one is worse
     * than leaving it to a view that knows what it is.
     *
     * That was true of an object and was not checked of an ARRAY of them,
     * which fell through to `join(", ")` — so a piece of ground with a
     * five-corner outline had a field on its record reading "[object
     * Object], [object Object], [object Object], [object Object]". Nobody
     * wrote that; nobody could have read it. The shape is drawn on the map
     * and belongs there, not in a list of words.
     *
     * A declaration that HAS a one-line rendering says so with `format`,
     * and then it is the declaration's sentence rather than this one's
     * guess — "5 corners" is a useful thing to say and only the app knows
     * that the numbers are corners.
     */
    const nested =
      !files[0] &&
      typeof value === "object" &&
      (!Array.isArray(value) || value.some((one) => typeof one === "object" && one !== null));
    if (nested && format === undefined) continue;
    // A date that repeats says how, and the next one: "Every Tuesday, next Oct 27".
    const repeated = typeof value === "string" && !format ? repeatingDateAsRead(value, node[`${key}Repeat`], { locale: options.locale }) : undefined;
    // Who made or touched it is said as the person everywhere it is read, its stored form too: a seat's id is no one's to read.
    const toucher = isToucherField(key) && !format ? (typeof value === "string" && options.who?.(value)) || "someone" : undefined;
    const stored = toucher ?? (files[0] ? files.map((file) => `${file.caption ? `${file.name} — ${file.caption}` : file.name}${isVideo(file) ? ` (${videoWords(file)})` : ""}`).join(", ") : Array.isArray(value) ? value.join(", ") : typeof value === "boolean" ? (value ? "Yes" : "No") : String(value));
    // A phone, a place or a duration, said as one: "(555) 123-4567", "1 h 30 min".
    const typed = format ? undefined : fieldSays(definition, key);
    const href = typedHref(typed, value);
    // A number said as its field declares it: money in the app's currency, a fraction as a percent ("$10,000", never 10000).
    const amount = !format && !typed && typeof value === "number" ? (amountOf((definition?.fields as { shape?: Record<string, unknown> } | undefined)?.shape?.[key]) ?? workedOutAmount(definition, key)) : undefined;
    const whole = toucher ?? (linked
      ? linked.refs.length > 1 ? `${linked.refs.length} linked records` : "linked record"
      : format
      ? format(value)
      : amount
        ? sayAmount(value as number, amount)
        : typedWords(typed, value, options.locale) ??
        (Array.isArray(value) || typeof value === "boolean"
        ? // Nobody says "false". A boolean is a state, and the words for a
          // state are words.
          stored
        : typeof value === "string" && repeated !== undefined
          ? repeated
        : /*
           * A DAY AS A PERSON READS IT ("Aug 28, 2026"), on a glance and in a
           * record's facts alike; the edit control holds it as it is written
           * (`stored`). And a CHOICE as it is declared — its `display.format`,
           * else the value spoken — never the code it is kept as ("tue").
           */
          typeof value === "string" && DATE_VALUE.test(value) && (value.length === 10 || isDateField(definition, key))
          ? dayAsRead(value, options.locale)
          : typeof value === "string" && ISO_MOMENT.test(value)
          ? // A glance names the zone only to a reader whose clock is not the one it is said on.
            (options.glance && !options.noReader ? momentAtAGlance : momentAsRead)(value, options.locale, options.timeZone)
          : typeof value === "string" && isChoice(definition, key)
            ? valueWords(definition, key, value)
            : stored));
    const long = typeof value === "string" && isLongText(definition, key, whole);
    /*
     * A GLANCE SAYS PROSE BY ITS START (FR-180): its first paragraph, line
     * or about 160 characters, Markdown's syntax taken out. A row, a card,
     * a describe line all read a glance; the record's page reads it whole.
     */
    const text = (options.glance || options.excerpt) && !format && (long || markdown) ? excerptOf(whole, { markdown }) : whole;

    if (said.includes(text) || stems.some((stem) => text.startsWith(stem))) continue;
    if (options.glance && (typeof value === "string" || typeof value === "number") && said.some((line) => saysAsWords(line, text))) continue;
    const label = fieldWords(definition, key);
    const alone =
      // A yes or no the kind words itself ("Not yet inducted") is said whole; "Inducted: not yet inducted" said it twice (W-187).
      typeof value === "number" ? `${label} ${text}` : typeof value === "boolean" && !format ? `${label}: ${text.toLowerCase()}` : text;
    fields.push({ key, label, value: text, stored, alone, long, ...(markdown ? { markdown: true as const } : {}), ...(files[0] ? { files } : {}), ...(app ? { app } : {}), ...(linked ? { linked } : {}), ...(href ? { href } : {}), ...(isRepeatField(shapeOf?.[`${key}Repeat`]) ? { repeats: true as const } : {}) });
    if (options.limit !== undefined && fields.length >= options.limit) break;
  }
  return namedWhereAlike(fields, definition);
}

/**
 * A CHOICE SAID WITH ITS FIELD'S NAME WHERE ANOTHER FIELD SHOWN BESIDE IT
 * SHARES A CHOICE: a finding's severity and its confidence can both be
 * "high", and a card reading "Critical · Security · High" did not say
 * which was high. Alone on a chip, each of those reads "Confidence: high";
 * a choice no field beside it shares is said bare.
 */
function namedWhereAlike(fields: readonly ReadableField[], definition: AnyNodeDefinition | undefined): readonly ReadableField[] {
  const choices = new Map<string, ReadonlySet<string>>();
  for (const field of fields) {
    const options = choicesOf(definition, field.key);
    if (options) choices.set(field.key, new Set(options.map((option) => valueWords(definition, field.key, option).toLowerCase())));
  }
  if (choices.size < 2) return fields;
  return fields.map((field) => {
    const own = choices.get(field.key);
    const alike = own !== undefined && [...choices].some(([key, others]) => key !== field.key && [...own].some((word) => others.has(word)));
    return alike ? { ...field, alone: `${field.label}: ${field.value.toLowerCase()}` } : field;
  });
}

/** A choice field's choices (`z.enum`), under optional, default and nullable; undefined when it is not one. */
function choicesOf(definition: AnyNodeDefinition | undefined, key: string): readonly string[] | undefined {
  let at = (definition?.fields as { shape?: Record<string, unknown> } | undefined)?.shape?.[key] as { _zod?: { def?: { type?: string; innerType?: unknown; entries?: Record<string, unknown> } } } | undefined;
  for (let depth = 0; depth < 6 && at?._zod?.def?.innerType !== undefined; depth++) at = at._zod.def.innerType as typeof at;
  return at?._zod?.def?.type === "enum" && at._zod.def.entries ? Object.values(at._zod.def.entries).map(String) : undefined;
}

/** Whether a field holds a date: a year or a month alone (`2006`, `2016-05`) is said as one only there (Roadmap f-partial-dates). */
function isDateField(definition: AnyNodeDefinition | undefined, key: string): boolean {
  type Def = { readonly type?: string; readonly innerType?: unknown; readonly checks?: readonly { readonly _zod?: { readonly def?: { readonly pattern?: RegExp } } }[] };
  let at = ((definition?.fields as { shape?: Record<string, unknown> } | undefined)?.shape?.[key] as { _zod?: { def?: Def } } | undefined)?._zod?.def;
  for (let depth = 0; depth < 6 && at?.innerType !== undefined; depth++) at = (at.innerType as { _zod?: { def?: Def } })._zod?.def;
  // A document's date: the pattern that takes a year or a month alone.
  return at?.type === "string" && (at.checks ?? []).some((check) => check._zod?.def?.pattern?.source === DATE_VALUE.source);
}

/** The kind's declared fields that hold a day or a moment, with which (`@graview/core/findable` reads it too). */
export function datedFieldsOf(definition: AnyNodeDefinition | undefined): DatedField[] {
  return datedFields(definition);
}

function datedFields(definition: AnyNodeDefinition | undefined): DatedField[] {
  const shape = (definition?.fields as { shape?: Record<string, unknown> } | undefined)?.shape ?? {};
  return Object.keys(shape).flatMap((name) => (isMomentField(definition, name) ? [{ name, type: "datetime" }] : isDateField(definition, name) ? [{ name, type: "date" }] : []));
}

/** Whether a field holds a moment — a document's `datetime` — under optional, default and nullable. */
function isMomentField(definition: AnyNodeDefinition | undefined, key: string): boolean {
  type Def = { readonly type?: string; readonly format?: string; readonly innerType?: unknown; readonly checks?: readonly { readonly _zod?: { readonly def?: { readonly fn?: unknown; readonly format?: string } } }[] };
  let at = ((definition?.fields as { shape?: Record<string, unknown> } | undefined)?.shape?.[key] as { _zod?: { def?: Def } } | undefined)?._zod?.def;
  for (let depth = 0; depth < 6 && at?.innerType !== undefined; depth++) at = (at.innerType as { _zod?: { def?: Def } })._zod?.def;
  return at?.type === "string" && (at.format === "datetime" || (at.checks ?? []).some((check) => check._zod?.def?.fn === isMoment || check._zod?.def?.format === "datetime"));
}

/** Whether a field is one of a declared set of values (`z.enum`), under optional, default and nullable. */
function isChoice(definition: AnyNodeDefinition | undefined, key: string): boolean {
  let at = (definition?.fields as { shape?: Record<string, unknown> } | undefined)?.shape?.[key] as { _zod?: { def?: { type?: string; innerType?: unknown } } } | undefined;
  for (let depth = 0; depth < 6 && at?._zod?.def?.innerType !== undefined; depth++) at = at._zod.def.innerType as typeof at;
  return at?._zod?.def?.type === "enum";
}

/** The kind's fields as it declares them, then its computed fields. */
function declaredOrder(definition: AnyNodeDefinition | undefined): readonly string[] {
  const shape = (definition?.fields as { shape?: Record<string, unknown> } | undefined)?.shape;
  return [...Object.keys(shape ?? {}), ...Object.keys((definition as { computed?: object } | undefined)?.computed ?? {})];
}

/** Every field a page names, in the order it names them: what leads it, its first fields, then each group's. */
function pageOrder(page: PageFields | undefined): readonly string[] {
  return [...(page?.lead ?? []), ...(page?.fields ?? []), ...(page?.groups ?? []).flatMap((group) => group.fields)];
}

/** Whether a field is one the kind works out (`computed`), not one it keeps. */
function isWorkedOut(definition: AnyNodeDefinition | undefined, key: string): boolean {
  const computed = (definition as { computed?: object } | undefined)?.computed;
  return computed !== undefined && Object.hasOwn(computed, key);
}

/** A worked-out value that says nothing: 0, an empty string or list, none. */
function workedOutToNothing(value: unknown): boolean {
  return value === undefined || value === null || value === 0 || (typeof value === "string" && (value.trim() === "" || value.trim().toLowerCase() === "none")) || (Array.isArray(value) && value.length === 0);
}

/** What a string field may hold beyond which it is prose: a document's `string` holds 500, its `text` 20,000. */
const PROSE_ALLOWED = 500;
/** A value this long, or with a line break in it, is read as prose whatever its field allows. */
const PROSE_LENGTH = 160;

/** The string schema under optional, default and nullable. */
function stringSchema(schema: unknown): { readonly checks?: readonly { readonly _zod?: { readonly def?: { readonly check?: string; readonly maximum?: number } } }[] } | undefined {
  let at = schema as { _zod?: { def?: { type?: string; innerType?: unknown; checks?: never } } } | undefined;
  for (let depth = 0; depth < 6 && at?._zod?.def?.innerType !== undefined; depth++) at = at._zod.def.innerType as typeof at;
  return at?._zod?.def?.type === "string" ? (at._zod.def as never) : undefined;
}

/**
 * WHETHER A FIELD'S VALUE IS PROSE (FR-147): a string field declared to hold
 * more than 500 characters — a document's `text`, or `z.string().max(5000)`
 * in TypeScript — whatever it holds now, so an empty draft is still edited
 * in a text area; or a value with a line break in it, or longer than 160
 * characters.
 */
export function isLongText(definition: AnyNodeDefinition | undefined, key: string, value: unknown): boolean {
  const field = stringSchema((definition?.fields as { shape?: Record<string, unknown> } | undefined)?.shape?.[key]);
  if (field?.checks?.some((check) => check._zod?.def?.check === "max_length" && (check._zod.def.maximum ?? 0) > PROSE_ALLOWED)) return true;
  return typeof value === "string" && (value.includes("\n") || value.length > PROSE_LENGTH);
}

/** One run of a record's facts: under a group's title, or (the first) under none. */
export interface FieldSection<F extends { readonly key: string } = ReadableField> {
  readonly title?: string;
  readonly fields: readonly F[];
}

/**
 * A RECORD'S FACTS, IN THE SECTIONS ITS PAGE DECLARES (FR-148).
 *
 * `fields` are read as `readableFields` ordered them. Unsaid, one untitled
 * section of all of them. With `display.page`, what leads it (`lead`) and
 * its `fields` first, untitled; each of its `groups` under its title; and
 * what none names under "Details" when there are groups, else after the
 * first fields. A section with nothing to show is left out.
 *
 * WHAT THE PAGE DOES NOT NAME JOINS A GROUP OF THAT TITLE (Graview HQ
 * feature:f-record-page-leads-with-what-it-asks): HQ's feature page has a
 * group called "Details", and the rest fell under a second "Details" a
 * screen further down. A page never draws two headings of one name.
 */
/** The heading what a page's groups do not name falls under. */
const REST_TITLE = "Details";

export function pageSections<F extends { readonly key: string }>(definition: AnyNodeDefinition | undefined, fields: readonly F[]): readonly FieldSection<F>[] {
  const page = definition?.display?.page;
  const groups = page?.groups ?? [];
  const byKey = new Map(fields.map((field) => [field.key, field]));
  const named = new Set(pageOrder(page));
  const pick = (keys: readonly string[]) => keys.flatMap((key) => (byKey.has(key) ? [byKey.get(key)!] : []));
  const rest = fields.filter((field) => !named.has(field.key));
  const details = groups.findIndex((group) => group.title.trim().toLowerCase() === REST_TITLE.toLowerCase());
  const sections: FieldSection<F>[] = [
    { fields: [...pick([...(page?.lead ?? []), ...(page?.fields ?? [])]), ...(groups.length > 0 ? [] : rest)] },
    ...groups.map((group, at) => ({ title: group.title, fields: [...pick(group.fields), ...(at === details ? rest : [])] })),
    ...(groups.length > 0 && details < 0 ? [{ title: REST_TITLE, fields: rest }] : []),
  ];
  return sections.filter((section) => section.fields.length > 0);
}
