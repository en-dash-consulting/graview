import { labelOf } from "../schema/define-node.js";
import type { AnySchema } from "../schema/schema.js";
import type { AnyNodeDefinition } from "../schema/types.js";
import type { Person } from "../who.js";
import { foldedAppOfSchema, unfoldedApp } from "./kind.js";
import { holderOf, isPersonaKind, ownersOf, type PersonaRecord } from "./persona.js";
import { MESSAGE_KIND } from "./shape.js";

/*
 * WHO CAN BE NAMED IN CHAT, AND WHOM NAMING THEM TELLS (Graview HQ
 * feature:f-mention-any-marked-kind-and-act-as).
 *
 * `@` offers the people (the kind marked `people`), the app's personas
 * (`persona`) and every record of a kind an author marked `mentionable`,
 * each badged by what it is. Whom a mention of a record reaches is said by
 * the mention resolvers: those a developer or a host registered
 * (`registerMentionResolver`), asked first, then the framework's own — a
 * person reaches that person; a persona whoever acts as it now, else its
 * owner; any other record the people it is linked to (a role its holders,
 * a team its members). Naming a record grants nothing: a mention only tells.
 *
 * AN APP THAT DECLARES NO PEOPLE (Graview HQ
 * feature:f-at-offers-an-apps-members): the members its host knows are
 * offered in their place, from the directory a page is handed (`people` on
 * the mount) and a server is (`people` on the store handler), read the same
 * way in both, so whoever is offered is whoever is told.
 */

/** Whom a mention reaches: a person, by their record's id, or an agent's seat acting as a persona, and whom it acts for. */
export interface MentionReach {
  /** A person's record id; for an agent, its seat's id (`heldBy`). */
  readonly id: string;
  readonly name?: string;
  /** An agent's seat: the person it acts for, by record id, where it is known. */
  readonly agent?: { readonly for?: string };
}

/** Something a mention may name, as the `@` picker offers it. */
export interface Mentionable {
  readonly id: string;
  readonly name: string;
  /** The record's kind; none for a member the host named, who is no record of the app. */
  readonly kind?: string;
  /** What it is, in a word: "Person", "Agent", or its kind's noun ("Vendor", "Role"). */
  readonly badge?: string;
  /** The group the picker lists it under: the people, the agents, then each kind's plural. */
  readonly group?: "people" | "agents" | string;
  /** Whom naming it reaches, as the resolvers said when it was offered. */
  readonly reaches?: readonly MentionReach[];
}

/** What a resolver is handed beside the record: the graph as the reader is served it, the schema, the instant, and the resolvers after it. */
export interface MentionContext {
  readonly graph: MentionGraph;
  readonly schema: AnySchema;
  /** The instant a persona's claim is judged at, ISO. */
  readonly now: string;
  /** Whom the resolvers after this one say it reaches: what a resolver that only adds to the default asks. */
  readonly next: () => readonly MentionReach[];
}

/** The graph a mention is read against: a store's, or a seat's view of it. */
export interface MentionGraph {
  getNode(id: string): unknown;
  nodesOfKind(kind: string): readonly unknown[];
  out?(id: string, kind?: string): readonly unknown[];
  in?(id: string, kind?: string): readonly unknown[];
}

/** A record a mention named. */
export type MentionedRecord = { readonly id: string; readonly kind: string } & Readonly<Record<string, unknown>>;

/**
 * A MENTION RESOLVER: says whom a mention of a record reaches, or
 * `undefined` to leave it to the next. Registered with
 * `registerMentionResolver`; the framework's own come last.
 */
export interface MentionResolver {
  /** Its name, for whoever reads which resolver said what. */
  readonly name: string;
  reach(record: MentionedRecord, context: MentionContext): readonly MentionReach[] | undefined;
}

type NodeLike = { readonly id: string; readonly kind: string } & Record<string, unknown>;

const isPeople = (definition: AnyNodeDefinition | undefined): boolean => (definition as { readonly people?: boolean } | undefined)?.people === true;
const isMarked = (definition: AnyNodeDefinition | undefined): boolean => (definition as { readonly mentionable?: boolean } | undefined)?.mentionable === true;
const nameIn = (schema: AnySchema, node: NodeLike): string => labelOf(schema.tryDefinition(node.kind) as never, node as never).trim();
const asPerson = (schema: AnySchema, node: NodeLike): MentionReach => {
  const name = nameIn(schema, node);
  return { id: node.id, ...(name ? { name } : {}) };
};

