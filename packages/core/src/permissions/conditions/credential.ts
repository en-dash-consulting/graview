import { isArchived } from "../../graph/archived.js";
import { personOf } from "../policy.js";
import type { Policy, Principal } from "../types.js";
import { askedOnce } from "./named.js";
import { judgedBy, type Joined, type Judging, type SightCondition, type SightConditionSaid } from "./types.js";

/**
 * THE ID OF THE RECORD A SEAT CAME IN ON (`Principal.credential`, Graview HQ
 * feature:f-principal-names-its-grant): its own; for an agent acting for a
 * seat, that seat's alone — the one at the end of a chain of agents —
 * whatever the agent names, so acting for somebody
 * never reads a credential wider than theirs. Only a non-empty string.
 */
export function credentialIdOf(principal: Principal | undefined): string | undefined {
  if (principal === undefined) return undefined;
  // The seat at the end of a chain of agents, however deep: none past `MOST_AGENTS`.
  const said = principal.onBehalfOf !== undefined ? personOf(principal)?.credential : principal.credential;
  return typeof said === "string" && said !== "" ? said : undefined;
}

/**
 * THE SEAT'S CREDENTIAL AS THE GRAPH HOLDS IT: the record its credential
 * names, where that record is there, of a kind the policy holds as a
 * credential (`Policy.credentials`), and not set aside. Anything else is
 * no credential, so whatever asks of it shows nothing.
 */
export function liveCredential(policy: Pick<Policy, "credentials"> | undefined, principal: Principal, graph: Pick<Joined, "getNode">): { readonly id: string; readonly kind: string } | undefined {
  const id = credentialIdOf(principal);
  if (id === undefined || !graph.getNode) return undefined;
  const record = graph.getNode(id);
  if (!record || isArchived(record) || !Array.isArray(policy?.credentials) || !policy.credentials.includes(record.kind)) return undefined;
  return record;
}

/** The credentials being judged by whether they are seen, so a sight that asks of its own kind ends rather than asks forever. */
const ASKING = new Set<string>();

/**
 * THE SEAT'S OWN CREDENTIAL (Graview HQ feature:f-principal-names-its-grant).
 *
 *   - `credential: true` shows only the record the seat came in on: a
 *     chat's own grant, never another grant of the same person. Judged of
 *     the record itself, so only an op on it moves it.
 *   - `whileCredential: { kind, seenBy? }` holds the sight only while the
 *     seat's credential is a record of `kind` the seat sees — by one of
 *     `seenBy`, or by any sight. A record of that kind moves it, and so
 *     does whatever moves that record's own sight, which the served log
 *     reads through (`movedElsewhere`).
 *
 * `reachedFrom: { …, credential: true }` is `reached-from.ts`'s, which
 * reads `liveCredential` too.
 */
export const CREDENTIAL_SAID: SightConditionSaid = {
  name: "credential",
  carried: (sight) => sight.credential !== undefined || sight.whileCredential !== undefined,
  scoped: true,
  moves: (sight) => {
    if (sight.whileCredential === undefined) return [];
    const kind = (sight.whileCredential as { readonly kind?: unknown }).kind;
    // Said in a shape no sight takes: it holds for nothing, and any op may as well move it.
    return typeof kind === "string" ? [kind] : "any";
  },
  readsClock: false,
};

export const CREDENTIAL_CONDITION: SightCondition = /* @__PURE__ */ judgedBy(CREDENTIAL_SAID, ({ policy, principal, sight, node, graph, again }: Judging): boolean => {
  const credential = liveCredential(policy, principal, graph);
  if (credential === undefined) return false;
  // Said in a shape no sight takes (`credential: false`, say): it shows nothing.
  if (sight.credential !== undefined && (sight.credential !== true || credential.id !== node.id || credential.kind !== node.kind)) return false;
  const holding = sight.whileCredential;
  if (holding === undefined) return true;
  const { kind, seenBy } = holding as { readonly kind?: unknown; readonly seenBy?: unknown };
  if (typeof kind !== "string" || (seenBy !== undefined && !Array.isArray(seenBy)) || credential.kind !== kind || ASKING.has(credential.id)) return false;
  ASKING.add(credential.id);
  try {
    return askedOnce(`${credential.id}\u0000${(seenBy as readonly string[] | undefined)?.join("\u0000") ?? "*"}`, () => again(credential, seenBy as readonly string[] | undefined));
  } finally {
    ASKING.delete(credential.id);
  }
});
