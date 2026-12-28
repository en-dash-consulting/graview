import type { z } from "zod";
import type { Primitive } from "../graph/primitives.js";
import type { GraphEdge, GraphReader } from "../graph/types.js";
import type { AnySchema, KindOfSchema, NodeOfSchema } from "../schema/schema.js";

/**
 * What a mutation is handed. Reads go through a tracked reader so the op log
 * records causality; writes go out as primitives so every op has an inverse.
 */
/** Who is running an act, as themselves: what `MutationContext.by` says. */
export interface ActingSeat {
  readonly kind: string;
  readonly id?: string | undefined;
  readonly name?: string | undefined;
  readonly roles: readonly string[];
  /** The host's own seat, acting for nobody (`isSystem`). */
  readonly system?: boolean;
  /** For an agent acting for a person: that person, by id and name, as the seat was handed them. */
  readonly person?: { readonly id?: string; readonly name?: string } | undefined;
  /** Somebody who never joined the app: a visitor, the shared signed-out seat, or an agent acting for either (Graview HQ feature:f-talk-to-the-app). */
  readonly visitor?: boolean;
  /** For a visitor: whom their own talk is kept under, one visitor apart from every other (`visitorAskerOf`); unsaid for a shared seat that names no visitor. */
  readonly visitorAsker?: string;
  /** On a shared link and not a member, or an agent acting for one (`Principal.linkVisitor`): held to Talk's visitor limits, yet signed in as themselves. */
  readonly linkVisitor?: boolean;
}

export interface MutationContext<S extends AnySchema> {
  readonly graph: GraphReader<NodeOfSchema<S>>;
  readonly schema: S;
  /**
   * The id of the seat this act is run by — the person, for an agent acting
   * for one; their record of the people kind, where they have one. What a
   * document act's `$me` reads. Undefined for a seat with no id.
   */
  readonly me?: string | undefined;
  /**
   * WHO IS ACTING, AS THEMSELVES (Graview HQ feature:f-chat-rooms): the
   * seat's kind, id and name — an agent as itself, never the person it acts
   * for — and the roles it acts with, bounded by that person's. What a
   * message's author is, and what a room's `post` and `moderate` read.
   * Undefined for a call that names nobody.
   */
  readonly by?: ActingSeat | undefined;
  /** When the act is run, an ISO instant from the store's clock: what a message's `at` is. */
  readonly now?: string | undefined;
  /** @internal The day the store holds for the act (`holdRulesDay`): its own day, where it has one, and the instant it was held at. What a document act's `$today` and condition read; absent, its own clock. */
  readonly heldDay?: HeldDay | undefined;
  /**
   * WHETHER THE ACTING SEAT MAY ATTACH A STORED PICTURE (Graview HQ
   * feature:f-chat-pictures), by its href: the host's `mayAttach` where it
   * handed the store one, else whether this page's own upload answered it
   * this session (`uploadedHere`). Undefined, nothing may be attached.
   */
  readonly mayAttach?: ((href: string) => boolean) | undefined;
  addNode(node: NodeOfSchema<S>): void;
  /** Removes a node together with every edge touching it. */
  removeNode(id: string): void;
  patchNode(id: string, fields: Record<string, unknown>): void;
  /**
   * Sets a record aside (FR-173): its fields, links and history kept, and
   * it out of lists, the Scene, counts, computed fields and rules. Nothing
   * when it is archived already.
   */
  archiveNode(id: string): void;
  /** Brings an archived record back. Nothing when it is not archived. */
  unarchiveNode(id: string): void;
  /**
   * Merges two records that are one thing (FR-173): the kept one (`into`)
   * takes the duplicate's links, and the duplicate is archived, its op
   * saying `mergedInto`. Undone as one, like any act.
   */
  mergeNode(duplicate: string, into: string): void;
  addEdge(edge: GraphEdge): void;
  /** Takes a link out, named by its own id or by its ends, and returns it as it was taken out: its own id and data with it. */
  removeEdge(edge: GraphEdge): GraphEdge;
  /** Replaces every `kind` edge arriving at `to` with one from `from`. */
  setSingleSource(kind: string, to: string, from: string): void;
  /**
   * A deterministic, collision-free id derived from a label. `from` is the
   * record the label was worked out from, where it was not an argument: a
   * label that quotes one of its fields some sight keeps from a role is not
   * minted from, as one that quotes such an argument is not (Roadmap
   * f-field-sight) — the id is minted from `prefix`, the kind's name.
   */
  freshId(label: string, prefix?: string, from?: Readonly<Record<string, unknown>>): string;
  /** Raw escape hatch — prefer the helpers above. */
  emit(primitive: Primitive): void;
}

