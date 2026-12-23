/*
 * WHAT A SEAT WAS JUDGED UNDER, AS ONE SHORT KEY (Graview HQ
 * feature:f-page-keeps-its-copy, part 3).
 *
 * A page that keeps its copy of an app asks, when it opens again, only for
 * the ops since its copy. That is safe only while the copy was served under
 * the same sight the seat is judged by now: a role dropped, a binding moved,
 * a sight added to the policy or a module turned off narrows what the seat
 * may see with no op the seat is served, and a copy from the wider sight
 * must then be dropped. The store and the host compute this key alike, from
 * the store, so they agree on when a copy is stale: the server says it with
 * every whole state it serves, the page keeps it beside its copy, and an
 * open from the copy says it back.
 *
 * It reads everything sight is judged by that no op says: the seat as the
 * policy judges it (`seatKeyOf`: kind, id, roles, for whom, visitor, the
 * seat bounding it, the credential), whom it is bound to, the policy's
 * sees, grants, memberships and credentials as compiled, the kinds turned
 * off, chat and the host's rooms, and whether it is served the head or what
 * was published. It is not a secret and says nothing a seat could not be
 * told: a hash, cut to 16 hex characters.
 */
import { seatKeyOf } from "./seen.js";
import { seatedIn, seatPersonOf, type PersonBindings } from "./permissions/policy.js";
import type { Policy, Principal } from "./permissions/types.js";
import { readsPublished, type Publishing } from "./publish.js";
import { sha256Hex } from "./sha256.js";

/** What the key reads of a store: its graph's bindings, its policy, the kinds off, chat, the host's rooms, publishing. */
export interface SightKeyed {
  readonly graph?: PersonBindings;
  readonly policy?: Policy;
  readonly modules?: { readonly disabledKinds?: ReadonlySet<string> };
  readonly chat?: boolean;
  readonly talk?: unknown;
  readonly publishing?: Publishing;
}

/** The format of the key: moved whenever what it reads changes, so every copy kept under the old one is dropped. */
const FORMAT = 1;

/** The policy's part, worked out once a policy: it is the same object for every seat of a store. */
const POLICIES = new WeakMap<object, string>();

/**
 * THE KEY OF WHAT THIS SEAT IS JUDGED UNDER IN THIS STORE NOW: equal for two
 * moments only when nothing sight is judged by, other than the graph and
 * the clock, changed between them. 16 lowercase hex characters.
 */
export function sightKeyOf(store: SightKeyed, principal: Principal): string {
  const seated = seatedIn(store.graph, principal);
  const person = seatPersonOf(principal);
  const bound = person === undefined ? undefined : store.graph?.personBoundTo?.(person);
  const policy = store.policy;
  let policyPart = policy ? POLICIES.get(policy) : "";
  if (policyPart === undefined && policy) {
    policyPart = stable({ grants: policy.grants, sees: policy.sees, memberships: policy.memberships, credentials: policy.credentials });
    POLICIES.set(policy, policyPart);
  }
  const off = [...(store.modules?.disabledKinds ?? [])].sort();
  const published = store.publishing ? readsPublished(store.publishing, principal) : false;
  return sha256Hex(stable([FORMAT, seatKeyOf(seated), bound ?? null, policyPart, off, store.chat !== false, store.talk ?? null, published])).slice(0, 16);
}

/** JSON with every object's keys in order, a function as its source and a cycle cut, so one policy always reads as one string. */
function stable(value: unknown, seen: Set<object> = new Set()): string {
  if (typeof value === "function") return JSON.stringify(`fn:${String(value)}`);
  if (value === undefined) return "null";
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (seen.has(value)) return '"cycle"';
  seen.add(value);
  const out = Array.isArray(value)
    ? `[${value.map((one) => stable(one, seen)).join(",")}]`
    : `{${Object.keys(value)
        .sort()
        .map((key) => `${JSON.stringify(key)}:${stable((value as Record<string, unknown>)[key], seen)}`)
        .join(",")}}`;
  seen.delete(value);
  return out;
}
