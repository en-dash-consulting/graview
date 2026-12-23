import { isPlaceless } from "../rooms/kind.js";
import * as z from "../schema/zod.js";
import { filesOf } from "../schema/files.js";
import { amountOf } from "../schema/amount-mark.js";
import { sayAmount } from "../document/amount.js";
import { DATE_VALUE, dayAsRead, ISO_MOMENT, momentAsRead, TIME_OF_DAY, timeAsRead } from "../days.js";
import { typedFieldOf } from "../schema/typed-field-of.js";
import { labelOf } from "../schema/define-node.js";
import { LEFT_ALONE } from "../graph/archived.js";
import { fieldInPassing, humanizeValue, nounOf } from "../schema/define-node.js";
import { linkedRelationOf } from "../schema/linked.js";
import { repeatedBy } from "../repeat.js";
import type { AnySchema } from "../schema/schema.js";
import type { AnyNodeDefinition, EdgeDeclaration } from "../schema/types.js";
import { droppedByMerge, relationInPassing } from "./merge-drops.js";
import { nodeRefArgs, refTo } from "./node-ref.js";
import { ActRefusal } from "../refused.js";
import { excerpt } from "../excerpt.js";
import type { AnyMutationDefinition } from "./types.js";
import { deriveRepeatMutations } from "./derive-repeats.js";
import { deriveRelationMutations } from "./derive-relations.js";
import { askedFieldsOf, inAskedOrder } from "./asked-order.js";

/**
 * A FIELD YOU COULD SET AT CREATION, YOU CAN CHANGE.
 *
 * Every app here had the same hole: a drill's minimum players asked for
 * when the drill was made, shown on its card, and then frozen — no
 * mutation took it, so the in-place edit honestly said "read-only" and
 * there was nothing to reach for. The culture is right that every change
 * is a named act, so the fix is not an anonymous `update`: it is a DERIVED,
 * titled edit act per kind, covering exactly the settable fields nothing
 * else writes, flowing through the policy like any named mutation. Opting
 * out is a declaration (`fixed`, with the reason); and the checker warns
 * when a field is still out of everyone's reach.
 */

/** The fields of a kind a person could change: declared, and not fixed. */
export function settableFields(definition: AnyNodeDefinition): readonly string[] {
  const shape = definition.fields.shape as Record<string, unknown>;
  return Object.keys(shape).filter((field) => !(field in (definition.fixed ?? {})));
}

/** The kinds a mutation's subject accepts, resolved against the schema. */
export function subjectKindsOf<S extends AnySchema>(
  schema: S,
  mutation: AnyMutationDefinition<S>,
): readonly string[] {
  const subject = mutation.subject;
  if (!subject) return [];
  return subject.kinds === "*"
    ? (schema.kinds as readonly string[])
    : (subject.kinds as readonly string[]);
}

/**
 * Which fields a mutation writes on a given subject kind: its declaration
 * when it has one, the name-match guess when it does not.
 *
 * THE GUESS IS ONLY FOR WHAT CANNOT BE READ (FR-110). A document's act
 * always says its `writes` — read off what its sets and effects set on its
 * subject, `[]` when that is nothing — so it is never guessed: an act that
 * makes a strength named `$name` does not write its person's name. Only a
 * TypeScript mutation that declares no `writes` is guessed at, because its
 * `apply` cannot be read without running it; there an argument named
 * exactly like a field of the subject is taken to write it.
 *
 * Never for an act that MAKES something (W-180). "Report a fault" on a
 * tool takes the fault's `label`, and the guess read it as the tool's:
 * renaming a tool in place reported a fault named the new name, and a
 * member allowed to report one rode the tool's derived edit to change its
 * deposit. What a creating act is told describes what it creates.
 */
export function fieldsWrittenBy<S extends AnySchema>(
  mutation: AnyMutationDefinition<S>,
  definition: AnyNodeDefinition,
): readonly string[] {
  const subject = mutation.subject;
  if (!subject || (!mutation.writes && mutation.creates?.length)) return [];
  const declared = new Set(Object.keys(definition.fields.shape as Record<string, unknown>));
  if (mutation.writes) return mutation.writes.filter((field) => declared.has(field));
  const shape = (mutation.input as { shape?: Record<string, unknown> }).shape ?? {};
  const refs = new Set(nodeRefArgs(mutation.input).map((ref) => ref.name));
  return Object.keys(shape).filter(
    (name) => name !== subject.arg && declared.has(name) && !refs.has(name),
  );
}

