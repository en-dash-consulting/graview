import type { GraviewApp } from "../app.js";
import { actsOfDocument } from "../document/act-spellings.js";
import type { GraviewDocument } from "../document/schema.js";
import { jobWorldOfApp, jobWorldOfDocument, type JobWorld } from "../job-findings.js";
import { deriveMutations } from "../mutations/derive-edits.js";
import { derivedActOf, givenWhenNeverArchived } from "../mutations/derived-names.js";
import { onPublish, type Publishing } from "../publish.js";
import { nounOf } from "../schema/define-node.js";
import type { AnySchema } from "../schema/schema.js";
import { documentOwnersOf, workflowOwnersOf } from "./setter.js";

/*
 * WHAT A WORKFLOW MAY NAME, read off whichever declaration it is in: the
 * job checker's world (kinds, their fields and relations, each act and the
 * kinds it acts on, the roles), and beside it what a workflow names that a
 * job does not — the kinds an act makes, every act by name, and the
 * connections, with whether each writes back to the other system.
 */

/** A connection as a workflow reads it: the kinds it keeps in step, and whether this app's changes go out through it. */
export interface WorkflowConnection {
  readonly kinds: readonly string[];
  readonly writes: boolean;
}

export interface WorkflowWorld extends JobWorld {
  /** Every act the app gives, declared and derived, by name. */
  readonly acts: readonly string[];
  /** The kinds an act makes records of; undefined where the app has no act of that name. */
  actMakes(name: string): readonly string[] | undefined;
  readonly connections: ReadonlyMap<string, WorkflowConnection>;
  /** A kind as a person reads it: the noun its declaration says. */
  noun(kind: string): string;
  /** The app publishes (`publishing: { mode: "on-publish" }`): readers are served what was last published, so there is something to publish. */
  readonly publishes: boolean;
  /** The kinds the app's host keeps (`host`, Graview HQ feature:f-host-backed-kinds): what a `hostChanged` trigger names. */
  readonly hosted: ReadonlySet<string>;
  /** The kind that stands for the people (`people: true`), where one does: what a nudge tells (Graview HQ feature:f-workflow-nudge-step). */
  readonly people: string | undefined;
  /** The kinds a relation of a kind goes to (`"*"`: any), or undefined where the kind has no relation of that name. */
  relationTo(kind: string, relation: string): readonly string[] | "*" | undefined;
  /** The roles that are the app's owners (`workflowOwnersOf`): who may set a workflow that runs as the app's own actor. */
  readonly owners: readonly string[] | "*";
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);

/** A connection's kinds and direction, read loosely: one kind, or a kind per source. */
function connectionOf(spec: unknown): WorkflowConnection {
  const given = isRecord(spec) ? spec : {};
  const kinds = [given["kind"], ...(Array.isArray(given["sources"]) ? given["sources"].map((source) => (isRecord(source) ? source["kind"] : undefined)) : [])].filter((kind): kind is string => typeof kind === "string");
  return { kinds, writes: given["direction"] !== "read" };
}

/** Where a relation goes, read loosely off its declaration: its kinds, any (`"*"`), or undefined where there is none. */
function targetsOf(edge: unknown): readonly string[] | "*" | undefined {
  if (!isRecord(edge)) return undefined;
  const to = edge["to"];
  return to === "*" ? "*" : Array.isArray(to) ? to.filter((one): one is string => typeof one === "string") : typeof to === "string" ? [to] : [];
}

const connectionsOf = (connections: Readonly<Record<string, unknown>> | undefined): ReadonlyMap<string, WorkflowConnection> => new Map(Object.entries(connections ?? {}).map(([name, spec]) => [name, connectionOf(spec)]));

/** What a document's workflows may name, read off the document alone. */
export function workflowWorldOfDocument(document: GraviewDocument): WorkflowWorld {
  const acts = document.acts ?? {};
  return {
    ...jobWorldOfDocument(document),
    // A kind that is never set aside (`archives: false`) is given no archive, unarchive or merge: as the app's derived acts leave them out.
    acts: actsOfDocument(document).filter((act) => {
      const derived = derivedActOf(act);
      return !derived || document.kinds[derived.kind]?.archives !== false || givenWhenNeverArchived(derived.act);
    }),
    actMakes(name) {
      const act = acts[name] as { creates?: string; effects?: readonly unknown[] } | undefined;
      if (act) return [...new Set([...(act.creates ? [act.creates] : []), ...(act.effects ?? []).flatMap((effect) => (isRecord(effect) && typeof effect["create"] === "string" ? [effect["create"]] : []))])];
      return derivedActOf(name) || this.actOn(name) !== undefined ? [] : undefined;
    },
    connections: connectionsOf(document.connections),
    noun: (kind) => nounOf(document.kinds[kind] as { noun?: string } | undefined, kind),
    publishes: onPublish(document.publishing as Publishing | undefined),
    hosted: new Set(Object.entries(document.kinds ?? {}).flatMap(([kind, spec]) => ((spec as { host?: string }).host !== undefined ? [kind] : []))),
    people: Object.entries(document.kinds ?? {}).find(([, spec]) => (spec as { people?: boolean }).people === true)?.[0],
    relationTo: (kind, relation) => targetsOf((document.kinds[kind]?.edges as Record<string, unknown> | undefined)?.[relation]),
    owners: documentOwnersOf(document as unknown as Record<string, unknown>),
  };
}

/** What a compiled or TypeScript app's workflows may name. */
export function workflowWorldOfApp<S extends AnySchema>(app: GraviewApp<S>): WorkflowWorld {
  const declared = app.mutations ?? [];
  const every = [...declared, ...deriveMutations(app.schema, declared)];
  const byName = new Map(every.map((mutation) => [mutation.name, mutation]));
  return {
    ...jobWorldOfApp(app),
    acts: [...byName.keys()],
    actMakes: (name) => {
      const mutation = byName.get(name);
      return mutation ? [...((mutation as { creates?: readonly string[] }).creates ?? [])] : undefined;
    },
    connections: connectionsOf(app.connections as Readonly<Record<string, unknown>> | undefined),
    noun: (kind) => nounOf(app.schema.tryDefinition(kind) as { noun?: string } | undefined, kind),
    publishes: onPublish(app.publishing),
    hosted: new Set(app.schema.definitions.flatMap((definition) => ((definition as { host?: string }).host !== undefined ? [definition.kind as string] : []))),
    people: app.schema.definitions.find((definition) => (definition as { people?: boolean }).people === true)?.kind as string | undefined,
    relationTo: (kind, relation) => targetsOf((app.schema.tryDefinition(kind) as { edges?: Record<string, unknown> } | undefined)?.edges?.[relation]),
    owners: workflowOwnersOf(app.policy),
  };
}
