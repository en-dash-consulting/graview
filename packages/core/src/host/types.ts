import type { FieldType } from "../document/schema.js";
import type { Principal } from "../permissions/types.js";

/*
 * KINDS THE HOST KEEPS (Graview HQ feature:f-host-backed-kinds): the shapes a
 * host hands the framework in code. A kind that says `host` is read from the
 * host as the seat asking and changed only through the host's own acts; the
 * app's store keeps none of its records.
 */

/** One collection the host keeps: its fields and their types, the relations its records hold to other collections, and the acts it answers. */
export interface HostCollection {
  readonly fields: Readonly<Record<string, FieldType>>;
  /** A relation by name, and the collection its far records are kept in. */
  readonly relations?: Readonly<Record<string, string>>;
  readonly acts: readonly string[];
}

/** What a host promises: its collections by name. `graview check` holds a declaration to it. */
export interface HostManifest {
  readonly collections: Readonly<Record<string, HostCollection>>;
}

/** A record as the host answers it: its id, its fields as the declaration types them, and a version that changes whenever it does. */
export interface HostRecord {
  readonly id: string;
  readonly fields: Readonly<Record<string, unknown>>;
  readonly version: string;
}

export type HostWhere = readonly { readonly field: string; readonly op: "eq" | "in" | "lt" | "gt" | "has"; readonly value: unknown }[];

export interface HostQuery {
  readonly where?: HostWhere;
  readonly sort?: readonly { readonly field: string; readonly desc?: boolean }[];
  readonly limit: number;
  readonly after?: string;
  readonly text?: string;
}

export interface HostFound {
  readonly records: readonly HostRecord[];
  readonly next?: string;
  readonly total?: number;
}

/** The host said no: its sentence, shown as given, and when to try again where it is a limit. */
export interface HostRefused {
  readonly ok: false;
  readonly refused: string;
  readonly retryAfterMs?: number;
}

/** What one of the host's acts did: what to say, what changed (to read again), and where to go. */
export type HostActed =
  | { readonly ok: true; readonly said?: string; readonly changed?: readonly { readonly kind: string; readonly ids?: readonly string[] }[]; readonly navigate?: string }
  | HostRefused;

/**
 * THE HOST, HANDED TO THE FRAMEWORK IN CODE. Every call names the seat
 * asking, and the framework never keeps one seat's answer for another. Never
 * named by a document: a store, a handler and the hub take it as an option,
 * and only for an app compiled with its host's mark (`systemDeclaration`).
 */
export interface KindHost<S = Principal> {
  manifest(): HostManifest;
  read(seat: S, kind: string, ids: readonly string[], signal: AbortSignal): Promise<readonly (HostRecord | null)[]>;
  find(seat: S, kind: string, query: HostQuery, signal: AbortSignal): Promise<HostFound>;
  count?(seat: S, kind: string, where: HostWhere, signal: AbortSignal): Promise<number>;
  act(seat: S, kind: string, act: string, id: string | null, args: Readonly<Record<string, unknown>>, meta: { readonly requestId: string; readonly signal: AbortSignal }): Promise<HostActed>;
  /** How often an open page's host records are read again, in ms: 60 000 when unsaid. */
  readonly rereadEveryMs?: number;
  /** How long a call is waited for, in ms: 2 000 when unsaid. */
  readonly deadlineMs?: number;
}

/** Who may run a host's act: a person on the app's own page, an agent, or both. */
export type HostActBy = "person" | "agent";
