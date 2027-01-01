import { PERSON_SEAT } from "./graph/archived.js";
import { CREATED_BY, UPDATED_BY } from "./graph/touched.js";
import type { Primitive } from "./graph/primitives.js";
import type { Operation } from "./ops/types.js";
import { actingAs } from "./permissions/policy.js";
import type { Principal } from "./permissions/types.js";

interface Holds {
  personOfHere(principal: Principal): string | undefined;
  readonly graph: { getNode(id: string): object | undefined };
  readonly log: { opsFrom(seq: number): readonly Operation[]; readonly horizon: number };
}

/** Whether one primitive writes this record, or a link at it. */
const touches = (primitive: Primitive, id: string): boolean =>
  primitive.op === "add-node" || primitive.op === "remove-node" ? primitive.node.id === id : primitive.op === "add-edge" || primitive.op === "remove-edge" ? primitive.edge.from === id || primitive.edge.to === id : primitive.id === id;

/**
 * A SEAT'S OWN PERSON, AS IT MADE IT: the record its own act made for it,
 * where nobody else has written it, or a link at it, since `from` (where
 * the seat is served: what came after is not published). Not one the host
 * bound it to, nor one somebody changed.
 */
export function ownPersonOf(store: Holds, principal: Principal, from: number): ({ readonly id: string } & Record<string, unknown>) | undefined {
  const id = store.personOfHere(principal);
  const record = id === undefined ? undefined : (store.graph.getNode(id) as ({ readonly id: string } & Record<string, unknown>) | undefined);
  if (!record) return undefined;
  const seat = record[PERSON_SEAT];
  if (typeof seat !== "string" || record[CREATED_BY] !== seat || record[UPDATED_BY] !== seat) return undefined;
  const by = actingAs(principal).id;
  const since = store.log.opsFrom(Math.max(from, store.log.horizon));
  if (!since.some((op) => op.primitives.some((one) => one.op === "add-node" && one.node.id === record.id))) return undefined;
  return since.every((op) => (op.author !== undefined && actingAs(op.author as Principal).id === by) || !op.primitives.some((one) => touches(one, record.id))) ? record : undefined;
}