/** kind → field → the declared mutations that write it. */
export function fieldWriters<S extends AnySchema>(
  schema: S,
  mutations: readonly AnyMutationDefinition<S>[],
): ReadonlyMap<string, ReadonlyMap<string, readonly string[]>> {
  const writers = new Map<string, Map<string, string[]>>();
  const add = (kind: string, field: string, name: string) => {
    const byField = writers.get(kind) ?? new Map<string, string[]>();
    if (byField.get(field)?.includes(name)) return;
    byField.set(field, [...(byField.get(field) ?? []), name]);
    writers.set(kind, byField);
  };
  for (const mutation of mutations) {
    for (const kind of subjectKindsOf(schema, mutation)) {
      const definition = schema.tryDefinition(kind);
      if (!definition) continue;
      for (const field of fieldsWrittenBy(mutation, definition)) add(kind, field, mutation.name);
    }
    // What it sets on a record other than its subject (FR-115's `setsOther`) is that record's field written too.
    for (const [kind, fields] of Object.entries(mutation.writesOther ?? {})) {
      const declared = schema.tryDefinition(kind)?.fields.shape as Record<string, unknown> | undefined;
      if (!declared) continue;
      for (const field of fields) if (field in declared) add(kind, field, mutation.name);
    }
  }
  return writers;
}

/** The settable fields of a kind that no declared mutation writes. */
export function unwrittenFields<S extends AnySchema>(
  schema: S,
  mutations: readonly AnyMutationDefinition<S>[],
  kind: string,
): readonly string[] {
  const definition = schema.tryDefinition(kind);
  if (!definition) return [];
  const written = fieldWriters(schema, mutations).get(kind);
  return settableFields(definition).filter((field) => !written?.has(field));
}

/** The name the derived edit act for a kind carries. */
export const editMutationName = (kind: string): string => `edit-${kind}`;

/**
 * The declared acts a derived edit resolves its PERMISSION through: those
 * that already write a field of the kind, and those that create it. Who may
 * edit a drill is whoever the policy already lets change or make a drill —
 * there is no second list.
 */
export function editVia<S extends AnySchema>(
  schema: S,
  mutations: readonly AnyMutationDefinition<S>[],
  kind: string,
): readonly string[] {
  const definition = schema.tryDefinition(kind);
  if (!definition) return [];
  const via = new Set<string>();
  for (const mutation of mutations) {
    if (mutation.derived) continue;
    if ((mutation.creates ?? []).includes(kind)) via.add(mutation.name);
    if (
      subjectKindsOf(schema, mutation).includes(kind) &&
      fieldsWrittenBy(mutation, definition).length > 0
    ) {
      via.add(mutation.name);
    }
  }
  return [...via];
}

/**
 * One edit act per kind that has something nobody else writes.
 *
 * Its input is the subject plus each uncovered field as an optional
 * argument carrying the kind's OWN field schema, so validation is the
 * declaration's; `writes` names those fields, so `editableFields` needs no
 * guess. A field another system keeps in step (`keptInStep`) is covered
 * too, whoever else writes it. A kind whose every settable field is already
 * written derives nothing, and an app that declares its own `edit-<kind>`
 * keeps it.
 */