export interface MutationDefinitionSpec<S extends AnySchema, I extends z.ZodType> {
  readonly input: I;
  /** Short human title, e.g. "Reassign run". */
  readonly title?: string;
  readonly description?: string;
  /**
   * Node kinds this mutation acts on, and the argument the subject binds to.
   * This is the seam that makes affordances derivable: given a selection of
   * `duty` nodes, every mutation whose subject accepts `duty` is legal.
   */
  readonly subject?: {
    readonly kinds: readonly KindOfSchema<S>[] | "*";
    readonly arg: string;
  };
  /**
   * True when applying this loses something a person made — a node removed,
   * work dropped, an edge severed for good. The interface lists these after
   * everything else and marks them; an agent seat inherits the same order.
   * Absent means safe, which is the common case and the safe default to get
   * wrong: an unmarked destructive mutation is merely unranked, a marked
   * safe one is merely over-cautious.
   */
  readonly destructive?: boolean;
  /**
   * True when running this loses nothing a person made: it removes no
   * record, severs no link, is not destructive, and writes over no value a
   * person typed — a pick (a choice, a yes or no), a time it stamps and a
   * record it makes lose nothing. The positive mark `destructive` is not:
   * what a host may offer in one tap, without asking. A document's act has
   * it worked out (its `"losesNothing"` overrides it, and `graview check`
   * warns of a declared true the act contradicts); a mutation written in
   * TypeScript says it, since its `apply` cannot be read. Absent means not
   * known, which is the safe reading.
   */
  readonly losesNothing?: boolean;
  /**
   * True when running this twice with the same arguments changes nothing
   * the first run did not: setting a status, writing a field, removing a
   * record. Read by an agent seat as MCP's `idempotentHint`, so a model may
   * retry it safely. Absent means not known to be, which is the safe
   * reading — an act that makes a record makes another each time.
   */
  readonly idempotent?: boolean;
  /**
   * Node kinds this mutation brings into existence.
   *
   * The other half of the affordance seam. `subject` answers "what can I do
   * WITH this thing"; `creates` answers the question an empty kind card
   * poses — "how does the first one get here". Declared rather than
   * inferred, because what `apply` adds is not statically knowable, and the
   * empty state is exactly where a wrong guess would strand someone.
   *
   * An act that declares this also takes an optional `id` argument the
   * framework adds: the id of the node it makes, when the caller has one —
   * a seed being synced, an agent that will refer to the node in its next
   * call. `freshId` hands it out first; an id already in the graph is
   * refused by name rather than quietly suffixed.
   */
  readonly creates?: readonly KindOfSchema<S>[];
  /**
   * Edge kinds this mutation makes, and edge kinds it breaks.
   *
   * The seam that lets a LINE offer its own actions: select the drawn edge
   * and every mutation that declares its kind derives an offer, endpoints
   * prefilled by matching argument kinds. Declared, like `creates`, because
   * what `apply` does to edges is not statically knowable.
   */
  readonly connects?: readonly string[];
  readonly severs?: readonly string[];
  /**
   * How this act reads from the OTHER end of the tie.
   *
   * An act that declares what it connects or severs is offered from either
   * endpoint — standing on a person, "take this one off the run" is the
   * natural thing to say. The button there was labeled with `title`, which
   * is written from the subject's side: "Hand it to someone", offered on the
   * person, reads as handing the PERSON to someone.
   *
   * Declared rather than derived, for the reason `connects` is: an edge's
   * `inverse` gives the relation's two readings but not the verb, and a
   * guessed verb on a control that changes the graph is the wrong place to
   * be nearly right. `graview check` warns `act-without-far-end-reading`
   * when an act is offerable from an end it has no words for, naming that
   * end — the same warning shape as `edge-without-inverse`.
   */
  readonly fromTheOtherEnd?: string;
  /**
   * Fields of the SUBJECT this mutation writes.
   *
   * The declared answer to "what changes this field", which the in-place
   * edit and the derived edit act both read. Without it the framework
   * guesses from names — an input argument called exactly like a field
   * writes that field — which is right for `rename(label)` and blind to
   * `finish()` setting `done`. Declared, the guess is replaced rather than
   * added to: a mutation that says what it writes is believed about it, and
   * only about it.
   */
  readonly writes?: readonly string[];
  /**
   * Fields of records OTHER than the subject this mutation writes, by kind:
   * a document act's `setsOther` (FR-115), or a `set` on the record at an
   * end of a link it makes. Not the subject's, so not in `writes`; but a
   * field another act sets is not one a derived edit offers freely
   * (`fieldWriters` counts these).
   */
  readonly writesOther?: Readonly<Record<string, readonly string[]>>;
  /**
   * Fields this mutation carries to the records its subject is already
   * linked to, by relation: a document act's `setsLinked` (Roadmap
   * f-acts-update-linked). The store judges each far record's own edit
   * before the act runs, and refuses the act naming the first record the
   * principal may not change. The far kind's own edit still offers the
   * field: the act carries a value to it, which is not a named step.
   */
  readonly writesLinked?: Readonly<Record<string, readonly string[]>>;
  /**
   * The relations of the record this mutation makes that it may link as it
   * makes it, with the kind it makes: each an optional argument of the
   * relation's name, the record at the far end, and the connect act it is
   * judged as (Graview HQ feature:f-add-acts-take-links). Not in
   * `connects`, which says what it links on records that already stand.
   * The store judges each one given as that act would be judged, and
   * refuses the act with that act's refusal.
   */
  readonly linksMade?: { readonly kind: string; readonly acts: Readonly<Record<string, string>> };
  /**
   * Fields of its subject this act does not take because another act
   * writes them, by field: the acts that do. A derived edit carries it, so
   * an edit given `whatToDo` is refused with "whatToDo is set by
   * set-verdict" rather than only the arguments it takes.
   */
  readonly writtenBy?: Readonly<Record<string, readonly string[]>>;
  /**
   * Arguments that take `null` to clear the field they write (Roadmap
   * f-partial-dates): a derived edit's fields a record may be without.
   * `null` reaches `apply` as `null`, past the input's own parse, so the
   * input and its tool schema stay the field's own.
   */
  readonly clearable?: readonly string[];
  /**
   * Fields of the SUBJECT this mutation sets to a fixed value, whatever it
   * is told: `mark-fixed` sets `status` to `"fixed"`. A named step, read as
   * one — a status board offers it as the move to that value's column
   * (FR-108). A document's act has it worked out from its `sets`; a
   * mutation written in TypeScript says it, as it says `writes`.
   */
  readonly sets?: Readonly<Record<string, string | number | boolean>>;
  /**
   * Fields of the SUBJECT this mutation stamps with the time it runs: a
   * document act's `$now` or `$today`. Not a change of its own: an act
   * whose `sets` already hold, and that would only stamp these again, is
   * answered `unchanged` by `mayRun` (`@graview/core/seat`).
   */
  readonly stamps?: readonly string[];
  /**
   * Node KINDS this mutation's own logic reads — what `apply` and
   * `describe` look at in the graph beyond the records it is handed.
   *
   * Declared, like `writes`, because a TypeScript body cannot be read
   * without running it. `graview check` warns when a role that may run the
   * act may not see a kind it reads (`act-reads-hidden-kind`, FR-105): run
   * by that seat, the act reads under its sight and judges as though there
   * were none of them. A document's act needs no such list — its condition,
   * its refusal and its effects are read for it.
   */
  readonly reads?: readonly string[];
  /**
   * The app saying "this is the act of this product". A pinned mutation
   * ranks above its unpinned peers wherever actions are offered — never
   * above a rule's repairs, never out of the destructive tail — and sits
   * in the menu's head section. A person's own pins, made from the menu,
   * outrank the app's.
   */
  readonly pinned?: boolean;
  /**
   * Whether this act's own rule lets it run on a record now, asked without
   * its other arguments: a document act's `allowedWhen` (false where the
   * rule cannot be judged without them). Read where the act lends its
   * permission to something that never runs it — typing into a field it
   * writes (`type-text`) — so a field the act has locked ("only while the
   * ticket is open") is locked to typing too. Absent, the act is asked by
   * running it on the record with the field's own value, writing nothing:
   * an `ActRefusal` not `invalid` locks typing. Say it here where the rule
   * in `apply` reads an argument a keystroke does not hand it, and the act
   * is believed rather than run.
   */
  allowedOn?(graph: GraphReader<NodeOfSchema<S>>, subject: string): boolean;
  /**
   * A document act's condition (`allowedWhen`), as data: its parsed
   * expression, and the one judgment its `apply` throws on — the words that
   * refuse it on a record with these arguments, or undefined where it holds
   * (it throws an `ActRefusal` where it cannot be judged). What `mayRun`
   * (`@graview/core/seat`) judges part of a call by.
   */
  readonly condition?: {
    readonly expr: unknown;
    refusedBy(graph: GraphReader, subject: NodeOfSchema<S>, args: Record<string, unknown>): string | undefined;
  };
  /**
   * THE ACT IS DONE AS THE SEAT'S OWN RECORD: a document act that says `$me`,
   * or a code act that says so here. Not offered to a seat whose profile has
   * no person and can have none (`Store.permittedMutations`). A code act that
   * reads `ctx.me` without saying so is offered, since nothing can tell before
   * it runs, and refused in the same words when it reads it.
   */
  readonly doneAsMe?: true;
  /**
   * THE HOST'S ACT (Graview HQ feature:f-host-backed-kinds): its name in the
   * host's manifest. The act changes records the host keeps, which only the
   * host's own acts do; nothing here runs it without the host.
   */
  readonly host?: string;
  /** The kind the host's act is about: its record's (`on`), or the kind it makes one of (`creates`), when it is on none. */
  readonly hostKind?: string;
  /** Who may run the host's act: a person on the app's page, an agent, or both. Said with `host`; a person alone when unsaid. */
  readonly by?: readonly ("person" | "agent")[];
  /** One-line description of a concrete application, for previews and logs. */
  describe?(args: z.infer<I>, graph: GraphReader<NodeOfSchema<S>>): string;
  apply(context: MutationContext<S>, args: z.infer<I>): void;
}

