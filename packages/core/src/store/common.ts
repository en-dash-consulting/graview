import { untouched } from "../graph/touched.js";
import { GraphError } from "../graph/graph.js";
import type { Primitive } from "../graph/primitives.js";
import type { InvariantDefinition, Violation } from "../invariants/types.js";
import { nearestAct } from "../mutations/act-spelling.js";
import type { KeptFar } from "../ops/log.js";
import type { Author, Operation } from "../ops/types.js";
import { boundPersonOf, chainMade, chainOf, profileOf } from "../permissions/policy.js";

import type { Principal, Refusal } from "../permissions/types.js";
import type { AnySchema } from "../schema/schema.js";
import type { LinkWrite, PastPoint, Store } from "../store.js";

/*
 * WHAT THE STORE'S MODULES SHARE (`../store.ts` and `./*.ts`): the helpers,
 * markers and errors written beside the class, each as it was. What a host
 * reads of them `../store.ts` exports again, under the same names.
 */

/**
 * A SEAT AS AN OP KEEPS IT: everything but the record it came in on
 * (`Principal.credential`, Graview HQ feature:f-principal-names-its-grant),
 * which is the host's to hand the store for this request alone and no
 * reader's to be told. The seat itself when it names none.
 */
/** An op with its author as an op keeps it (`keptAuthor`): what an op built elsewhere, judged as the seat whole, is written as. */
export const keptAuthorOn = (op: Operation): Operation => {
  const author = keptAuthor(op.author);
  return author === op.author ? op : { ...op, author };
};

export function keptAuthor<A extends Author>(author: A): A {
  return chainMade(author, (one, person) => {
    const seat = one as A & { readonly credential?: unknown };
    if (seat.credential === undefined && person === seat.onBehalfOf) return one;
    const { credential: _credential, ...rest } = seat;
    return (person === undefined || person === null ? rest : { ...rest, onBehalfOf: person }) as unknown as A;
  });
}

/** A change asked of a store of the past (Roadmap f-playback): the past is read, never changed. */
/** What a read-only store answers every call with (`StoreOptions.readOnly`). */
export const readOnlyRefusal = (mutation: string): Refusal => ({ mutation, wouldNeed: [], message: "Nothing can be changed here.", readOnly: true });

export class PastError extends GraphError {
  constructor(at: PastPoint) {
    super(`This is the app as it stood${at.at ? ` at ${at.at}` : " at the start"}: the past is read, never changed`);
    this.name = "PastError";
  }
}

/** Who wrote each link a checkpoint's records hold, link by link (`@graview/core/linked` fills it): kept beside the fields' writers, `<field>\u0000<value>`. */
export const LINK_WRITERS: { behind?: (store: Store<AnySchema>, nodes: readonly { readonly id: string; readonly kind: string }[]) => Record<string, Record<string, string>> } = ((globalThis as Record<symbol, object | undefined>)[Symbol.for("@graview/core:link-writers")] ??= {}) as never;

/** Where a store keeps, while it gathers a change's links or applies with the host's answers, those links or answers (`askLinks`, `@graview/core/linked`). Private to this module and the one that asks. */
export const LINK_STATE: unique symbol = Symbol("graview.store.links") as never;

/** One link's key: who writes it, by which relation, to which far record — asked once per change, however many records it is written on (an id minted when the change lands may differ from its rehearsal's). */
export const linkWriteKey = (link: LinkWrite): string => JSON.stringify([link.writer.kind, link.writer.id ?? null, link.writer.onBehalfOf?.id ?? null, link.record.kind, link.relation, link.ref.address, link.ref.kind, link.ref.id]);

/** The sentence a link is refused in when its host's answer is not in yet: `apply` cannot wait for one, and a host hands its answers in (`ApplyOptions.links`, `askLinks`). */
export const LINK_UNCHECKED = "it was not checked before the change";

/** Why a link to the host's records is refused where the host was not asked of it. */
export const HOST_LINK_UNCHECKED = "it is a record this app's host keeps, and only the server that holds the host links one";

/**
 * WHERE A CHANGE FROM ANOTHER APP IS KEPT (`far:<key>`, Graview HQ
 * feature:f-far-act-made-once-everywhere): the batch a far act's door names
 * (`ApplyOptions[FAR_BATCH]`, `SuggestOptions[FAR_BATCH]`), so one key is
 * made once. A batch in that space is named only through this; a caller's
 * own `batch` is never one (`isFarBatch`).
 */
export const FAR_BATCH: unique symbol = Symbol("graview.store.far-batch") as never;

/** What a checkpoint keeps of the changes from other apps behind it (`Epoch.far`), where the module that keeps them is loaded (`@graview/core/linked`, wherever a far act's door is). */
export const FAR_KEPT: { behind?: (ops: readonly Operation[], carried: Readonly<Record<string, KeptFar>> | undefined) => Record<string, KeptFar> } = ((globalThis as Record<symbol, object | undefined>)[Symbol.for("@graview/core:far-kept")] ??= {}) as never;