/** A person reaches that person. */
export const PEOPLE_RESOLVER: MentionResolver = {
  name: "people",
  reach: (record, { schema }) => (isPeople(schema.tryDefinition(record.kind)) ? [asPerson(schema, record as NodeLike)] : undefined),
};

/** A persona reaches whoever acts as it now, else its owner. */
export const PERSONA_RESOLVER: MentionResolver = {
  name: "persona",
  reach(record, { graph, schema, now }) {
    if (!isPersonaKind(schema.tryDefinition(record.kind))) return undefined;
    const held = holderOf(record as unknown as PersonaRecord, now);
    // Only an agent holds a persona (`graview:act-as`): whoever holds it is told as an agent, for its person.
    if (held) return [{ id: held.seat, ...(held.name ? { name: held.name } : {}), agent: held.for !== undefined ? { for: held.for } : {} }];
    return ownersOf(graph, record.id)
      .filter((one) => isPeople(schema.tryDefinition(one.kind)))
      .map((one) => asPerson(schema, one as NodeLike));
  },
};

/** Any other record reaches the people it is linked to, either way: a role its holders, a team its members. */
export const LINKED_PEOPLE_RESOLVER: MentionResolver = {
  name: "linked-people",
  reach(record, { graph, schema }) {
    const linked = [...(graph.out?.(record.id) ?? []), ...(graph.in?.(record.id) ?? [])] as NodeLike[];
    const seen = new Set<string>();
    return linked.filter((one) => isPeople(schema.tryDefinition(one.kind)) && one["status"] !== "removed" && !seen.has(one.id) && seen.add(one.id)).map((one) => asPerson(schema, one));
  },
};

/** The framework's own resolvers, in the order they are asked, after every registered one. */
export const DEFAULT_MENTION_RESOLVERS: readonly MentionResolver[] = [PEOPLE_RESOLVER, PERSONA_RESOLVER, LINKED_PEOPLE_RESOLVER];

/** Resolvers registered for every app in this process, and for one app's schema. */
const EVERY_APP: MentionResolver[] = [];
const BY_APP = new WeakMap<object, MentionResolver[]>();

/** The schema an app was declared with, before the framework folded its rooms or a host's talk in: one key, however it was folded. */
function declaredSchemaOf(schema: AnySchema): object {
  const folded = foldedAppOfSchema(schema);
  return folded ? (unfoldedApp(folded).schema as object) : schema;
}

/**
 * REGISTER A MENTION RESOLVER: for one app (handed the app or its schema),
 * or for every app this process opens (handed none) — what a host plugs in
 * once. Asked before the framework's own, the latest first; answers the way
 * to take it out again.
 */
export function registerMentionResolver(resolver: MentionResolver, app?: { readonly schema: AnySchema } | AnySchema): () => void {
  const schema = app === undefined ? undefined : "definitions" in app ? (app as AnySchema) : (unfoldedApp(app as never) as { readonly schema: AnySchema }).schema;
  const list = schema === undefined ? EVERY_APP : (BY_APP.get(declaredSchemaOf(schema)) ?? []);
  if (schema !== undefined) BY_APP.set(declaredSchemaOf(schema), list);
  list.unshift(resolver);
  return () => {
    const at = list.indexOf(resolver);
    if (at >= 0) list.splice(at, 1);
  };
}

/** Every resolver asked for an app's schema, in order: its own, then every app's, then the framework's. */
export const mentionResolversOf = (schema: AnySchema): readonly MentionResolver[] => [...(BY_APP.get(declaredSchemaOf(schema)) ?? []), ...EVERY_APP, ...DEFAULT_MENTION_RESOLVERS];

export interface ReachOptions {
  /** The instant a persona's claim is judged at; now, unsaid. */
  readonly now?: string;
  /** The resolvers to ask in place of the app's (`mentionResolversOf`). */
  readonly resolvers?: readonly MentionResolver[];
}

/** WHOM A MENTION OF THIS RECORD REACHES, as the first resolver that answers says, each once. */
export function whomMentionReaches(record: MentionedRecord, graph: MentionGraph, schema: AnySchema, options: ReachOptions = {}): readonly MentionReach[] {
  const resolvers = options.resolvers ?? mentionResolversOf(schema);
  const now = options.now ?? new Date().toISOString();
  const ask = (from: number): readonly MentionReach[] => {
    for (let at = from; at < resolvers.length; at++) {
      const said = resolvers[at]!.reach(record, { graph, schema, now, next: () => ask(at + 1) });
      if (said !== undefined) return said;
    }
    return [];
  };
  const seen = new Set<string>();
  return ask(0).filter((one) => typeof one?.id === "string" && one.id !== "" && !seen.has(one.id) && seen.add(one.id));
}