export interface MutationDefinition<
  S extends AnySchema = AnySchema,
  Name extends string = string,
  I extends z.ZodType = z.ZodType,
> extends MutationDefinitionSpec<S, I> {
  readonly name: Name;
  /**
   * Set by the framework on a mutation it derived rather than an app
   * declared: the per-kind edit act, or the per-kind remove act. An edit's
   * permission resolves through the declared acts that already write or
   * create the kind; a remove's through the acts that create it — who may
   * bring a thing into being may take it out — so a policy needs no second
   * list for either.
   */
  readonly derived?: { readonly kind: string; readonly act: DerivedAct; readonly relation?: string };
}

/** The acts the framework gives every kind: edit and remove, and archive, unarchive and merge (FR-173); and every relation of a kind, connect and disconnect (`relation` names it). */
export type DerivedAct = "edit" | "remove" | "archive" | "unarchive" | "merge" | "leave-alone" | "allow-tidying" | "skip" | "detach" | "split" | "connect" | "disconnect";

export type AnyMutationDefinition<S extends AnySchema = AnySchema> =
  MutationDefinition<S, string, z.ZodType>;

/** A concrete, ready-to-apply mutation: a name plus validated arguments. */
export interface MutationCall<Name extends string = string> {
  readonly name: Name;
  readonly args: Record<string, unknown>;
  /**
   * The id a client minted on its own for the record this call makes, when
   * it applied the call first (Roadmap f-1-0-client-ids): a hint, never a
   * demand. The store makes the record under it when it is free, and mints
   * as ever when it is not — and a later call of the same change naming it
   * then names the record the store made. An `id` argument is the demand.
   */
  readonly mintedHint?: string;
}

/** The day a store holds while an act runs on a port's working set: the store's own day, where it has one, and the instant it was held at. */
export interface HeldDay {
  readonly days: string;
  readonly today: string | undefined;
  readonly at: number;
}