/** Whether a batch is a change from another app's (`far:<key>`): kept apart from every batch a caller names. */
export const isFarBatch = (batch: unknown): batch is string => typeof batch === "string" && batch.startsWith("far:");

/** The batch a preview's ops are under when it was given none: no store mints it. */
export const PREVIEW_BATCH = "preview";

/** `{ [key]: value }` where the value is said, and nothing where it is not: an optional key left off rather than undefined. */
export const given = <K extends string, V>(key: K, value: V | undefined) => (value === undefined ? {} : { [key]: value }) as { readonly [P in K]?: V };

/** A call's arguments written out the same however their keys were ordered: what says two calls ask the same. */
export const canonicalArgs = (value: unknown): string =>
  JSON.stringify(value, (_, one: unknown) => (one && typeof one === "object" && !Array.isArray(one) ? Object.fromEntries(Object.keys(one).sort().map((key) => [key, (one as Record<string, unknown>)[key]])) : one)) ?? "";

/** A record an act adds, without what it said of when it was made and touched: the op that lands it says that (`touched.ts`). */
export const madeBare = (primitive: Primitive): Primitive => (primitive.op === "add-node" ? { ...primitive, node: untouched(primitive.node) } : primitive);

/** What a host hands as an op, without what it says of when a record was made or touched, an add's or a removal's: the framework's own ops say that. */
export const hostBare = (primitive: Primitive): Primitive => (primitive.op === "add-node" || primitive.op === "remove-node" ? { ...primitive, node: untouched(primitive.node) } : primitive);

export const HUMAN: Author = { kind: "human" };

/** The host itself, which sees what it keeps: the principal a question is asked as when no seat is named. */
export const SYSTEM: Principal = { kind: "system" };

/** Who turns a module off or on: the workspace itself, `system · modules` (FR-12). */
export const MODULES_AUTHOR: Author = { kind: "system", id: "modules", name: "Modules" };

/**
 * WHETHER UNDOING AN OP PUTS BACK EXACTLY WHAT IT TOOK (FR-28).
 *
 * An op that was not an act — a repair from `repairPlan`, a migration, a
 * host's own change through `applyPrimitives` — is undone by putting the
 * records back as they were, even a record that no longer fits: undoing a
 * repair means the misfit returns, and `validateGraph` says so again. The
 * undo of an ACT is itself a change within the declaration, and is held to
 * it like any write: one whose inverse the current declaration refuses is
 * refused, and says why.
 */
export const putsBack = (op: Operation): boolean => op.mutation === null && op.undoes === undefined;

/**
 * A violation's identity across judgments: the rule, what it is about, and
 * what it says. A rule that says its line breaks once per record, so with
 * a line it is the rule and the record: the values the line found, which
 * an act that leaves the rule broken may change, are not who it is (FR-159).
 * `shaped` names those rules for a judgment that has no lines yet — the
 * words not fetched, or one that could not be worked out — so a problem is
 * the same problem before the words arrive and after (`shapedRules`).
 */
export function violationKey(v: Violation, shaped?: ReadonlySet<string>): string {
  return `${v.invariant}|${v.subjectId ?? ""}|${v.line || shaped?.has(v.invariant) ? v.label : v.message}`;
}

/** Every rule, as `violationKey` reads its `shaped`: a problem known by its rule, its record and its name. */
/** The derived acts that take a record out or fold it away: riding the making of a kind, they reach only what the principal made (W-201). */
export const UNMAKING: ReadonlySet<string> = new Set(["remove", "archive", "unarchive", "merge"]);

export const EVERY_RULE = { has: () => true } as unknown as ReadonlySet<string>;

/** The rules that have a shape, by name: what `violationKey` keys by the rule and the record. */
export const shapedRules = (rules: readonly Pick<InvariantDefinition, "name" | "shape">[]): ReadonlySet<string> => new Set(rules.filter((rule) => rule.shape).map((rule) => rule.name));

/**
 * WHAT A CHANGE BROKE AND MENDED: the problems after it that were not
 * before, and those before that are not after, each known by its
 * `violationKey` — a problem judged before the words arrived is the same
 * problem after.
 */
