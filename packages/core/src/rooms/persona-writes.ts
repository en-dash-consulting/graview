import { isUnset, type Primitive } from "../graph/primitives.js";
import type { GraphEdge } from "../graph/types.js";
import { chainOf, heldRoles, isSystem, meIn } from "../permissions/policy.js";
import { OWNER_ROLE } from "../permissions/sight.js";
import type { Author } from "../ops/types.js";
import type { Principal } from "../permissions/types.js";
import type { AnySchema } from "../schema/schema.js";
import { PERSONA_HELD_FIELDS, PERSONA_OWNER, personaKindsOf } from "./persona-acts.js";

/*
 * WHO MAY WRITE WHAT OF A PERSONA. Who acts as one is written by
 * `graview:act-as` and `graview:stop-acting-as`; whose it is, its name and
 * what it is for, by its owner, the app's owner or the host.
 */

interface PersonaGraph {
  getNode(id: string): unknown;
  outEdges(id: string, kind?: string): readonly GraphEdge[];
}

/** What a write is judged as: the act that made it, and for an undo the act it takes back and whether its seat took that one. */
export interface PersonaWrite {
  readonly schema: AnySchema;
  readonly graph: PersonaGraph;
  readonly author: Author | Principal;
  /** Whether the store judges seats at all: with no policy, every seat is the one person. */
  readonly policed: boolean;
  /** Whether the change is one of the framework's two acts on a persona (`isPersonaAct`). */
  readonly personaAct?: boolean;
  /** For an undo: whether what it takes back began as one of those acts, and whether this seat took it. */
  readonly undoing?: { readonly personaAct: boolean; readonly sameSeat: boolean };
  /** Already applied to the graph (what follows a change): judged against what each patch says was there. */
  readonly applied?: boolean;
  /** The records this change has made so far: whose one is and what it is called is said as it is made. */
  readonly made?: Set<string>;
  /** Whose each persona was when the change began, read once and kept for the change's later steps. */
  readonly owners?: Map<string, readonly string[]>;
}

const held = new Set<string>(PERSONA_HELD_FIELDS);
/** Whether a persona's field is only its owner's, the app's owner's or the host's to change: its name, what it is for, and every field of its own but who acts as it. */
export const ownersOwnField = (field: string): boolean => !held.has(field) && !field.startsWith("$");

const filled = (value: unknown): boolean => !isUnset(value) && value !== null && value !== "";
const same = (one: unknown, other: unknown): boolean => one === other || (!filled(one) && !filled(other));

/** Whether two authors are the same seat: kind, id and the person each acts for. */
export const sameSeat = (one: Author | Principal | undefined, other: Author | Principal | undefined): boolean =>
  one !== undefined && other !== undefined && one.kind === other.kind && one.id !== undefined && one.id === other.id && (one as Principal).onBehalfOf?.id === (other as Principal).onBehalfOf?.id;

/** The host's own seat, acting for nobody and set going by nobody. */
const isHost = (author: Author | Principal): boolean => isSystem(author as Principal) && author.automated !== true;

/** The records that are this seat's person, as a persona's owner is read. */
function peopleOf(schema: AnySchema, author: Author | Principal): Set<string> {
  const ids = new Set<string>();
  const me = meIn(schema, author);
  if (me !== undefined) ids.add(me);
  // Whom it acts for, down the chain; a chain deeper than `MOST_AGENTS` is nobody's.
  for (const seat of chainOf(author as Principal)?.slice(1) ?? []) if (seat.id !== undefined) ids.add(seat.id);
  if (author.kind !== "agent" && author.id !== undefined) ids.add(author.id);
  return ids;
}

/**
 * WHY A CHANGE MAY NOT WRITE THESE PRIMITIVES TO A PERSONA, in a sentence,
 * or nothing when it may. Read against the graph before they are applied.
 */