export function deriveEditMutations<S extends AnySchema>(
  schema: S,
  mutations: readonly AnyMutationDefinition<S>[],
): AnyMutationDefinition<S>[] {
  const taken = new Set(mutations.map((mutation) => mutation.name));
  const derived: AnyMutationDefinition<S>[] = [];
  for (const definition of schema.definitions) {
    // The framework's own kinds bring their own acts (a room's messages, a conversation with the AI).
    if (isPlaceless(definition)) continue;
    // A kind the host keeps is changed only by the host's own acts (Graview HQ feature:f-host-backed-kinds).
    if (definition.host !== undefined) continue;
    const kind = definition.kind;
    const name = editMutationName(kind);
    if (taken.has(name)) continue;
    /*
     * And what another system keeps in step (`keptInStep`), whoever else
     * writes it: Notion moves a toy's status freely, and its change lands
     * here, so a named step is not the only way that field changes.
     */
    const kept = new Set((definition.keptInStep ?? []).filter((field) => settableFields(definition).includes(field)));
    const unwritten = unwrittenFields(schema, mutations, kind);
    // Asked in the order the form that made one asks (`askedFieldsOf`): an edit is that form again, filled.
    const fields = inAskedOrder(settableFields(definition).filter((field) => unwritten.includes(field) || kept.has(field)), askedFieldsOf(definition), (field) => field);
    if (fields.length === 0) continue;
    // The fields it leaves to another act, and which: what a refusal of one names (`writtenBy`).
    const writers = fieldWriters(schema, mutations).get(kind);
    const writtenBy = Object.fromEntries(settableFields(definition).flatMap((field) => (!fields.includes(field) && writers?.get(field)?.length ? [[field, writers.get(field)!]] : [])));
    const shape = definition.fields.shape as unknown as Record<string, z.ZodMiniType>;
    const noun = nounOf(definition, kind);
    const said = fields.map((field) => fieldInPassing(definition, field));
    derived.push({
      name,
      derived: { kind, act: "edit" },
      // It writes over what a person typed when the record was made.
      losesNothing: false,
      idempotent: true,
      title: `Change the ${noun}`,
      description: `Change what was set when this ${noun} was made: ${said.join(", ")}.`,
      subject: { kinds: [kind], arg: "id" },
      writes: fields,
      ...(Object.keys(writtenBy).length > 0 ? { writtenBy } : {}),
      // What `null` clears (Roadmap f-partial-dates): the fields a record may be without.
      ...(fields.some((field) => clearable(shape[field]!)) ? { clearable: fields.filter((field) => clearable(shape[field]!)) } : {}),
      // Strict (FR-110): an argument it does not take is refused, naming those it does — never dropped, leaving nothing to change.
      input: z.strictObject({
        id: refTo([kind]),
        ...Object.fromEntries(fields.map((field) => [field, z.optional(withoutDefault(shape[field]!))])),
      }) as never,
      describe: (args, graph) => editSaid(definition, shape, fields, args as Record<string, unknown>, graph),
      apply(ctx, args) {
        const patch: Record<string, unknown> = {};
        for (const field of fields) {
          const value = (args as Record<string, unknown>)[field];
          // `null` clears a field a record may be without (Roadmap f-partial-dates): a wrong date is taken away, not overwritten with a guess.
          if (value === null) patch[field] = undefined;
          else if (value !== undefined) patch[field] = value;
        }
        if (Object.keys(patch).length === 0) {
          throw new ActRefusal(`Nothing to change — give at least one of ${said.join(", ")} a value.`, "invalid");
        }
        ctx.patchNode((args as { id: string }).id, patch);
      },
    } as AnyMutationDefinition<S>);
  }
  return derived;
}

/**
 * A CHANGE SAID AS THE RECORD PAGE SAYS IT: "Changed the stage of Billing
 * across apps to Considering", "Changed the price of Model Y to $49,900
 * and the condition to Certified pre-owned".
 *
 * It read `Change Billing across apps: stage → "considering"` — the field's
 * key, an arrow and the value as it is kept — and that line was heard in
 * Take back, in Activity and when another seat's change was said aloud.
 * Each field is named by its label, each value as the record page says it
 * (a choice by its option's words, money and days in the app's locale, a
 * file by its name, prose by its start, a record in another app as one),
 * and several are one sentence, as a document's acts and the preview say
 * theirs.
 */
function editSaid(definition: AnyNodeDefinition, shape: Record<string, unknown>, fields: readonly string[], args: Record<string, unknown>, graph: { getNode(id: string): unknown }): string {
  const node = graph.getNode(args["id"] as string);
  const label = node ? labelOf(definition, node as never) : "a record";
  const said = fields
    .filter((field) => args[field] !== undefined)
    .map((field, at) => {
      const value = args[field];
      // A date's repeat is said by the date it repeats: "the due date to repeat every week".
      const date = repeatedBy(field);
      const repeat = date !== undefined && date in shape;
      const named = fieldInPassing(definition, repeat ? date : field);
      return `the ${named}${at === 0 ? ` of ${label}` : ""} to ${repeat ? (value ? `repeat ${everySaid(value as never)}` : "stop repeating") : valueSaid(definition, shape[field], field, value)}`;
    });
  return said.length === 0 ? `Changed nothing on ${label}` : `Changed ${said.length > 1 ? `${said.slice(0, -1).join(", ")} and ${said.at(-1)}` : said[0]}`;
}