export function problemsMoved(rules: readonly Pick<InvariantDefinition, "name" | "shape">[], before: readonly Violation[], after: readonly Violation[]) {
  const shaped = shapedRules(rules);
  const key = (v: Violation) => violationKey(v, shaped);
  const was = new Set(before.map(key));
  const is = new Set(after.map(key));
  const introduces = after.filter((v) => !was.has(key(v)));
  const resolves = before.filter((v) => !is.has(key(v)));
  if (introduces.length === 0 || resolves.length === 0) return { introduces, resolves };
  /*
   * REWORDED IS NOT MENDED (the ninth walk, W-191). A rule that is a
   * function says its count in its message — "not opened for 22 days" —
   * so the day turning, or an act that leaves it broken, rewords it. The
   * same rule about the same record under the same name, said differently,
   * is the problem it was: paired off one for one, it is neither made nor
   * mended.
   */
  // Who a problem is when its words are set aside: its rule, its record and its name, as a rule with a line is known.
  const who = (v: Violation) => v.subjectId && violationKey(v, EVERY_RULE);
  // Each mended problem's who, until a reworded one is paired off with it (null).
  const left: (string | undefined | null)[] = resolves.map(who);
  return {
    introduces: introduces.filter((v) => {
      const at = who(v) ? left.indexOf(who(v)) : -1;
      return at < 0 || ((left[at] = null), false);
    }),
    resolves: resolves.filter((_, at) => left[at] !== null),
  };
}

/**
 * The unit of the framework an app holds: a graph, the log it folds from,
 * the mutations that may touch it and the invariants that judge it.
 *
 * Human and agent edits go through exactly the same path, which is why an
 * agent's work needs no bespoke observability layer — it produces the same
 * diff a human edit does, carrying the same attribution.
 */
/**
 * An op a store could not take: its primitives do not fit the graph (a node
 * it patches is not there, an edge to nowhere, a field the schema refuses).
 * Nothing it was handed has landed — the store is as it was — and `op` says
 * which one, with the graph's own error as `cause`.
 */
export class ReceiveError extends Error {
  constructor(
    readonly op: Operation,
    cause: unknown,
  ) {
    super(`Op "${op.id}" (${op.intent}) could not be applied: ${cause instanceof Error ? cause.message : String(cause)}`, { cause });
    this.name = "ReceiveError";
  }
}

/**
 * A CALL NAMES AN ACT THE APP DOES NOT HAVE. Its message lists every act
 * the store has, for the developer reading it; `mutation` is the name the
 * call gave, so a surface that tells a person can say only that (FR-46).
 */
export class UnknownMutationError extends GraphError {
  /** The act the name most nearly says, when one does: what a refusal asks "did you mean …?" of. */
  readonly nearest: string | undefined;
  constructor(
    readonly mutation: string,
    registered: readonly string[],
  ) {
    const nearest = nearestAct(mutation, registered);
    super(`Unknown mutation "${mutation}"${nearest ? ` — did you mean "${nearest}"?` : ""}`, `Registered: ${registered.join(", ") || "(none)"}`);
    this.name = "UnknownMutationError";
    this.nearest = nearest;
  }
}

/** The batch each op was in, by op id: what an undo replayed after them reads its targets' batches from. */
export const batchesOf = (ops: readonly Operation[]): ReadonlyMap<string, string> => new Map(ops.map((op) => [op.id, op.batch]));

/**
 * A tag nobody else's store is using, for this store's batch ids. Drawn
 * from the platform's random source where there is one, which every page
 * and Node 22 has.
 */
/** The most seats `kindsKeptFrom` keeps an answer for at once: past it, the answers kept are let go and worked out again as asked. */
export const KEPT_KINDS_SEATS = 64;

/**
 * THE SEAT A KEPT-KINDS ANSWER IS FOR: exactly what working it out reads of
 * a principal — its kind, its id, its roles, the profile it is judged by
 * (`profileOf`'s reading, not the fields it reads that from), and the same
 * of whom it acts for — each read by name, never the principal serialized
 * whole, and roles in one order. What it does not read (a session, a
 * display name, which visitor of a shared seat) is no part of it, so a seat
 * every visitor shares is one entry. Only strings are said: a kind, an id
 * or a role that is anything else, or a seat past eight deep, has no key,
 * and its answer is worked out each time and kept for nobody.
 */
export function keptKindsSeat(principal: Principal, depth = 0): string | undefined {
  if (typeof principal !== "object" || principal === null) return undefined;
  // Down the chain of agents it acts for, eight deep at most with its bounds.
  const chain = chainOf(principal);
  if (!chain || depth + chain.length > 9) return undefined;
  // No one to act for, as `actingAs` reads it, absent or null; said apart, since `isSystem` asks which.
  const end: unknown = chain[chain.length - 1]!.onBehalfOf;
  // Anything else where a seat would be has no key.
  if (end !== undefined && end !== null) return undefined;
  let behind: string | undefined = end === null ? "null" : "absent";
  for (let at = chain.length - 1; at >= 0 && behind !== undefined; at -= 1) behind = seatKeptAs(chain[at]!, depth + at, behind);
  return behind;
}

