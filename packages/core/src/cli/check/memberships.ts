import { derivedVia } from "../../mutations/derive-edits.js";
import type { AnyMutationDefinition } from "../../mutations/types.js";
import { membershipsRead } from "../../permissions/conditions/held-in.js";
import { OFFERED, permits, rolesOf, subjectKinds } from "../../permissions/policy.js";
import type { HeldIn, Membership } from "../../permissions/types.js";
import type { AnySchema } from "../../schema/schema.js";
import type { CheckContext } from "./context.js";
import { THEMSELVES } from "./people.js";
import { linksOn, makesOrRestores, writesOn } from "./widens-sight.js";

/*
 * A MEMBERSHIP A SEAT COULD WRITE ITSELF (Graview HQ
 * feature:f-sights-say-a-control-plane). A sight or a grant held in a
 * record reads its roles from membership records somebody writes. Where a
 * role the sight or grant is for may also make a membership, bring one
 * back, change its role, or point it at another record or person, a person
 * holding that role could name themselves in a record they hold nothing in
 * — and be shown it, or run what the grant lets, by their own hand. Said as
 * a warning for each membership kind and each such act: the author decides
 * who keeps the members, and the checker says who could.
 */

/**
 * Whether an act can make or change a membership so that it names somebody,
 * a record, or a role: what a seat could grant itself by. Linking a
 * membership to its record or its person counts from either end — an act
 * on the record that joins a membership to it too (Graview HQ
 * feature:f-sight-sharp-edges-after-0-3-4) — and a relation of the same
 * name on another kind does not.
 */
function writesMembership(schema: AnySchema, mutation: AnyMutationDefinition<AnySchema>, membership: Membership, reached: ReadonlySet<string> | "*"): boolean {
  const { kind, of, person, role } = membership;
  if (makesOrRestores(mutation, kind)) return true;
  const derived = mutation.derived;
  // A merge hands the one folded away's ties to the one that stays: merging a record a role is held in, or a person, moves every membership naming it.
  if (derived?.act === "merge" && (reached === "*" || reached.has(derived.kind))) return true;
  // Taking a link away gives nothing, but a link of one taken away is a link replaced: a disconnect of the membership's own relation is said with its connect.
  if (derived?.kind === kind && derived.act === "disconnect" && (derived.relation === of || derived.relation === person)) return true;
  if (linksOn(schema, mutation, kind, of) || linksOn(schema, mutation, kind, person)) return true;
  return role !== undefined && writesOn(schema, mutation, kind, new Set([role]));
}

/** The edges a kind declares, by name, with what each reaches. */
const edgesOf = (schema: AnySchema, kind: string): Readonly<Record<string, { readonly to: readonly string[] | "*"; readonly cardinality?: string }>> =>
  ((schema.tryDefinition(kind) as { edges?: Record<string, { to: readonly string[] | "*"; cardinality?: string }> } | undefined)?.edges ?? {});