/** What `mentionablesOf` reads beside the graph. */
export interface MentionablesOptions extends ReachOptions {
  /** The host's directory of people, offered where the app declares no people kind; ignored where it does. */
  readonly people?: readonly Person[] | undefined;
}

/** Whether the app declares who its people are: a kind marked `people`. */
export const declaresPeople = (schema: AnySchema): boolean => schema.definitions.some((one) => isPeople(one as AnyNodeDefinition));

/**
 * THE MEMBERS A HOST NAMES, AS `@` OFFERS THEM: a person unless the host
 * says not, an agent where it says so (`Person.mentionable`). Two of one
 * name are one entry that reaches both, as nothing typed tells them apart.
 */
function membersNamed(people: readonly Person[]): Mentionable[] {
  const byName = new Map<string, Mentionable>();
  const ids = new Set<string>();
  // The people first, so a name a person and an agent share stands with the people.
  for (const agent of [false, true])
    for (const one of people) {
      const name = one.name.trim();
      if ((one.kind === "agent") !== agent || (one.kind !== undefined && one.kind !== "human" && !agent) || !(one.mentionable ?? !agent) || !name || ids.has(one.id)) continue;
      ids.add(one.id);
      const reach: MentionReach = { id: one.id, name, ...(agent ? { agent: {} } : {}) };
      const held = byName.get(name.toLowerCase());
      byName.set(name.toLowerCase(), held ? { ...held, reaches: [...held.reaches!, reach] } : { id: one.id, name, badge: agent ? "Agent" : "Person", group: agent ? "agents" : "people", reaches: [reach] });
    }
  return [...byName.values()];
}

const PLURAL_ORDER = (group: string): number => (group === "people" ? 0 : group === "agents" ? 1 : 2);

/**
 * WHAT A MENTION MAY NAME: every record of the people, of a persona kind and
 * of a kind marked `mentionable`, by its name, badged, grouped (the people,
 * the agents, then each kind) and with whom naming it reaches. A person
 * removed, a record with no name of its own, and the framework's messages
 * are never offered. Where no kind is the people, the members the host names
 * (`options.people`) stand in their place.
 */
export function mentionablesOf(graph: MentionGraph, schema: AnySchema, { people: members, ...options }: MentionablesOptions = {}): readonly Mentionable[] {
  const now = options.now ?? new Date().toISOString();
  const out: Mentionable[] = members && !declaresPeople(schema) ? membersNamed(members) : [];
  for (const definition of schema.definitions) {
    if (definition.kind === MESSAGE_KIND) continue;
    const people = isPeople(definition);
    const persona = isPersonaKind(definition);
    if (!people && !persona && !isMarked(definition)) continue;
    const group = people ? "people" : persona ? "agents" : (definition.plural ?? definition.kind);
    const noun = (definition as { readonly noun?: string }).noun ?? definition.kind.replace(/[-_]+/g, " ");
    const badge = people ? "Person" : persona ? "Agent" : noun.charAt(0).toUpperCase() + noun.slice(1);
    for (const node of graph.nodesOfKind(definition.kind) as NodeLike[]) {
      const name = labelOf(definition as never, node as never).trim();
      if (!name || (!people && name === node.id) || node["status"] === "removed") continue;
      out.push({ id: node.id, name, kind: definition.kind, badge, group, reaches: whomMentionReaches(node, graph, schema, { ...options, now }) });
    }
  }
  return out.map((one, at) => [one, at] as const).sort(([a, i], [b, j]) => PLURAL_ORDER(a.group!) - PLURAL_ORDER(b.group!) || i - j).map(([one]) => one);
}

/**
 * WHOM A MESSAGE'S MENTIONS REACH: each named record's reach, each once —
 * a person named, a persona's holder or owner, a role's holders. A
 * mentionable handed without its reach is the person it names.
 */
export function reachedBy(named: readonly string[], mentionables: readonly Mentionable[]): readonly MentionReach[] {
  const seen = new Set<string>();
  return named.flatMap((id) => {
    const one = mentionables.find((candidate) => candidate.id === id);
    return one?.reaches ?? (one ? [{ id: one.id, name: one.name }] : []);
  }).filter((one) => !seen.has(one.id) && seen.add(one.id));
}

/** Whether what a message names reaches this person (a record id) or agent seat. */
export const reaches = (named: readonly string[], mentionables: readonly Mentionable[], who: string | undefined): boolean => who !== undefined && reachedBy(named, mentionables).some((one) => one.id === who);
