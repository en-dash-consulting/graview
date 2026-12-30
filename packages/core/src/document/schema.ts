import type { AppRooms } from "../rooms/shape.js";
import * as z from "../schema/zod.js";
import { LINKED_TARGET } from "../schema/linked.js";
import type { AppPurpose } from "../job-shape.js";
import type { AppDevices } from "../device-shape.js";
import type { AppFindable } from "../findable-shape.js";
import type { AppWorkflows } from "../workflow-shape.js";

/*
 * THE GRAVIEW DECLARATION DOCUMENT, v1 — as data a stranger can hand us.
 *
 * docs/declaration-document.md is the prose; this is the shape. Every key is
 * closed (`strict`): an unknown key is a finding, not something quietly
 * ignored, because a model that misspells `requires` for `require` should be
 * told, not given an app whose rule holds nothing.
 *
 * Written in zod/mini (schema/zod.ts): a hosted page reads a document in the
 * browser, and the shape costs it what it calls, not all of zod (FR-57).
 */

import { FORMAT, FORMAT_VERSION } from "./format.js";

export { FORMAT, FORMAT_VERSION };
export const MAX_DOCUMENT_BYTES = 256 * 1024;
/** The most a brand's logo or page icon may be, written inline (FR-124). */
const MARK_MAX = 64 * 1024;

/**
 * HOW AN APP'S PAGE OPENS (Roadmap f-splash-in-document): the styles an
 * opening screen draws in, and the shaders `@graview/pages/splash` ships
 * for the `shader` style — named, never written into a document, since
 * data is never code. The renderer keeps the same two lists.
 */
export const SPLASH_STYLES = ["plain", "editorial", "shader", "ascii"] as const;
export type SplashStyle = (typeof SPLASH_STYLES)[number];
export const SPLASH_SHADERS = ["drift", "ripple", "veil", "caustics"] as const;
export type SplashShader = (typeof SPLASH_SHADERS)[number];

/** kebab-case: kinds, acts, rules, edges, roles, modules. */
export const NAME = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
/** Field names are identifiers so a rule can say them bare: `quote != null`. */
export const FIELD_NAME = /^[a-z][A-Za-z0-9]*$/;
/** Another word for a kind or a field (Roadmap f-learned-suggestions): one to three lower-case words of letters, digits, `'` and `-`, at most 40 characters. */
export const ALIAS = /^[a-z0-9\u00df-\u00ff'-]+( [a-z0-9\u00df-\u00ff'-]+){0,2}$/;
/** The most aliases a kind or a field keeps. */
export const MOST_ALIASES = 12;
/**
 * How many values a kind may work out (FR-83): each is worked out for every
 * record a card, a row or a page draws, from a budget of steps of its own,
 * so the cap bounds what one record costs to read — sixty expressions, not
 * a price breakdown's worth less (Roadmap f-lifelogics-findings, which met
 * the twenty it was).
 */
export const MOST_COMPUTED = 60;
const RESERVED_FIELDS = new Set(["id", "kind"]);

/**
 * A RELATION'S NAME may be kebab-case or one camelCase word. camelCase is
 * recommended: a rule can then walk it bare (`tendedBy.name`), where
 * `tended-by.name` would read as a subtraction.
 */
export const EDGE_NAME = /^(?:[a-z][a-z0-9]*(?:-[a-z0-9]+)*|[a-z][A-Za-z0-9]*)$/;

/**
 * `image` and `file` hold what the host stored (FR-162): a `FileValue`, its
 * `href` a path on the host. `phone` and `place` are words drawn as a link to
 * call and to a map; `duration` is a whole number of minutes, said "1 h 30 min";
 * `time` is a time of day with no day and no zone, kept as "15:00".
 */
export const FIELD_TYPES = ["string", "text", "number", "integer", "boolean", "date", "datetime", "enum", "list", "url", "email", "image", "video", "file", "app-link", "phone", "place", "duration", "time"] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

/** The field types a `unique` holds: those whose value is one text, number or date. */
export const UNIQUE_TYPES = ["string", "text", "number", "integer", "date", "datetime", "time", "enum", "url", "email", "phone"] as const satisfies readonly FieldType[];

/*
 * THE SHAPES ARE BUILT ON FIRST USE. Some hundred and fifty zod schemas make
 * up the document's shape, and building them is work a Worker's cold isolate
 * or a page would do the moment it imported `@graview/core/document`, whether
 * or not it ever read a document. Each exported shape is `z.lazy` over the one
 * set `build` makes the first time any of them parses: the same names, the
 * same parse, the same issues, and nothing done at import.
 */