/** How often a date repeats, said short: "every week", "every 2 months". */
const everySaid = (repeat: { readonly every?: string; readonly interval?: number }): string => `every ${(repeat.interval ?? 1) > 1 ? `${repeat.interval} ${repeat.every}s` : repeat.every}`;

/** One value as the record page says it, never as it is kept. */
export function valueSaid(definition: AnyNodeDefinition, schema: unknown, field: string, value: unknown): string {
  if (value === null || value === "" || (Array.isArray(value) && value.length === 0)) return "nothing";
  const format = definition.display?.format?.[field];
  try {
    if (format) return String(format(value));
  } catch {
    // A format that cannot say this value: said the framework's way below.
  }
  // Files by their names (FR-162), never the host's addresses; a record in another app as one (FR-171).
  if (filesOf(value).length > 0) return filesOf(value).map((file) => file.name).join(", ");
  if (linkedRelationOf(schema)) return Array.isArray(value) && value.length > 1 ? `${value.length} linked records` : "a linked record";
  if (Array.isArray(value)) return value.map((one) => valueSaid(definition, schema, field, one)).join(", ");
  if (typeof value === "boolean") return value ? "yes" : "no";
  if (typeof value === "number") {
    // Money, a percent and a measure as the field declares them, "$12,500" and never 12500; a length of time as one, "1 h 30 min".
    const amount = amountOf(schema);
    return amount ? sayAmount(value, amount) : typedFieldOf(schema) === "duration" ? `${value >= 60 ? `${Math.floor(value / 60)} h ` : ""}${value % 60 || value < 60 ? `${value % 60} min` : ""}`.trim() : String(value);
  }
  if (typeof value !== "string") return "a new value";
  if (DATE_VALUE.test(value)) return dayAsRead(value);
  if (ISO_MOMENT.test(value)) return momentAsRead(value);
  // A time of day as the clock says it: "3:00 PM".
  if (typedFieldOf(schema) === "time" && TIME_OF_DAY.test(value)) return timeAsRead(value);
  // A choice by its option's words; anything else written, by its start (FR-180) and in quotes.
  for (let def = z.defOf(schema) as { readonly type?: string; readonly innerType?: unknown } | undefined; def; def = z.defOf(def.innerType) as typeof def) {
    if (def.type === "enum") return humanizeValue(value);
  }
  return `“${excerpt(value, 60)}”`;
}

/**
 * A FIELD AN EDIT MAY CLEAR (Roadmap f-partial-dates): one a record may be
 * without — declared optional, not required and not filled by a default.
 * `edit-<kind> { published: null }` takes the value away; a required field
 * refuses `null` as it refuses any value it does not take.
 */
function clearable(schema: z.ZodMiniType): boolean {
  return (schema as { _zod?: { def?: { type?: string } } })._zod?.def?.type === "optional";
}

/**
 * A FIELD AS AN EDIT ASKS FOR IT: without its default. A default is what a
 * record is MADE with; an edit that leaves a field out leaves it as it is.
 * Under zod 4 `optional()` over a `default()` still fills the default, so
 * renaming a person set their role back to "member".
 */
function withoutDefault(schema: z.ZodMiniType): z.ZodMiniType {
  let current = schema as z.ZodMiniType & { _zod?: { def?: { type?: string; innerType?: z.ZodMiniType } } };
  for (let depth = 0; depth < 4; depth++) {
    const def = current._zod?.def;
    if ((def?.type === "default" || def?.type === "prefault") && def.innerType) current = def.innerType as typeof current;
    else break;
  }
  return current;
}

/** The name the derived remove act for a kind carries. */
export const removeMutationName = (kind: string): string => `remove-${kind}`;

/**
 * The declared acts a derived remove resolves its PERMISSION through: the
 * ones that bring the kind into being. Who may make a plot may take one
 * out — narrower than the edit's reading on purpose, because a role that
 * may re-time a drill has not been trusted with losing it.
 */
