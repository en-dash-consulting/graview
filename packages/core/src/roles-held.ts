import { isArchived } from "./graph/archived.js";
import { membershipsRead, rolesIn } from "./permissions/conditions/held-in.js";
import type { Joined } from "./permissions/conditions/types.js";
import { actingAs, grantsTo, isBounded, isSystem, ownsId, seatedIn } from "./permissions/policy.js";
import type { Judged } from "./permissions/sight.js";
import type { Principal } from "./permissions/types.js";
import { readsPublished, type Publishing } from "./publish.js";
import type { ServedHeld } from "./served-touches.js";
import { seenBy, seesId } from "./seen.js";

/** The store a seat's roles are read from: its policy, graph, log and the modules it has off, as its sight is judged. */
type Held = Judged & { readonly graph: Joined & Judged["graph"] };

/**
 * THE ROLES A SEAT HOLDS IN ONE RECORD (Graview HQ
 * feature:f-sights-say-a-control-plane), read from the memberships the app
 * keeps as a sight's or a grant's `heldIn` reads them: each live membership
 * of any membership kind whose relation names the record and whose person
 * is the seat's own — its account, or the person it is bound to; for an
 * agent, the person it acts for. Each role once, in order; a membership
 * that holds no role adds none. What a host labels a seat with ("Owner of
 * North"), and what a control plane compares its own answer to. Nothing for
 * the host's own seat, a seat bounded by another's sight, a record no
 * membership names, or one the seat does not see (Graview HQ
 * feature:f-held-in-everywhere-it-is-judged): a role is told of a record
 * only to a seat it is shown to. A membership of a kind turned off holds none.
 */
export function rolesHeld(store: Held, principal: Principal, recordId: string): string[] {
  if (isSystem(principal) || isBounded(principal) || !store.graph.getNode?.(recordId)) return [];
  if (!seesId(store, principal)(recordId)) return [];
  const seat = seatedIn(store.graph as never, principal);
  const roles = rolesIn(seat, recordId, membershipsRead(store.policy, {}, store.modules?.disabledKinds), store.graph).filter((role) => role !== "");
  return [...new Set(roles)].sort();
}

/**
 * THE ROLES A SEAT HOLDS IN THE RECORDS IT IS SERVED, WHERE ITS PAGE CANNOT
 * READ THEM (Graview HQ feature:f-held-in-everywhere-it-is-judged): a page
 * that sees its person but not the memberships that name it would judge a
 * sight or a grant held in a record as held nowhere, and draw less and
 * offer less than its host. For each record the seat is served in which
 * the page would read other roles than the host, the roles the host reads
 * there, by membership kind; and for a record the seat is not served that
 * a served record's relation names — the one a sight or a grant reads a
 * role through — the roles held there, said by the served record and the
 * relation. Never the membership itself, nor the id of a record the seat
 * is not served. Empty where the page reads them all, so a page
 * told some before forgets them, and for a reader of an app that publishes;
 * only the roles a sight or a grant for the seat's roles reads; undefined
 * where none reads a membership, for the host's own seat, or a seat
 * bounded by another's sight, whose page judges without it.
 */
export function heldServedTo(store: Held & { readonly graph: { nodesOfKind?(kind: string): readonly { readonly id: string; readonly kind: string }[] } }, principal: Principal): ServedHeld[] | undefined {
  const policy = store.policy;
  if (!policy?.memberships?.length || isSystem(principal) || isBounded(principal) || !store.graph.nodesOfKind) return undefined;
  const seat = seatedIn(store.graph as never, principal);
  // Only what a sight or a grant for the seat's roles reads a role by: nothing it would not judge with.
  const reading = [...(policy.sees ?? []), ...policy.grants].filter((one) => one.heldIn !== undefined && grantsTo(one, actingAs(seat)));
  if (reading.length === 0) return undefined;
  // A reader of an app that publishes holds what was published: told none, so nothing it is told moves with the head (as `ownServedTo`).
  if (readsPublished((store as { readonly publishing?: Publishing }).publishing, principal)) return [];
  const asked = (kind: string, role: string) => reading.some(({ heldIn }) => (heldIn!.by === undefined || heldIn!.by === kind) && (heldIn!.as === undefined || heldIn!.as.includes(role)));
  const memberships = membershipsRead(policy, {}, store.modules?.disabledKinds);
  // The records a live membership naming the seat names: the only ones it holds a role in.
  const targets = new Set<string>();
  for (const membership of memberships)
    for (const record of store.graph.nodesOfKind(membership.kind)) {
      if (isArchived(record as never)) continue;
      const person = store.graph.out(record.id, membership.person, { archived: "all" });
      if (person.length !== 1 || !ownsId(seat, person[0]!.id)) continue;
      for (const target of store.graph.out(record.id, membership.of, { archived: "all" })) targets.add(target.id);
    }
  if (targets.size === 0) return [];
  // What the page holds: what the seat is served, as it is served it.
  const page = (seenBy(store as never, principal) as unknown as { readonly graph: Joined }).graph;
  const off = store.modules?.disabledKinds;
  // The relations a sight or a grant reads a role through, and the kinds it reads them on ("*": any).
  const through = new Map<string, Set<string> | "*">();
  for (const one of reading) {
    const relation = one.heldIn?.through;
    if (relation === undefined) continue;
    const kinds = "mutations" in one ? (one.kinds === undefined || one.kinds === "*" ? "*" : one.kinds) : (one as { kinds: readonly string[] }).kinds;
    const was = through.get(relation);
    through.set(relation, was === "*" || kinds === "*" ? "*" : new Set([...(was ?? []), ...kinds]));
  }
  const held: ServedHeld[] = [];
  for (const target of [...targets].sort()) {
    const node = store.graph.getNode?.(target);
    if (!node || off?.has(node.kind)) continue;
    if (page.getNode?.(target)) {
      // Served: where the page reads other roles there than the host, the host's.
      for (const membership of memberships) {
        const host = rolesIn(seat, target, [membership], store.graph).filter((role) => asked(membership.kind, role));
        const there = rolesIn(seat, target, [membership], page).filter((role) => asked(membership.kind, role));
        if (host.length === there.length && host.every((role, at) => role === there[at])) continue;
        for (const role of host) held.push({ of: target, kind: membership.kind, role });
      }
      continue;
    }
    // Not served: said by each served record whose relation names it alone, never by its own id.
    for (const [relation, kinds] of through)
      for (const by of store.graph.in(target, relation, { archived: "all" })) {
        const record = store.graph.getNode?.(by.id);
        if (!record || (kinds !== "*" && !kinds.has(record.kind)) || !page.getNode?.(record.id)) continue;
        const named = store.graph.out(record.id, relation, { archived: "all" });
        if (named.length !== 1) continue;
        for (const membership of memberships) for (const role of rolesIn(seat, target, [membership], store.graph)) if (asked(membership.kind, role)) held.push({ of: record.id, through: relation, kind: membership.kind, role });
      }
  }
  return held;
}