function build() {
  /**
   * What every object already answers to — `constructor`, `toString` and the
   * rest of `Object.prototype` — is no field's or relation's name: a record's
   * fields and a kind's relations are looked up by name, and one of these is
   * "there" on every record whether it was declared or not.
   */
  const inherited = (n: string) => n in Object.prototype;
  const notInherited = z.refine<string>((n: string) => !inherited(n), "every object already has this name — choose another");

  /** At least `min` and at most `max` long: a string's characters, a list's items. */
  const sized = (min?: number, max?: number) => [...(min === undefined ? [] : [z.minLength(min)]), ...(max === undefined ? [] : [z.maxLength(max)])];
  const str = (min?: number, max?: number) => z.string().check(...sized(min, max));
  const some = <T extends z.ZodMiniType>(of: T, min?: number, max?: number) => z.array(of).check(...sized(min, max));

  const name = (what: string) => z.string().check(z.regex(NAME, `${what} names are kebab-case, lower-case words joined by hyphens like "tool-note" (field and relation names are camelCase, like "supersededBy")`));
  const edgeName = z.string().check(z.regex(EDGE_NAME, 'relation names are one camelCase word, like "supersededBy" (kind names are kebab-case, like "tool-note")'), notInherited);
  const fieldName = z
    .string()
    .check(
      z.regex(FIELD_NAME, 'field names are one word or camelCase, like "dueDate", so rules say them bare (kind names are kebab-case, like "tool-note")'),
      z.refine((n: string) => !RESERVED_FIELDS.has(n), 'a field cannot be called "id" or "kind" — the framework keeps those; try "type" or "category"'),
      notInherited,
    );
  const sentence = str(1, 500);
  /**
   * NOTES FOR THE APP'S MAINTAINERS (Graview HQ
   * feature:f-sights-say-a-control-plane): where a thing came from, what it
   * stands for elsewhere, why it is so. Kept in the declaration and carried
   * by every edit, never told to a model nor drawn on a page — what a
   * person and a model read is the `description`.
   */
  const notes = z.optional(str(1, 4000));
  /** Another word for a kind or a field: lower-case words, as people search with them. */
  const alias = z.string().check(z.maxLength(40), z.regex(ALIAS, 'an alias is up to three lower-case words, like "supplier"'));
  const expression = str(1, 2000);
  const template = str(1, 300);

  const FieldSpec = z
    .strictObject({
      type: z.enum(FIELD_TYPES),
      required: z.optional(z.boolean()),
      description: z.optional(sentence),
      notes,
      /** What the field is called on screen, where its name does not say it. */
      label: z.optional(str(1, 60)),
      /** Other words people say for it ("cost" for a price): said to a model and by describe, never shown as its name (Roadmap f-learned-suggestions). */
      aliases: z.optional(some(alias, 1, MOST_ALIASES)),
      options: z.optional(some(str(1, 80), 1, 100)),
      /**
       * An enum that takes several of its options at once (Roadmap
       * f-multi-select-enum, FR-233): a record holds a list of them, drawn
       * as checkboxes and said by each option's label. Only an enum says it.
       */
      multiple: z.optional(z.boolean()),
      /**
       * What an enum field's options are called on screen, by option
       * (Roadmap f-option-labels): `{ "state-sponsored": "State-sponsored" }`.
       * An option without one is said as its id spoken ("State sponsored").
       */
      optionLabels: z.optional(z.record(str(1, 80), str(1, 80))),
      of: z.optional(z.enum(["string", "number", "date", "image", "video", "file"])),
      default: z.optional(z.unknown()),
      unit: z.optional(str(undefined, 12)),
      /** How a number is shown (`money`, `percent`, `duration`), or that a `text` field is written in Markdown (FR-180; the checker's `field-format` says which goes where). */
      format: z.optional(z.enum(["money", "percent", "duration", "markdown"])),
      /** `0`: money said in whole units, rounded — "$22,758" for 22758.40. Without it money shows cents only where a sum has them, never ".00". Only money says it. */
      places: z.optional(z.literal(0)),
      /** A number's range (FR-114): the least and the most it may be, and the step its values are whole multiples of (JSON Schema's `multipleOf`). */
      min: z.optional(z.number()),
      max: z.optional(z.number()),
      step: z.optional(z.number()),
      /** The name this field had in the previous version: its values move instead of being dropped. */
      renamedFrom: z.optional(z.string().check(z.regex(FIELD_NAME))),
      /**
       * A date that repeats (`repeat.ts`): a record may keep, beside the date
       * (its first occurrence), how it repeats under the date's name and
       * `Repeat` — `"startsAtRepeat": { "every": "week", "on": ["tue"] }`.
       */
      repeats: z.optional(z.boolean()),
      /**
       * Whether two people may type into it at once, each keeping their
       * words (Roadmap f-collab-text): a `text` field is by default, a
       * `string` is not. Only a text or string field says it (the checker's
       * `field-collaborative`).
       */
      collaborative: z.optional(z.boolean()),
      /**
       * Where its value came from (Roadmap f-field-cites-marker): the field
       * or the relation of the same kind that holds its citation, by name
       * (`"cites": "source"`). A record holding a value here with nothing
       * there is uncited, which the checker and the app's own actor say.
       */
      cites: z.optional(str(1, 80)),
      /**
       * No two records of the kind hold the same value (docs/larger-apps.md,
       * D11): `true` compares text as a name does — case, accents and
       * spacing aside, digits as written — and `{ "asWritten": true }`
       * compares it exactly. A number compares by value. Held across every
       * record of the kind, so a refusal tells the writer the value is
       * taken; `{ "within": "sight" }` holds it only among the records the
       * writing seat sees, `{ "within": "app" }` says it is meant across
       * the app, and `{ "within": "team" }`, one of the kind's relations,
       * holds it among the records linked to the same record through it
       * (`unique.ts`).
       */
      unique: z.optional(z.union([z.literal(true), z.strictObject({ asWritten: z.optional(z.literal(true)), within: z.optional(z.union([z.enum(["app", "sight"]), edgeName])) })])),
    })
    .check(
      z.superRefine((f, ctx) => {
        if (f.type === "enum" && !f.options) ctx.addIssue({ code: "custom", message: 'an enum field lists its "options"', path: ["options"] });
        if (f.type !== "enum" && f.options) ctx.addIssue({ code: "custom", message: '"options" belongs only on an enum field', path: ["options"] });
        if (f.type !== "enum" && f.multiple !== undefined) ctx.addIssue({ code: "custom", message: '"multiple" belongs only on an enum field: a choice that takes several of its options', path: ["multiple"] });
        for (const option of Object.keys(f.optionLabels ?? {})) {
          if (!f.options?.includes(option)) ctx.addIssue({ code: "custom", message: `"${option}" is labeled, and is none of the field's options`, path: ["optionLabels", option] });
        }
        if (f.type !== "list" && f.of) ctx.addIssue({ code: "custom", message: '"of" belongs only on a list field', path: ["of"] });
        if (f.places !== undefined && !(f.format === "money" || (!f.format && /^[A-Z]{3}$/.test(f.unit ?? "")))) ctx.addIssue({ code: "custom", message: '"places" belongs only on money: a number field with "format": "money"', path: ["places"] });
        if (f.repeats && f.type !== "date" && f.type !== "datetime") ctx.addIssue({ code: "custom", message: '"repeats" belongs only on a date or datetime field', path: ["repeats"] });
        if (f.unique !== undefined && (!(UNIQUE_TYPES as readonly string[]).includes(f.type) || f.multiple)) ctx.addIssue({ code: "custom", message: `"unique" belongs only on a field that holds one text, number or date (${UNIQUE_TYPES.join(", ")})`, path: ["unique"] });
      }),
    );

  /**
   * WHERE A RELATION GOES: a kind of this document (`"house"`), or a kind in
   * ANOTHER APP the viewer can open (FR-171) — `@` + the app's address + `/`
   * + its kind: `"@nick/house/house"`, `"@app_kf5eydr9z58jzf/house"`. A link
   * to another app's record picks one there and leaves that app untouched.
   */
  // `@*`: any record in any app (Graview HQ feature:f-any-record-reference).
  const edgeTarget = z.string().check(z.regex(new RegExp(`${NAME.source}|${LINKED_TARGET.source}|^@\\*$`), 'a relation goes to a kind of this document, like "house", of another app, like "@nick/house/house", or to any record in any app, "@*"'));

  const EdgeSpec = z.strictObject({
    to: z.union([some(edgeTarget, 1), z.literal("*")]),
    cardinality: z.optional(z.enum(["one", "many"])),
    description: z.optional(sentence),
    notes,
    inverse: z.optional(str(1, 80)),
    appendOnly: z.optional(z.boolean()),
    /** The name this relation had in the previous version: its links move. */
    renamedFrom: z.optional(z.string()),
    /** `"never"`: no automated author makes or breaks this relation on its own (`@graview/core/tidying`). */
    tidying: z.optional(z.literal("never")),
  });

  /** A computed field: its expression, or the expression with the words it is shown by (FR-83). */
  const ComputedSpec = z.union([
    expression,
    z.strictObject({
      expr: expression,
      label: z.optional(str(1, 60)),
      description: z.optional(sentence),
      /** How its number is said, as a number field's is (FR-217): money, a percent, a duration; and its `unit`. Set with `set-format`. */
      format: z.optional(z.enum(["money", "percent", "duration"])),
      unit: z.optional(str(1, 12)),
      /** `0`: its money said in whole units, rounded, as a money field's `places` says. */
      places: z.optional(z.literal(0)),
      /** Kept off a record's page, card and CSV, and still worked out for a sort, a rule or a view (FR-217). */
      hidden: z.optional(z.boolean()),
    }),
  ]);

  /** A value an effect writes: a literal, `$arg`, `$subject`, `$new`, `$now`, `$today`, or `{ expr }`. */
  const ValueSpec = z.union([z.string(), z.number(), z.boolean(), z.null(), z.array(z.unknown()), z.strictObject({ expr: expression })]);

  /*
   * A ROLE HELD IN ONE RECORD (Graview HQ feature:f-sights-say-a-control-plane):
   * a kind whose records say who holds which role in which record — a
   * workspace's member — names its relation to that record (`of`), its
   * relation to the person (`person`, of the people kind) and the field
   * that holds the role (`role`). A sight or a grant asks for it with
   * `heldIn`: the record itself, or the one its relation `through` names,
   * has a live membership naming the seat's own person, with a role among
   * `as` (any, without it), read from the membership kind `by` names where
   * two are of the same kind.
   */
  const MembershipSpec = z.strictObject({
    of: edgeName,
    person: edgeName,
    role: z.optional(fieldName),
  });
  const HeldInSpec = z.strictObject({
    through: z.optional(edgeName),
    as: z.optional(some(str(1, 60), 1, 20)),
    by: z.optional(name("kind")),
  });

  const KindSpec = z.strictObject({
    noun: z.optional(str(1, 40)),
    plural: z.optional(str(1, 40)),
    /** Other words people say for one ("supplier" for a vendor): search finds the kind by them, and a model is told them (Roadmap f-learned-suggestions). */
    aliases: z.optional(some(alias, 1, MOST_ALIASES)),
    description: z.optional(sentence),
    notes,
    fields: z.record(fieldName, FieldSpec).check(z.refine((f: Record<string, unknown>) => Object.keys(f).length > 0, "a kind has at least one field")),
    label: z.optional(template),
    describe: z.optional(template),
    lifecycle: z.optional(z.strictObject({ field: fieldName, retired: some(z.union([z.string(), z.number(), z.boolean()]), 1) })),
    figure: z.optional(str(undefined, 20_000)),
    /** What a glance at one says — a card, a row, a hit in Find — first, in this order: the definition's `display.glance` (FR-39). */
    glance: z.optional(some(fieldName, 1, 20)),
    /**
     * How a record's page orders and groups its facts (FR-148): `lead`
     * first where each is set, and not said where it is not; then `fields`,
     * in this order, then each group under its title; the rest follow in
     * declared order, under "Details" when there are groups (in the group
     * called "Details" when there is one). The definition's `display.page`.
     */
    page: z.optional(
      z.strictObject({
        lead: z.optional(some(fieldName, 1, 12)),
        fields: z.optional(some(fieldName, 1, 40)),
        groups: z.optional(some(z.strictObject({ title: str(1, 60), fields: some(fieldName, 1, 40) }), 1, 12)),
      }),
    ),
    edges: z.optional(z.record(edgeName, EdgeSpec)),
    /**
     * Values worked out, not stored (FR-83): a name and a rule-language
     * expression read like a field — `"net": "sum(out('includes'), list * units)"` —
     * or `{ expr, label?, description? }`. Never written by an act.
     */
    computed: z.optional(z.record(z.string(), ComputedSpec).check(z.refine((c: Record<string, unknown>) => Object.keys(c).length <= MOST_COMPUTED, `a kind works out at most ${MOST_COMPUTED} computed fields`))),
    /**
     * Which field fills which role (the definition's `fieldRoles`): `when`, a
     * record's natural time, which lists open newest first by and a timeline
     * or calendar draws at when its lens binds no start; `who`, its author,
     * which a glance says; and any a lens binds by name (`start`, `end`,
     * `column`, `order`).
     */
    fieldRoles: z.optional(z.record(z.string(), z.string())),
    /** The name this kind had in the previous version: its records move. */
    renamedFrom: z.optional(z.string().check(z.regex(NAME))),
    /** This kind stands for the people: a record of it whose id is a member's principal id is that member (`$me`, `self`, `own`, `via`, `ownEnd`). */
    people: z.optional(z.boolean()),
    /** A record of this kind may be named in chat with `@`, beside the people, badged by its kind (Graview HQ feature:f-mention-any-marked-kind-and-act-as). */
    mentionable: z.optional(z.boolean()),
    /** Its records say who holds which role in which record: what a sight's or a grant's `heldIn` reads (Graview HQ feature:f-sights-say-a-control-plane). */
    membership: z.optional(MembershipSpec),
    /** Its records are what a host lets a request in by — a chat's grant, a token — so a host may name one as a seat's credential (`Principal.credential`), and a sight may ask of it (Graview HQ feature:f-principal-names-its-grant). */
    credential: z.optional(z.boolean()),
    /** This kind is an agent's persona: a name, an `owner` relation to the people, `rules`, and who acts as it now (`heldBy`, `heldByName`, `heldFor`, `heldUntil`). */
    persona: z.optional(z.boolean()),
    /** `false`: its records are kept or removed, never archived — the kind is given no `archive-`, `unarchive-` or `merge-<kind>` (FR-173). */
    archives: z.optional(z.literal(false)),
    /** What the app's own actor may do to its records on its own: `"never"` nothing, `"no-links"` all but link and unlink them (`@graview/core/tidying`). */
    tidying: z.optional(z.enum(["never", "no-links"])),
    /**
     * A RECORD THAT FOLLOWS ANOTHER (Roadmap f-keep-linked): each record of
     * this kind linked through `via` to a record of `from` takes the fields
     * `set` works out from it — `{ "expr": … }` read standing on the source,
     * `to` this record — in the same change as the source's edit. A field
     * set from one of the source's own fields (`{ "expr": "name" }`) changed
     * here goes back to the source; one worked out otherwise is flagged
     * (`derived-out-of-step`). Archiving or removing the source archives it.
     */
    derives: z.optional(z.strictObject({ from: name("kind"), via: edgeName, set: z.record(fieldName, ValueSpec) })),
    /**
     * KEPT BY THE HOST, NOT THE APP (Graview HQ feature:f-host-backed-kinds):
     * the name of the host's collection its records come from. Its fields are
     * read-only here; every change is an act that says `host`. Only a
     * declaration its host marked as its own may say it (`@graview/core/host`).
     */
    host: z.optional(str(1, 80)),
    /**
     * PAGE COPY (Graview HQ feature:f-site-starter-and-site-mode): the roles that may change its records, through the
     * kind's derived edit, granted to them here so the kind needs no act of its own. `"owner"` or `["owner", "editor"]`.
     */
    content: z.optional(z.strictObject({ editableBy: z.union([name("role"), some(name("role"), 1, 20)]) })),
  });


  const ref = z.string().check(z.regex(/^\$[A-Za-z][A-Za-z0-9]*$/, 'a reference is "$" and a name, like "$subject" or "$new"'));

  const EffectSpec = z.union([
    z.strictObject({ create: name("kind"), as: z.optional(z.string().check(z.regex(FIELD_NAME))), set: z.optional(z.record(fieldName, ValueSpec)) }),
    z.strictObject({ set: z.record(fieldName, ValueSpec), target: z.optional(ref) }),
    z.strictObject({ connect: edgeName, from: ref, to: ref }),
    z.strictObject({ sever: edgeName, from: ref, to: ref }),
    z.strictObject({ remove: ref }),
  ]);

  /**
   * AN ARGUMENT THAT NAMES A RECORD (Roadmap f-optional-record-input-in-create):
   * one an effect's `from`, `to`, `target` or `remove` reads, declared with no
   * type, since its kinds are the relation's. `"required": false` asks for it
   * with a picker that may be left empty, and an effect that would read it
   * is skipped when it is: `"to": { "required": false }` on an act that
   * creates a dish and connects it to `$to` makes the dish, linked only when
   * a household is chosen.
   */
  const RecordArgSpec = z.strictObject({ required: z.optional(z.boolean()), description: z.optional(sentence) });

  const ActSpec = z.strictObject({
    title: z.optional(str(1, 80)),
    description: z.optional(sentence),
    /** How the act reads standing on the far end of the relation it makes or breaks. */
    fromTheOtherEnd: z.optional(str(1, 80)),
    on: z.optional(z.union([name("kind"), some(name("kind"), 1)])),
    creates: z.optional(name("kind")),
    sets: z.optional(z.record(fieldName, ValueSpec)),
    writes: z.optional(some(fieldName, 1)),
    connects: z.optional(edgeName),
    severs: z.optional(edgeName),
    /**
     * Fields set on the record at the OTHER end of what the act connects or
     * severs — its `$to` (FR-115): `"setsOther": { "ownership": "shared" }`.
     * Values as `sets` takes them; an expression reads that record's fields.
     */
    setsOther: z.optional(z.record(fieldName, ValueSpec)),
    /**
     * Fields set on every record the subject is ALREADY linked to through a
     * relation, by relation (Roadmap f-acts-update-linked): `"setsLinked":
     * { "event": { "title": { "expr": "name" } } }` on an act `on` a plan
     * item carries its name to each of its events, in the same change. An
     * expression reads the subject's fields, with `to` the far record; a
     * `$to` is that record. Each far record's own edit is what the store
     * judges, so the act is refused, naming the record, where the person
     * may not change it.
     */
    setsLinked: z.optional(z.record(edgeName, z.record(fieldName, ValueSpec))),
    /**
     * The subject's links severed before it connects (FR-115): `true`, those
     * of the relation it connects; or the relations named, each at the
     * subject's own end. The link being made is kept.
     */
    replaces: z.optional(z.union([z.literal(true), some(edgeName, 1, 10)])),
    removes: z.optional(z.literal(true)),
    /**
     * What the act asks for, by argument, where the effects alone do not say
     * it well: a field's shape (`{ "type": "string", "required": true }`), or,
     * for an argument naming a record, `{ "required": false }` (`RecordArgSpec`).
     */
    args: z.optional(z.record(fieldName, z.union([RecordArgSpec, FieldSpec]))),
    effects: z.optional(some(EffectSpec, 1, 20)),
    allowedWhen: z.optional(expression),
    refusal: z.optional(template),
    destructive: z.optional(z.boolean()),
    /**
     * Whether the act loses nothing a person made, where what it does says
     * otherwise: worked out unless given (no remove, no sever, not
     * destructive, no value a person typed written over). A host offers an
     * act that loses nothing in one tap; `graview check` warns of a true the
     * act contradicts.
     */
    losesNothing: z.optional(z.boolean()),
    /**
     * THE HOST'S ACT THIS ONE ASKS FOR, by its name in the host's manifest
     * (Graview HQ feature:f-host-backed-kinds): on a kind its host keeps, the
     * only way such a record changes. Says no effects of its own.
     */
    host: z.optional(str(1, 80)),
    /** Who may run a host's act: a person on the app's page, an agent, or both. A person alone when unsaid. */
    by: z.optional(some(z.enum(["person", "agent"]), 1, 2)),
  });

  const RepairSpec = z.strictObject({
    act: name("act"),
    label: z.optional(str(1, 80)),
    args: z.optional(z.record(z.string(), ValueSpec)),
  });

  /**
   * A COVERAGE RULE (Roadmap f-rule-covers-every): each record of the kind
   * is linked, `through` a relation — and `via` one more when the first
   * reaches an intermediate kind — to `every` record of another kind. The
   * store judges it in one pass over the links, never through the
   * expression evaluator, so the checker has no cost to warn of.
   */
  const CoverSpec = z.strictObject({
    every: name("kind"),
    through: edgeName,
    via: z.optional(edgeName),
  });

  const RuleSpec = z
    .strictObject({
      title: z.optional(str(1, 120)),
      description: z.optional(sentence),
      notes,
      over: z.union([z.literal("graph"), name("kind")]),
      when: z.optional(expression),
      require: z.optional(expression),
      covers: z.optional(CoverSpec),
      says: z.optional(template),
      repairs: z.optional(some(RepairSpec, undefined, 10)),
    })
    .check(
      z.superRefine((r, ctx) => {
        if (!r.require && !r.covers) ctx.addIssue({ code: "custom", message: 'a rule says what must hold in "require", or what each record must be linked to in "covers"', path: ["require"] });
        if (r.require && r.covers) ctx.addIssue({ code: "custom", message: 'a rule is judged by "require" or by "covers", not both', path: ["covers"] });
        if (r.covers && r.over === "graph") ctx.addIssue({ code: "custom", message: 'a coverage rule is over a kind, whose records it follows through their links; name the kind in "over"', path: ["over"] });
      }),
    );

  const GrantSpec = z
    .strictObject({
      roles: z.union([some(name("role"), 1), z.literal("*")]),
      mutations: z.union([some(name("act")), z.literal("*")]),
      /** Acts this grant does not give, though its mutations or propose name them or say "*" (Graview HQ feature:f-grants-can-deny): how an act is kept to one role while another runs every other. */
      except: z.optional(some(name("act"), 1)),
      kinds: z.optional(z.union([z.array(name("kind")), z.literal("*")])),
      describe: z.optional(sentence),
      self: z.optional(z.boolean()),
      /** Only on the principal's own end of the link the act connects or severs. */
      ownEnd: z.optional(z.boolean()),
      /** With roles "*": people who came by the app's link, signed in or not, may run these acts too. Unsaid, "*" is the app's members. */
      visitors: z.optional(z.boolean()),
      /** Acts these roles may propose and may not run (Roadmap f-proposals-for-review): kept as a suggestion somebody who may run them accepts. */
      propose: z.optional(z.union([some(name("act"), 1), z.literal("*")])),
      /** Only where the principal holds a role in the call's subject, or the record its relation `through` names (Graview HQ feature:f-sights-say-a-control-plane). */
      heldIn: z.optional(HeldInSpec),
    })
    .check(
      z.superRefine((g, ctx) => {
        if (Array.isArray(g.mutations) && g.mutations.length === 0 && g.propose === undefined) ctx.addIssue({ code: "custom", message: 'a grant names at least one act in "mutations", or the acts it lets these roles propose in "propose"', path: ["mutations"] });
      }),
    );

  /**
   * Who sees which kinds — the framework's `Sight`, one meaning (FR-02).
   * Absent: everyone sees everything. Present: a kind no sight names is seen
   * by nobody but the system (a host that gives its owners everything serves
   * them as the system, or names them in a sight; `owner: "bound"` holds
   * the owner to the sights that say so).
   */
  // Named as a kind spells its fields (`startsAt`), never as a kind is named.
  const fieldNames = z.optional(some(fieldName, 1));
  /*
   * ONE TEST OF A RECORD'S FIELD (Graview HQ feature:f-sights-say-a-control-plane):
   * the values that meet it (`{ "field": "submitted", "is": [true] }`),
   * whether it is empty — absent, null or "" (`{ "field": "revokedAt",
   * "empty": true }`) — or its time against the clock (`{ "field":
   * "expiresAt", "after": "now" }`, `{ "field": "startsOn", "before":
   * "today+7d" }`), an empty one meeting it only with `"ifEmpty": true`.
   */
  const timeOffset = z.string().check(z.regex(/^(now([+-]\d{1,6}[mhd])?|today([+-]\d{1,6}d)?)$/, 'a time is "now" or "today", moved by a count of minutes, hours or days, like "now+2h", "now-30d" or "today+7d" (a day moves only by days)'));
  const condition = z.union([
    z.strictObject({ field: fieldName, is: some(z.union([z.string(), z.number(), z.boolean()]), 1) }),
    z.strictObject({ field: fieldName, empty: z.boolean() }),
    z.strictObject({ field: fieldName, after: timeOffset, ifEmpty: z.optional(z.boolean()) }),
    z.strictObject({ field: fieldName, before: timeOffset, ifEmpty: z.optional(z.boolean()) }),
  ]);
  /** One test, or a list: `where` shows a record that meets every one, `unless` keeps back one that meets any. */
  const conditions = z.union([condition, some(condition, 1, 20)]);
  const sightName = z.string().check(z.regex(/^[a-z][a-z0-9-]{0,47}$/, 'a sight\'s name is kebab-case, lower-case words joined by hyphens like "live-support", up to 48 characters'));
  /** The sights, by name, a record another sight reads must be seen by (`follows`, `reachedFrom`). */
  const seenBy = some(sightName, 1, 20);
  const SightSpec = z.strictObject({
    /** What the sight is called: unique in the policy, so a change and a check can name it. */
    name: z.optional(sightName),
    /** What it is for, said where the policy is said in words. */
    description: z.optional(sentence),
    notes,
    roles: z.union([some(name("role"), 1), z.literal("*")]),
    kinds: some(name("kind"), 1),
    /** Only the principal's own records: the ones they made, their own record, and what an edge joins to it. */
    own: z.optional(z.boolean()),
    /** Only the records this relation joins to the principal's own record of the people kind. */
    via: z.optional(edgeName),
    /** Only these fields of the records it shows (Roadmap f-field-sight); sights add up. */
    fields: fieldNames,
    /** Every field but these of the records it shows: kept from the roles, on every surface, and not theirs to write. */
    hide: fieldNames,
    /** The app's owner is held to it too: on the kinds it names, the owner sees a record only by a sight that says so (Graview HQ feature:f-sight-binds-the-owner). */
    owner: z.optional(z.literal("bound")),
    /*
     * WHAT A RECORD HOLDS (Graview HQ feature:f-sight-follows-record-state):
     * only the records whose field holds one of these values (`where`), not
     * those whose field holds one (`unless`), only those whose relation
     * names a record the seat sees (`follows`), and only those whose
     * relation names the seat's own person (`mine`). An interview is seen
     * once it is submitted; its answers follow it.
     *
     * `follows` said with `seenBy` counts the record it names only where
     * one of those sights shows it to the seat, and `reachedFrom` shows a
     * record while some record of `kind` whose `relation` names it is seen
     * by the seat — by one of `seenBy`, or by any sight (Graview HQ
     * feature:f-sights-say-a-control-plane).
     */
    where: z.optional(conditions),
    unless: z.optional(conditions),
    follows: z.optional(z.union([edgeName, z.strictObject({ relation: edgeName, seenBy })])),
    reachedFrom: z.optional(z.strictObject({ kind: name("kind"), relation: edgeName, seenBy: z.optional(seenBy), credential: z.optional(z.literal(true)) })),
    mine: z.optional(edgeName),
    /** Only the records the seat holds a role in, or whose relation `through` names one it does: read from a membership kind (Graview HQ feature:f-sights-say-a-control-plane). */
    heldIn: z.optional(HeldInSpec),
    /*
     * THE CREDENTIAL THE SEAT CAME IN ON (Graview HQ
     * feature:f-principal-names-its-grant): `credential` shows only that one
     * record, and `whileCredential` holds the sight only while it is a
     * record of `kind` the seat sees — by one of `seenBy`, or by any sight.
     * A `reachedFrom` that says `credential` counts only it as what
     * reaches a record. A seat that names none is shown nothing by them.
     */
    credential: z.optional(z.literal(true)),
    whileCredential: z.optional(z.strictObject({ kind: name("kind"), seenBy: z.optional(seenBy) })),
  });

  const PolicySpec = z
    .strictObject({
      grants: z.array(GrantSpec),
      sees: z.optional(z.array(SightSpec)),
    })
    .check(
      z.superRefine((policy, ctx) => {
        const named = new Map<string, number>();
        (policy.sees ?? []).forEach((sight, i) => {
          if (sight.name === undefined) return;
          if (named.has(sight.name)) ctx.addIssue({ code: "custom", message: `two sights are called "${sight.name}": a sight's name is its own`, path: ["sees", i, "name"] });
          else named.set(sight.name, i);
        });
      }),
    );

  /**
   * The installation's look and its money: an accent color the palette is
   * derived from, and the currency and locale a sum is said in wherever a
   * block names none (FR-100) — the locale its days, times and numbers are
   * said in too (FR-178), "en-US" when absent — and the time zone its
   * instants are said in (Roadmap f-app-time-zone), each reader's own clock
   * when absent. Any of them may stand alone.
   */
  const BrandSpec = z.strictObject({
    accent: z.optional(z.string().check(z.regex(/^#[0-9a-fA-F]{6}$/, 'an accent is a color like "#c2577a"'))),
    /*
     * THE PAGE BACKGROUND (Roadmap f-brand-ground): the light scheme's
     * color, or one for each scheme; the panel, the edge and a floating
     * sheet are drawn from it, and a dark ground left unsaid takes the
     * light one's hue. `graview check` says one words would not read on
     * (`brand-ground`).
     */
    ground: z.optional(
      z.union([
        z.string().check(z.regex(/^#[0-9a-fA-F]{6}$/, 'a ground is a color like "#eef3f8"')),
        z.strictObject({
          light: z.optional(z.string().check(z.regex(/^#[0-9a-fA-F]{6}$/, 'a ground is a color like "#eef3f8"'))),
          dark: z.optional(z.string().check(z.regex(/^#[0-9a-fA-F]{6}$/, 'a ground is a color like "#101826"'))),
        }),
      ]),
    ),
    name: z.optional(str(1, 60)),
    currency: z.optional(z.string().check(z.regex(/^[A-Z]{3}$/, 'a currency is its three-letter code, like "USD" or "EUR"'))),
    // A language tag ("en-US", "de-DE"); `graview check` says when it is none (`brand-locale`).
    locale: z.optional(str(2, 35)),
    // An IANA time zone ("America/New_York"); `graview check` says when it is none (`brand-time-zone`).
    timeZone: z.optional(str(1, 64)),

    /*
     * THE REST OF THE BRAND (FR-124), each optional and each checked by
     * `graview check` (`brand-mark`, `brand-font`): a logo and a page icon —
     * inline SVG, or a path on the app's own host — the faces words are set
     * in, how round and how roomy, a hue per kind, and the scheme it prefers.
     */
    logo: z.optional(
    z.union([
      str(1, MARK_MAX),
      z.strictObject({ src: str(1, MARK_MAX), alt: z.optional(str(1, 120)) }),
      // One for each scheme: the dark one drawn in the dark; with none, `darkFallback: "invert"` asks for the light one inverted there (never guessed).
      z.strictObject({ light: str(1, MARK_MAX), dark: z.optional(str(1, MARK_MAX)), alt: z.optional(str(1, 120)), darkFallback: z.optional(z.literal("invert")) }),
    ]),
  ),
    // A page icon: a mark as the logo is one, or `{ "emoji": "🏡" }` — one standard emoji, the app's mark where it has no logo (`brand-emoji`).
    favicon: z.optional(z.union([str(1, MARK_MAX), z.strictObject({ emoji: z.string() })])),
    typography: z.optional(z.strictObject({ display: z.optional(str(1, 200)), body: z.optional(str(1, 200)), mono: z.optional(str(1, 200)) })),
    shape: z.optional(
      z.strictObject({
        radius: z.optional(z.number().check(z.minimum(0), z.maximum(32))),
        density: z.optional(z.number().check(z.minimum(0.75), z.maximum(1.5))),
      }),
    ),
    accents: z.optional(z.record(z.string(), z.number().check(z.minimum(0), z.maximum(360)))),
    scheme: z.optional(z.enum(["light", "dark", "auto"])),
    /*
     * THE LINE UNDER THE NAME, KEPT OFF THE HOME (Roadmap
     * f-home-subtitle-separate): `false` and the home draws no line from the
     * `description` — a home view with its own hero says it already — while
     * the description stays the app's, in listings and on the name's hover.
     */
    subtitle: z.optional(z.literal(false)),
    /*
     * THE OPENING SCREEN (Roadmap f-splash-in-document): what the page shows
     * while the app's code loads, gone the moment a place has drawn. In the
     * document, so an export, an import and a remix carry it. `style` is
     * one of `SPLASH_STYLES`; `image` is a mark as the logo is one (inline
     * SVG, or a path on the app's own host; `brand-splash-image`); `title`
     * stands in for the app's name and `kicker` is one small line over it;
     * `shader` names one of `SPLASH_SHADERS` for the shader style
     * (`brand-splash-shader`); `scheme` is the one it opens in where the
     * brand's `scheme` pins none. Drawn by `@graview/pages/splash`.
     */
    splash: z.optional(
      z.strictObject({
        style: z.enum(SPLASH_STYLES),
        image: z.optional(str(1, MARK_MAX)),
        title: z.optional(str(1, 80)),
        kicker: z.optional(str(1, 80)),
        shader: z.optional(str(1, 40)),
        // The scheme it opens in where the brand pins none (Roadmap f-splash-follows-declared-scheme): "device" follows the reader's system.
        scheme: z.optional(z.enum(["light", "dark", "device"])),
      }),
    ),
    /*
     * ONE THEME FOR EVERY VIEW (Roadmap f-app-wide-view-theme): a stylesheet
     * every worker view is drawn with, winning over its own, and whether a view
     * fades when the record it shows changes. The sheet is held to the
     * sanitizer and the length a view's own is by the checker
     * (`brand-views-css`, brand-check.ts), not here: the limit is the
     * sanitizer's (`@graview/core/css`), which a page fetches only as it
     * first draws a view, and the shape a page reads up front names it
     * nowhere, so the two share no module.
     */
    views: z.optional(
      z.strictObject({
        css: z.optional(str(1)),
        motion: z.optional(z.enum(["none", "fade"])),
        // The faces it lends its views (Roadmap f-view-authoring-friction-2026-11): each judged by the checker (`brand-views-font`), as the sheet is.
        fonts: z.optional(z.array(z.strictObject({ family: str(1), src: z.optional(str(1)), weight: z.optional(z.union([z.number(), z.string()])), style: z.optional(z.enum(["normal", "italic"])) }))),
      }),
    ),
  });

  const loose = z.record(z.string(), z.unknown());

  /** A grid lens's order (`grid-sort.ts`): a field, or { by, direction }. */
  const GridSortSpec = z.union([str(1, 120), z.strictObject({ by: str(1, 120), direction: z.optional(z.enum(["asc", "desc"])) })]);
  const Year = z.number().check(z.int(), z.minimum(1), z.maximum(9999));

  /**
   * A lens: checked by `graview check` against the lenses the framework ships
   * (`declaredLenses`), so loose here but for what its page is: `create`,
   * false where the place's page leaves off the forms that begin its kind —
   * and the options whose shape is the same on every lens that takes them:
   * a coverage's `sort` and `columnSort` and a status board's `sort` (the
   * order of its rows, columns or cards), and a calendar's `horizon` (its
   * span of years, reaching its records' first and last unless `from` and
   * `to` pin it). `search` and `filters` are fields, here only as lists of
   * names: which ones the kind has is the checker's to say, as is a status
   * board's `collapsed` and `hidden` columns.
   */
  const LensSpec = z.looseObject({
    create: z.optional(z.boolean()),
    options: z.optional(
      z.looseObject({
        sort: z.optional(GridSortSpec),
        columnSort: z.optional(GridSortSpec),
        search: z.optional(some(str(1, 120), undefined, 40)),
        filters: z.optional(some(str(1, 120), undefined, 40)),
        horizon: z.optional(z.union([z.number().check(z.int(), z.minimum(1), z.maximum(200)), z.looseObject({ years: z.number().check(z.int(), z.minimum(1), z.maximum(200)), title: str(1, 80), from: z.optional(Year), to: z.optional(Year) })])),
      }),
    ),
  });

  /** A kind's view specs: which slots it fills. The blocks are checked in views.ts, sentence by sentence. */
  const ViewSpecsSpec = z.strictObject({
    card: z.optional(z.array(z.unknown())),
    row: z.optional(z.array(z.unknown())),
    page: z.optional(z.array(z.unknown())),
  });

  /**
   * THE ARRANGEMENT (FR-80): the kinds in order, the kinds the home leaves
   * off, the place the app opens on. Loose enough that a document which
   * carried anything else under `pages` before FR-80 — when it was accepted
   * and ignored — still parses; `graview check` says what it cannot honor.
   */
  const PagesSpec = z.looseObject({
    order: z.optional(z.array(z.string())),
    hide: z.optional(z.array(z.string())),
    first: z.optional(z.string()),
    /* The places that stand on the bar beside Home (FR-145, ranked): kinds by name or plural, views by id. A kind's list and every picture are `views.items` (format 2). */
    primary: z.optional(some(str(1, 80), undefined, 40)),
    /* False where the app offers its History nowhere: the one menu's row, Activity's "As it was", a host's `showHistory()`. On when unsaid. */
    history: z.optional(z.boolean()),
    /*
     * How the app's nav is drawn (Graview HQ feature:f-nav-styles-declared): `style` is "bar", "pill" or "side",
     * and `omit` the parts it leaves out ("places", "people", "inbox", "talk"). Words, not a closed set here:
     * `graview check` says which word is not one (`nav-style-unknown`, `nav-omit-unknown`).
     */
    nav: z.optional(z.strictObject({ style: z.optional(str(1, 40)), omit: z.optional(some(str(1, 40), undefined, 20)) })),
    /*
     * A site (Graview HQ feature:f-site-starter-and-site-mode): visitors get the design alone, members keep the app's
     * face. `members` are the roles that keep it, `desk` where the members' pages are, `mark` a small corner link there,
     * `theme` true to keep the theme's stylesheet on a visitor's page too.
     */
    site: z.optional(z.strictObject({ members: z.optional(some(name("role"), undefined, 20)), desk: z.optional(z.string().check(z.regex(/^\/[^\s?#]{0,199}$/, "the desk is an address on the app's own site, starting with a slash, like \"/desk\""))), mark: z.optional(z.boolean()), theme: z.optional(z.boolean()) })),
  });

  /*
   * A FORM FOR A VISITOR (Roadmap f-public-forms): one act, drawn alone for somebody with no account and run as a
   * visitor the host mints per submission. What the visitor may do and see is the policy's: grant the role its act.
   */
  const FormSpec = z.strictObject({
    act: name("act"),
    title: z.optional(str(1, 80)),
    intro: z.optional(sentence),
    fields: z.optional(some(fieldName, 1, 40)),
    say: z.optional(sentence),
    submit: z.optional(str(1, 80)),
    role: z.optional(name("role")),
  });

  const DocumentSpec = z.strictObject({
    /* Where an editor finds this shape as JSON Schema (`@graview/core/document.schema.json`); the compiler reads past it. */
    $schema: z.optional(z.string()),
    format: z.literal(FORMAT),
    formatVersion: z.literal(FORMAT_VERSION),
    name: str(1, 80),
    /*
     * The address the app claims, `@<space>/<app>` (FR-243). Read loosely here, as a page draws an app
     * whatever it claims; its shape is the checker's to judge (`address-*`), and a host may give the app
     * an address of its own.
     */
    address: z.optional(z.string().check(z.maxLength(200))),
    description: z.optional(sentence),
    version: z.optional(z.number().check(z.int(), z.minimum(1))),
    kinds: z
      .record(name("kind"), KindSpec)
      .check(
        z.refine((k: Record<string, unknown>) => Object.keys(k).length > 0, "a document declares at least one kind"),
        z.refine((k: Record<string, unknown>) => Object.keys(k).length <= 40, "a document declares at most 40 kinds"),
      ),
    /**
     * FACTS OF THE WHOLE GRAPH: a name and a rule-language expression with no
     * record as its subject — `"mapProposed": "every(all('area'), proposed)"`
     * — or `{ expr, label?, description? }`. Read anywhere the language is, as
     * `fact('mapProposed')`; worked out on demand under the language's budget.
     */
    computed: z.optional(z.record(z.string(), ComputedSpec)),
    acts: z.optional(z.record(name("act"), ActSpec)),
    rules: z.optional(z.record(name("rule"), RuleSpec)),
    roles: z.optional(z.array(name("role"))),
    policy: z.optional(PolicySpec),
    modules: z.optional(loose),
    lenses: z.optional(z.array(LensSpec)),
    pages: z.optional(PagesSpec),
    /** Each kind's views by kind, and `home`: the home view, a list of blocks about no one record (FR-81). */
    views: z.optional(z.record(z.string(), z.union([ViewSpecsSpec, z.array(z.unknown())]))),
    brand: z.optional(BrandSpec),
    settings: z.optional(z.array(loose)),
    migrations: z.optional(z.array(loose)),
    /**
     * Other systems this app is kept in step with, by name: today, Google
     * calendars. Read loosely here, as a page that draws the app never runs
     * one; their shape (`ConnectionSpec`, `./connection-spec.ts`) is the
     * checker's to judge, and the JSON schema says it to an editor.
     */
    connections: z.optional(z.record(name("connection"), loose)),
    /**
     * Who the app is for, and the jobs they come to it to do (Roadmap f-app-jobs, `job-shape.ts`). Read
     * loosely here, as a page that draws the app answers no job; its shape (`PurposeSpec`,
     * `./purpose-spec.ts`) is the checker's to judge and an edit's to hold, and the JSON schema says it.
     */
    purpose: z.optional(loose as unknown as z.ZodMiniType<AppPurpose>),
    /**
     * The screens a device offers, in order, each a place and the word under its press (Roadmap
     * f-device-nav-bar, `device-shape.ts`). Read loosely here, as a page that draws the app offers no
     * strip; its shape (`DevicesSpec`, `./devices-spec.ts`) is the checker's to judge and an edit's to hold.
     */
    devices: z.optional(loose as unknown as z.ZodMiniType<AppDevices>),
    /**
     * How the app is found by search and AI (Graview HQ feature:f-app-found-by-search-and-ai): `false`, or
     * its title, description, whether AI may read it, what is hidden and what each kind is. Read loosely
     * here, as a page that draws the app writes nothing for search; its shape (`FindableSpec`,
     * `./findable-spec.ts`) is the checker's to judge, and the JSON schema says it.
     */
    findable: z.optional(z.union([z.literal(false), loose]) as unknown as z.ZodMiniType<AppFindable | false>),
    /**
     * What the app does on its own, and when (Roadmap f-jobs-declared, `workflow-shape.ts`): workflows by
     * name, each a title, what starts it and its steps. Read loosely here, as a page that draws the app runs
     * none; their shape (`WorkflowSpec`, `./workflow-spec.ts`) is the checker's to judge and an edit's to hold.
     */
    workflows: z.optional(z.record(name("workflow"), loose) as unknown as z.ZodMiniType<AppWorkflows>),
    /**
     * Where the app's people talk to each other (Graview HQ feature:f-chat-rooms, `rooms/shape.ts`): rooms by
     * address word, each a title, and `about` for a thread on each record of a kind. Read loosely here; their
     * shape is the checker's to judge (`room-*`), and the compile folds in the message kind and its acts.
     */
    rooms: z.optional(z.record(name("room"), loose) as unknown as z.ZodMiniType<AppRooms>),
    /** Forms for visitors, by name: each one act, its fields, and what the visitor is told once it is received. */
    forms: z.optional(z.record(name("form"), FormSpec)),
    /**
     * When edits reach readers (Roadmap f-publishing-lifecycle): `"live"` (absent, the same) as they are made;
     * `"on-publish"` when a publisher publishes, the `working` roles editing the head meanwhile.
     */
    publishing: z.optional(
      z.strictObject({
        mode: z.enum(["live", "on-publish"]),
        working: some(name("role"), undefined, 40),
        publishers: z.optional(some(name("role"), 1, 40)),
      }),
    ),
    /**
     * What the app says of suggestions as a whole (Roadmap f-suggestion-votes): `autoAcceptAt`, the votes for a
     * suggestion at which the app's own actor makes it. A kind's own `tidying` says what the actor may do to its records.
     */
    tidying: z.optional(
      z.strictObject({
        autoAcceptAt: z.optional(z.number().check(z.int(), z.minimum(1), z.maximum(10_000))),
        /** Whether a vote by somebody who came only by the app's link counts toward autoAcceptAt (Graview HQ feature:f-link-visitor-votes-and-auto-accept). Unsaid, only members' votes count; a visitor's is still kept and shown. */
        countVisitorVotes: z.optional(z.boolean()),
      }),
    ),
  });
  return { FieldSpec, RecordArgSpec, EdgeSpec, ComputedSpec, MembershipSpec, HeldInSpec, KindSpec, ValueSpec, EffectSpec, ActSpec, RepairSpec, CoverSpec, RuleSpec, GrantSpec, SightSpec, PolicySpec, BrandSpec, PagesSpec, FormSpec, DocumentSpec };
}

let built: ReturnType<typeof build> | undefined;
/** The document's shapes, built once, the first time one is read. */
const shapes = () => (built ??= build());

export const FieldSpec = z.lazy(() => shapes().FieldSpec);
export const RecordArgSpec = z.lazy(() => shapes().RecordArgSpec);
export const EdgeSpec = z.lazy(() => shapes().EdgeSpec);
export const ComputedSpec = z.lazy(() => shapes().ComputedSpec);
export const KindSpec = z.lazy(() => shapes().KindSpec);
export const MembershipSpec = z.lazy(() => shapes().MembershipSpec);
export const HeldInSpec = z.lazy(() => shapes().HeldInSpec);
export const ValueSpec = z.lazy(() => shapes().ValueSpec);
export const EffectSpec = z.lazy(() => shapes().EffectSpec);
export const ActSpec = z.lazy(() => shapes().ActSpec);
export const RepairSpec = z.lazy(() => shapes().RepairSpec);
export const CoverSpec = z.lazy(() => shapes().CoverSpec);
export const RuleSpec = z.lazy(() => shapes().RuleSpec);
export const GrantSpec = z.lazy(() => shapes().GrantSpec);
export const SightSpec = z.lazy(() => shapes().SightSpec);
export const PolicySpec = z.lazy(() => shapes().PolicySpec);
export const BrandSpec = z.lazy(() => shapes().BrandSpec);
export const PagesSpec = z.lazy(() => shapes().PagesSpec);
/** A visitors' form, as `forms.<name>` says it: what `set-form` holds a form it is handed to. */
export const FormSpec = z.lazy(() => shapes().FormSpec);
export const DocumentSpec = z.lazy(() => shapes().DocumentSpec);

export type FieldSpec = z.infer<typeof FieldSpec>;
export type RecordArgSpec = z.infer<typeof RecordArgSpec>;
/** One argument an act declares: a field's shape, or a record's (`RecordArgSpec`). */
export type ArgSpec = FieldSpec | RecordArgSpec;
/** Whether a declared argument is a field's value rather than a record's: it says its type. */
export const isFieldArg = (arg: ArgSpec): arg is FieldSpec => "type" in arg && arg.type !== undefined;
export type EdgeSpec = z.infer<typeof EdgeSpec>;
export type ComputedSpec = z.infer<typeof ComputedSpec>;
export type KindSpec = z.infer<typeof KindSpec>;
export type MembershipSpec = z.infer<typeof MembershipSpec>;
export type HeldInSpec = z.infer<typeof HeldInSpec>;
export type ValueSpec = z.infer<typeof ValueSpec>;
export type EffectSpec = z.infer<typeof EffectSpec>;
export type ActSpec = z.infer<typeof ActSpec>;
export type RuleSpec = z.infer<typeof RuleSpec>;
export type CoverSpec = z.infer<typeof CoverSpec>;
export type SightSpec = z.infer<typeof SightSpec>;
export type PolicySpec = z.infer<typeof PolicySpec>;
export type BrandSpec = z.infer<typeof BrandSpec>;
export type GraviewDocument = z.infer<typeof DocumentSpec>;