export function removeVia<S extends AnySchema>(
  mutations: readonly AnyMutationDefinition<S>[],
  kind: string,
): readonly string[] {
  return mutations
    .filter((mutation) => !mutation.derived && (mutation.creates ?? []).includes(kind))
    .map((mutation) => mutation.name);
}

/** The declared acts a derived act rides, whichever act it is. */
export function derivedVia<S extends AnySchema>(
  schema: S,
  mutations: readonly AnyMutationDefinition<S>[],
  mutation: AnyMutationDefinition<S>,
): readonly string[] | undefined {
  if (!mutation.derived) return undefined;
  // Acting on one occurrence of a repeating date changes the record, as its edit does; and so does linking it, or unlinking it.
  const act = mutation.derived.act;
  return act === "edit" || act === "skip" || act === "detach" || act === "split" || act === "connect" || act === "disconnect"
    ? editVia(schema, mutations, mutation.derived.kind)
    : removeVia(mutations, mutation.derived.kind);
}

/**
 * WHAT WAS MADE CAN BE UNMADE.
 *
 * Every app had a way to add a task and, mostly, no way to lose one — so an
 * agent redesigning a board, or a seed being brought in step with a live
 * store, had nothing to call and rewrote the seed instead. The culture is
 * right that every change is a named act, so the fix is a DERIVED, titled
 * remove act per kind: destructive, so it ranks last and is marked; taking
 * the node's edges with it, as `removeNode` does; logged and undoable like
 * everything else; and permitted through the acts that create the kind.
 * An app that declares its own `remove-<kind>` keeps it.
 */
export function deriveRemoveMutations<S extends AnySchema>(
  schema: S,
  mutations: readonly AnyMutationDefinition<S>[],
): AnyMutationDefinition<S>[] {
  return perKind(schema, mutations).filter((mutation) => mutation.derived?.act === "remove");
}

/**
 * SET ASIDE, NEVER LOST (FR-173).
 *
 * A record was present or removed; tidying an app meant deleting. Archive
 * keeps the record — its fields, its links, its history — and takes it out
 * of lists, the Scene, counts, computed fields and rules; its own page and
 * search still find it, marked, with "Bring it back". Merge is two records
 * that are one thing: the kept one (`into`) takes the links, the other is
 * archived with `mergedInto` on its op. Each is a derived act per kind,
 * `archive-<kind>`, `unarchive-<kind>` and `merge-<kind>`, logged and
 * undoable like everything else, and permitted through the acts that make
 * the kind, as a remove is — a grant may name each on its own. An app that
 * declares an act of the same name keeps it.
 */
export function deriveArchiveMutations<S extends AnySchema>(
  schema: S,
  mutations: readonly AnyMutationDefinition<S>[],
): AnyMutationDefinition<S>[] {
  return perKind(schema, mutations).filter((mutation) => mutation.derived?.act === "archive" || mutation.derived?.act === "unarchive" || mutation.derived?.act === "merge");
}