export function checkMemberships<S extends AnySchema>(ctx: CheckContext<S>): void {
  const { app, declaredMutations, mutations, add } = ctx;
  const policy = app.policy;
  if (!policy) return;
  /*
   * WHAT A DECLARATION IN CODE SAYS, held as a document's is: a membership
   * reads its record and its person by relations of one, never a field, and
   * a sight or a grant held in a record reads a membership kind. Each reads
   * nothing where it does not, so it fails closed; said so it is not a
   * surprise.
   */
  for (const membership of policy.memberships ?? []) {
    const edges = edgesOf(app.schema, membership.kind);
    for (const [key, relation] of [["of", membership.of], ["person", membership.person]] as const) {
      const edge = edges[relation];
      if (edge && edge.cardinality === "one") continue;
      add({ severity: "error", code: key === "of" ? "membership-of-not-one" : "membership-person-misses-people", where: `policy.memberships (kind "${membership.kind}")`, message: `"${membership.kind}" reads its ${key === "of" ? "record" : "person"} by "${relation}", which is no relation of one it declares, so it holds a role in nothing.`, fix: `Declare "${relation}" on "${membership.kind}" as a relation with cardinality "one", or name one it declares.` });
    }
  }
  /*
   * A MEMBERSHIP KIND THE HOST KEEPS (Graview HQ
   * feature:f-sight-sharp-edges-after-0-3-4): its records are the host's,
   * read live and never held in the app's graph, so a sight or a grant held
   * in a record reads none of them and holds nothing. Said, so it does not
   * fail closed in silence.
   */
  for (const membership of policy.memberships ?? []) {
    if ((app.schema.tryDefinition(membership.kind) as { host?: string } | undefined)?.host === undefined) continue;
    add({ severity: "warning", code: "membership-kept-by-host", where: `policy.memberships (kind "${membership.kind}")`, message: `"${membership.kind}" is kept by the host, so the app holds none of its records: a sight or a grant held in a record that reads it holds nothing.`, fix: `Keep "${membership.kind}" records in the app, or read roles from a membership kind the app keeps.` });
  }
  const unread = [...(policy.sees ?? []), ...policy.grants].filter((one) => one.heldIn !== undefined && membershipsRead(policy, one.heldIn).length === 0);
  for (const one of unread) {
    const sight = "kinds" in one && !("mutations" in one);
    add({ severity: "error", code: sight ? "sight-held-in-no-membership" : "grant-held-in-no-membership", where: sight ? "policy.sees" : "policy.grants", message: `A ${sight ? "sight" : "grant"} held in a record reads ${one.heldIn!.by ? `"${one.heldIn!.by}", which is no membership kind` : "no membership kind"}, so it ${sight ? "shows nothing" : "gives nothing"}.`, fix: "Name a kind in policy.memberships, or say who holds which role in a membership kind first." });
  }
  if (!policy.memberships?.length) return;
  // Every role a sight or a grant held in a record is for, with the memberships it reads; "*" read as every role and none.
  const held: { readonly roles: readonly string[] | "*"; readonly heldIn: HeldIn; readonly what: string }[] = [
    ...(policy.sees ?? []).flatMap((sight) => (sight.heldIn ? [{ roles: sight.roles, heldIn: sight.heldIn, what: `the sight of ${sight.kinds.map((kind) => `"${kind}"`).join(", ")}` }] : [])),
    ...policy.grants.flatMap((grant) => (grant.heldIn ? [{ roles: grant.roles, heldIn: grant.heldIn, what: "a grant" }] : [])),
  ];
  const said = new Set<string>();
  for (const { roles, heldIn, what } of held) {
    const asked = roles === "*" ? [...rolesOf(policy), undefined] : roles;
    for (const membership of membershipsRead(policy, heldIn)) {
      const edges = edgesOf(app.schema, membership.kind);
      const reaches = [edges[membership.of]?.to, edges[membership.person]?.to];
      const reached: ReadonlySet<string> | "*" = reaches.includes("*") ? "*" : new Set(reaches.flatMap((to) => (to === undefined || to === "*" ? [] : to)));
      for (const mutation of mutations.values()) {
        if (!writesMembership(app.schema as AnySchema, mutation as AnyMutationDefinition<AnySchema>, membership, reached)) continue;
        const via = derivedVia(app.schema, declaredMutations, mutation);
        for (const role of asked) {
          const seat = { kind: "human" as const, id: "themselves", roles: role === undefined ? [] : [role] };
          const may = subjectKinds(mutation).some((kind) => permits(policy, seat, mutation.name, kind, via, "themselves", undefined, THEMSELVES, undefined, undefined, OFFERED).ok);
          const key = `${membership.kind}\u0000${mutation.name}\u0000${role ?? ""}`;
          if (!may || said.has(key)) continue;
          said.add(key);
          const who = role === undefined ? "Anybody" : `${/^[aeiou]/i.test(role) ? "An" : "A"} ${role}`;
          add({
            severity: "warning",
            code: "membership-self-granted",
            where: `policy.memberships (kind "${membership.kind}")`,
            message: `${who} may run "${mutation.name}", which makes or changes a "${membership.kind}" — the record ${what} reads roles from — so they could name themselves in a record they hold no role in, and be given what it gives.`,
            fix: `Keep making and changing "${membership.kind}" records to a role ${what} is not for, or to the host's own seat.`,
          });
        }
      }
    }
  }
}