/** One seat of a chain as `keptKindsSeat` keys it, with the key of whom it acts for (`behind`). */
function seatKeptAs(principal: Principal, depth: number, behind: string): string | undefined {
  if (typeof principal !== "object" || principal === null) return undefined;
  const kind: unknown = principal.kind;
  const id: unknown = principal.id;
  const given: unknown = principal.roles;
  if ((kind !== undefined && typeof kind !== "string") || (id !== undefined && typeof id !== "string")) return undefined;
  if (given !== undefined && (!Array.isArray(given) || !given.every((role) => typeof role === "string"))) return undefined;
  const roles = given === undefined ? null : [...new Set(given as readonly string[])].sort();
  const profile = profileOf(principal);
  // And the record the store bound it to (`seatedIn`, read before this is asked): a binding and its undo are two seats.
  // And the seat bounding it (`Principal.boundBy`): a bounded seat is never the seat alone.
  const within = principal.boundBy === undefined ? null : depth < 8 ? keptKindsSeat(principal.boundBy, depth + 1) : undefined;
  if (within === undefined) return undefined;
  // And whether it is a visitor, a shared seat or one on a link (`admitsSeat`): never the member's answer. Which visitor of a shared seat is no part of it.
  const visiting = [principal.shared === true, principal.linkVisitor === true];
  return JSON.stringify([kind ?? null, id ?? null, roles, profile ? [profile.id, profile.name] : null, boundPersonOf(principal) ?? null, behind, ...visiting, ...(within === null ? [] : [within])]);
}

/** The most a store counts its own batches to: as wide as a server takes a client's (`batch:<tag>:<n>`, `n` up to 12 digits). Past it, it mints under a tag of its own drawn again. */
export const MOST_OWN_BATCH = 999_999_999_999;
/** The most a store counts its own op ids to (`op<n>`, `n` up to 15 digits), an exact number with room to spare. Past it, it mints `op<tag>-<n>` under a tag drawn again. */
export const MOST_OWN_OP = 999_999_999_999_999;

/** The count a batch is of a store's own, minted under `tag` (`<kind>:<tag>:<n>`, `n` up to 12 digits); 0 for any other. */
export function ownBatchCount(tag: string | undefined, batch: unknown): number {
  if (tag === undefined || typeof batch !== "string") return 0;
  const parts = batch.split(":");
  return parts.length === 3 && parts[1] === tag && /^\d{1,12}$/.test(parts[2]!) ? Number(parts[2]) : 0;
}

export function storeTag(): string {
  const random = (globalThis as { crypto?: { getRandomValues?: (array: Uint8Array) => Uint8Array } }).crypto;
  const bytes = new Uint8Array(6);
  if (random?.getRandomValues) random.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return [...bytes].map((byte) => byte.toString(36).padStart(2, "0")).join("");
}

/** Whether anything in a parsed expression calls `now()`. */
export const callsNow = (value: unknown): boolean => typeof value === "object" && value !== null && (((value as { t?: unknown }).t === "call" && (value as { fn?: unknown }).fn === "now") || Object.values(value).some(callsNow));

/**
 * WHETHER A STORE'S RULES MAY ANSWER OTHERWISE WITH NOTHING BUT THE TIME OF
 * DAY MOVED: one calls `now()`, or is written in code and says it reads the
 * clock (its body cannot be read), or the app works a computed field out
 * with `now()`, which any rule may read. Over-counting is safe: such a
 * store judges its rules fresh each time, as every store once did. A rule
 * reading `today()` alone is not one: the day is part of what
 * `Store.violations` keys on.
 */
export const readsTheTimeOfDay = (schema: AnySchema, rules: readonly InvariantDefinition[]): boolean =>
  /\bnow\s*\(/.test(JSON.stringify([schema.computed, schema.definitions.map((definition) => (definition as { computed?: unknown }).computed)])) ||
  rules.some((rule) => rule.readsTheClock || callsNow([rule.shape?.require, rule.shape?.when, rule.shape?.covers, rule.shape?.says]));

/**
 * A process in development: one whose `NODE_ENV` says neither production
 * nor test. A page has no `process`, and a production host sets it, so
 * neither is told what only a developer can act on.
 */
export function inDevelopment(): boolean {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;
  return env !== undefined && env["NODE_ENV"] !== "production" && env["NODE_ENV"] !== "test";
}

/**
 * PUTS THE METHODS A MODULE WRITES FOR A CLASS ON ITS PROTOTYPE, as the class
 * body would have: each its own name, writable and configurable, and not
 * enumerable (a class's methods never are; an object's own are).
 */
export function methodsOn(owner: { readonly prototype: object }, ...written: readonly object[]): void {
  for (const methods of written) for (const [name, method] of Object.entries(Object.getOwnPropertyDescriptors(methods))) Object.defineProperty(owner.prototype, name, { ...method, enumerable: false });
}