/** The acts every kind is given whatever it declares: remove, archive, unarchive and merge, each on the record as `id`. */
function perKind<S extends AnySchema>(schema: S, mutations: readonly AnyMutationDefinition<S>[]): AnyMutationDefinition<S>[] {
  const taken = new Set(mutations.map((mutation) => mutation.name));
  const derived: AnyMutationDefinition<S>[] = [];
  for (const definition of schema.definitions) {
    // The framework's own kinds bring their own acts (a room's messages, a conversation with the AI).
    if (isPlaceless(definition)) continue;
    // A kind the host keeps is changed only by the host's own acts (Graview HQ feature:f-host-backed-kinds).
    if (definition.host !== undefined) continue;
    const kind = definition.kind;
    const noun = nounOf(definition, kind);
    const named = (graph: { getNode(id: string): unknown }, id: unknown): string => {
      const node = graph.getNode(String(id));
      return node ? labelOf(definition, node as never) : String(id);
    };
    const ref = refTo([kind]);
    for (const [act, verb, title, description] of [
      ["remove", "Remove", `Remove the ${noun}`, `Take this ${noun} out of the graph, with every tie it has. Undo puts it back.`],
      ["archive", "Archive", `Archive the ${noun}`, `Set this ${noun} aside, with its ties and history kept.`],
      ["unarchive", "Bring back", "Bring it back", `Bring this archived ${noun} back.`],
      ["merge", "Merge", `Merge into another ${noun}`, `The other takes this ${noun}'s ties, and this one is archived.`],
      ["leave-alone", "Leave alone", "Leave this one alone", `Nothing automated changes this ${noun}: tidying passes it by until you allow it again.`],
      ["allow-tidying", "Allow tidying of", "Allow tidying again", `Let tidying change this ${noun} again.`],
    ] as const) {
      const name = `${act}-${kind}`;
      const marks = act === "leave-alone" || act === "allow-tidying";
      if (taken.has(name) || (!marks && act !== "remove" && definition.archives === false) || (marks && definition.tidying === "never")) continue;
      derived.push({
        name,
        derived: { kind, act },
        title,
        description,
        subject: { kinds: [kind], arg: "id" },
        ...(act === "remove" ? { destructive: true } : {}),
        // Setting aside, bringing back and the marks lose nothing; a remove does, and a merge moves one record's links onto another.
        losesNothing: act !== "remove" && act !== "merge",
        idempotent: true,
        input: z.object(act === "merge" ? { id: ref, into: ref } : { id: ref }) as never,
        describe: (args: Record<string, unknown>, graph) => {
          const node = act === "remove" && graph.getNode(String(args["id"]));
          // What files a removed record takes with it (FR-162): the host decides what becomes of their bytes. Each file once, however many of its fields hold it.
          const files = node ? new Set(Object.values(node).flatMap((value) => filesOf(value).map((file) => file.href))).size : 0;
          // Two records of one name: the sentence says which is merged into which, by id, or it reads the same both ways.
          const twins = act === "merge" && named(graph, args["id"]) === named(graph, args["into"]);
          const said = (id: unknown) => (twins ? `${named(graph, id)} (${String(id)})` : named(graph, id));
          // What a merge drops is said with it: the kept record's own value of a relation of one stays (Roadmap f-merge-keeps-target-links).
          const dropped =
            act === "merge"
              ? droppedByMerge(graph, definition.edges as Readonly<Record<string, EdgeDeclaration>> | undefined, String(args["id"]), String(args["into"]))
                  .map((one) => {
                    // Two linked records of one name are told apart by id, or the sentence drops what it keeps.
                    const [dropped, kept] = [one.dropped, one.kept].map((node) => labelOf(schema.tryDefinition(node.kind), node as never));
                    const link = (label: string | undefined, node: { id: string }) => (dropped === kept ? `${label} (${node.id})` : label);
                    return `its ${relationInPassing(one.relation)} ${link(dropped, one.dropped)} (${said(args["into"])} keeps ${link(kept, one.kept)})`;
                  })
                  .join(" and ")
              : "";
          return `${verb} ${said(args["id"])}${act === "merge" ? ` into ${said(args["into"])}` : ""}${dropped ? `, dropping ${dropped}` : ""}${files ? ` and its ${files} file${files > 1 ? "s" : ""}` : ""}`;
        },
        // Leave alone is a mark like archived, set and cleared by a patch: nothing when it is already so.
        apply: marks
          ? (ctx, args: Record<string, unknown>) => ctx.patchNode(String(args["id"]), { [LEFT_ALONE]: act === "leave-alone" ? true : undefined })
          : // `removeNode`, `archiveNode`, `unarchiveNode` or `mergeNode`, on the record (and the one it is merged into).
            (ctx, args: Record<string, unknown>) => (ctx[`${act}Node` as "removeNode"] as (id: unknown, into: unknown) => void)(args["id"], args["into"]),
      } as AnyMutationDefinition<S>);
    }
  }
  return derived;
}

/** Every act the framework derives for a declaration: the edits, then each kind's remove, archive, unarchive and merge, its repeats, and each relation's connect and disconnect. */
export function deriveMutations<S extends AnySchema>(
  schema: S,
  mutations: readonly AnyMutationDefinition<S>[],
): AnyMutationDefinition<S>[] {
  return [...deriveEditMutations(schema, mutations), ...perKind(schema, mutations), ...deriveRepeatMutations(schema, mutations), ...deriveRelationMutations(schema, mutations)];
}
