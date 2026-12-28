import { PERSON_SEAT } from "./graph/archived.js";
import { CREATED_BY, UPDATED_BY, isTouchedField } from "./graph/touched.js";
import { writersOf } from "./ops/writers.js";
import type { Operation } from "./ops/types.js";
import { actingAs } from "./permissions/policy.js";
import type { Principal } from "./permissions/types.js";

interface Holds {
  personOf(principal: Principal): string | undefined;
  readonly graph: { getNode(id: string): object | undefined };
  readonly log: { all(): readonly Operation[]; readonly length: number };
}

/**
 * A SEAT'S OWN PERSON, AS IT MADE IT: the record its own act made for it,
 * where nobody else has written it since — each of its fields last written
 * by that seat, and the record last touched by it. Not one the host bound
 * it to, nor one somebody changed.
 */
export function ownPersonOf(store: Holds, principal: Principal): ({ readonly id: string } & Record<string, unknown>) | undefined {
  const id = store.personOf(principal);
  const record = id === undefined ? undefined : (store.graph.getNode(id) as ({ readonly id: string } & Record<string, unknown>) | undefined);
  if (!record) return undefined;
  const seat = record[PERSON_SEAT];
  // Made by the seat, and last touched by it: anybody else's write since, a field taken away included, touches it as theirs.
  if (typeof seat !== "string" || record[CREATED_BY] !== seat || record[UPDATED_BY] !== seat) return undefined;
  const writers = writersOf(store.log as never);
  const by = actingAs(principal).id;
  return Object.keys(record).every((field) => field === "id" || field === "kind" || isTouchedField(field) || writers.writerAt(record.id, field, store.log.length) === by) ? record : undefined;
}
