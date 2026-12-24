import { isUnset, type Primitive } from "../graph/primitives.js";
import type { GraphEdge } from "../graph/types.js";
import { actingAs, isSystem, meIn } from "../permissions/policy.js";
import { OWNER_ROLE } from "../permissions/sight.js";
import type { Author } from "../ops/types.js";
import type { Principal } from "../permissions/types.js";
import type { AnySchema } from "../schema/schema.js";
import { PERSONA_ACTS, PERSONA_HELD_FIELDS, PERSONA_OWNER, personaKindsOf } from "./persona-acts.js";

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
  readonly act?: string | undefined;
  readonly undoing?: { readonly act?: string | undefined; readonly sameSeat: boolean };
  /** The records this change has made so far: whose one is and what it is called is said as it is made. */
  readonly made?: Set<string>;
}

const held = new Set<string>(PERSONA_HELD_FIELDS);
/** Whether a persona's field is only its owner's, the app's owner's or the host's to change: its name, what it is for, and every field of its own but who acts as it. */
export const ownersOwnField = (field: string): boolean => !held.has(field) && !field.startsWith("$");
const acts = new Set<string>(PERSONA_ACTS);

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
  for (let seat: Principal | undefined = (author as Principal).onBehalfOf; seat; seat = seat.onBehalfOf) if (seat.id !== undefined) ids.add(seat.id);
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
  const heldOk = write.undoing ? write.undoing.act !== undefined && acts.has(write.undoing.act) && (write.undoing.sameSeat || isHost(write.author)) : write.act !== undefined && acts.has(write.act);
  let people: Set<string> | undefined;
  const ownerOk = (id: string): boolean => {
    if (made.has(id) || !write.policed || isHost(write.author)) return true;
    if ((actingAs(write.author as Principal).roles ?? []).includes(OWNER_ROLE)) return true;
    people ??= peopleOf(write.schema, write.author);
    return write.graph.outEdges(id, PERSONA_OWNER).some((edge) => people!.has(edge.to));
  };
  const whoActs = "Only acting as a persona, or letting it go, changes who acts as it.";
  const ownersOnly = "Only a persona's owner, or the app's owner, changes whose it is, its name or what it is for.";
  for (const primitive of primitives) {
    if (primitive.op === "add-node") {
      if (!kinds.includes(primitive.node.kind as string)) continue;
      made.add(primitive.node.id);
      // An undo that puts a removed persona back puts it back as it was.
      if (!write.undoing && !heldOk && PERSONA_HELD_FIELDS.some((field) => filled((primitive.node as Record<string, unknown>)[field]))) return whoActs;
    } else if (primitive.op === "patch-node") {
      const node = persona(primitive.id);
      if (!node) continue;
      // Against what the patch says was there, so what has been applied already is judged as the change it was.
      const was = (field: string): unknown => (field in primitive.before ? primitive.before[field] : node[field]);
      const changed = Object.keys(primitive.after).filter((field) => !same(primitive.after[field], was(field)));
      if (!heldOk && changed.some((field) => held.has(field))) return whoActs;
      if (changed.some((field) => ownersOwnField(field)) && !ownerOk(primitive.id)) return ownersOnly;
    } else if (primitive.op === "splice-text") {
      if (!persona(primitive.id) || primitive.removed === primitive.inserted) continue;
      if (!heldOk && held.has(primitive.field)) return whoActs;
      if (ownersOwnField(primitive.field) && !ownerOk(primitive.id)) return ownersOnly;
    } else if (primitive.op === "add-edge" || primitive.op === "remove-edge") {
      if (primitive.edge.kind !== PERSONA_OWNER || !(made.has(primitive.edge.from) || persona(primitive.edge.from))) continue;
      if (!ownerOk(primitive.edge.from)) return ownersOnly;
    }
  }
  return undefined;
}

/** Whether a kind's column may be filled from a sheet: never who acts as a persona. */
export const personaHeldField = (schema: AnySchema, kind: string, field: string): boolean => held.has(field) && personaKindsOf(schema).includes(kind);