export function personaWriteRefusal(write: PersonaWrite, primitives: readonly Primitive[]): string | undefined {
  const kinds = personaKindsOf(write.schema);
  if (kinds.length === 0) return undefined;
  const made = write.made ?? new Set<string>();
  const persona = (id: string): Record<string, unknown> | undefined => {
    const node = write.graph.getNode(id) as Record<string, unknown> | undefined;
    return node && kinds.includes(node["kind"] as string) ? node : undefined;
  };
  let people: Set<string> | undefined;
  const mine = (id: string): boolean => {
    people ??= peopleOf(write.schema, write.author);
    return people.has(id);
  };
  const above = (): boolean => !write.policed || isHost(write.author) || heldRoles(write.author as Principal).includes(OWNER_ROLE);
  const owners = write.owners ?? new Map<string, readonly string[]>();
  const ownersOf = (id: string): readonly string[] => {
    let found = owners.get(id);
    if (!found) owners.set(id, (found = write.graph.outEdges(id, PERSONA_OWNER).map((edge) => edge.to)));
    return found;
  };
  const ownerOk = (id: string): boolean => above() || ownersOf(id).some(mine);
  // What an undo puts back whole comes back with its links.
  const added = new Set(write.undoing ? primitives.flatMap((one) => (one.op === "add-node" ? [one.node.id] : [])) : []);
  const heldOk = (id: string): boolean => (write.undoing ? isHost(write.author) || (write.undoing.personaAct && (write.undoing.sameSeat || ownerOk(id))) : write.personaAct === true);
  // What the change takes away whole takes its links with it.
  const removed = new Set(primitives.flatMap((one) => (one.op === "remove-node" ? [one.node.id] : [])));
  const whoActs = "Only acting as a persona, or letting it go, changes who acts as it.";
  const ownersOnly = "Only a persona's owner, or the app's owner, changes whose it is, its name or what it is for, or removes it.";
  for (const primitive of primitives) {
    if (primitive.op === "add-node") {
      if (!kinds.includes(primitive.node.kind as string)) continue;
      // Made here only when it was not there before: a record put back in its place is still its owner's.
      if (removed.has(primitive.node.id) && !ownerOk(primitive.node.id)) return ownersOnly;
      if (!removed.has(primitive.node.id) && !persona(primitive.node.id)) made.add(primitive.node.id);
      // An undo that puts a removed persona back puts it back as it was.
      if (!write.undoing && !heldOk(primitive.node.id) && PERSONA_HELD_FIELDS.some((field) => filled((primitive.node as Record<string, unknown>)[field]))) return whoActs;
    } else if (primitive.op === "remove-node") {
      if (persona(primitive.node.id) && !made.has(primitive.node.id) && !ownerOk(primitive.node.id)) return ownersOnly;
    } else if (primitive.op === "patch-node") {
      const node = persona(primitive.id);
      if (!node) continue;
      // Against the graph; once applied, against what the patch says was there.
      const was = (field: string): unknown => (write.applied && field in primitive.before ? primitive.before[field] : node[field]);
      const changed = Object.keys(primitive.after).filter((field) => !same(primitive.after[field], was(field)));
      if (changed.some((field) => held.has(field)) && !heldOk(primitive.id)) return whoActs;
      if (changed.some((field) => ownersOwnField(field)) && !made.has(primitive.id) && !ownerOk(primitive.id)) return ownersOnly;
    } else if (primitive.op === "splice-text") {
      if (!persona(primitive.id) || primitive.removed === primitive.inserted) continue;
      if (held.has(primitive.field) && !heldOk(primitive.id)) return whoActs;
      if (ownersOwnField(primitive.field) && !made.has(primitive.id) && !ownerOk(primitive.id)) return ownersOnly;
    } else if (primitive.op === "add-edge" || primitive.op === "remove-edge") {
      const { edge } = primitive;
      if (edge.kind !== PERSONA_OWNER || !(made.has(edge.from) || persona(edge.from))) continue;
      if (primitive.op === "remove-edge" && (removed.has(edge.from) || removed.has(edge.to))) continue;
      if (primitive.op === "add-edge" && added.has(edge.to)) continue;
      // A persona made here is its maker's to give: to themselves, unless they are above that.
      if (made.has(edge.from) ? primitive.op === "add-edge" && !above() && !mine(edge.to) : !ownerOk(edge.from)) return ownersOnly;
    }
  }
  return undefined;
}

/** Whether a kind's column may be filled from a sheet: never who acts as a persona. */
export const personaHeldField = (schema: AnySchema, kind: string, field: string): boolean => held.has(field) && personaKindsOf(schema).includes(kind);
