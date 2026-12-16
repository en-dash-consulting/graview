import { actingAs, isBounded, isSystem, isVisitorSeat, NO_SEAT, rolesOf, seatsOf } from "../permissions/policy.js";
import type { Policy, Principal } from "../permissions/types.js";
import type { AnySchema } from "../schema/schema.js";
import { FIDELITIES, type Fidelity, type HomeRegistration, type ViewCell, type ViewRegistration, type ViewRegistry } from "./types.js";

/*
 * A PLACE OR A VIEW SAID BY ROLE (Graview HQ feature:f-places-and-views-by-role).
 *
 * A place (a declared lens's `roles`) or a view (its manifest's `roles`)
 * may say which roles it is for, `"visitor"` among them for somebody who
 * never joined. A seat that holds none of them is not drawn it, not
 * offered it in any list of places, and told nothing of it: the registry
 * every face reads is answered as if it had never been registered, and
 * what the kind drew before stands in its cell. Where nothing says roles,
 * the registry is answered as it is.
 */

/** The word a roles list uses for somebody who never joined the app: a visitor, a shared seat, or an agent acting for one. */
export const VISITOR_SEAT = "visitor";

/**
 * Whether a seat is drawn a place or a view said for `roles`: everybody
 * where it says none; the host's own system always; else a seat holding one
 * of them (an agent's roles bounded by the person it acts for), or a
 * visitor where it names `"visitor"`.
 */
export function seesByRole(roles: readonly string[] | undefined, principal: Principal | undefined): boolean {
  if (roles === undefined) return true;
  if (!principal) return false;
  // A seat bounded by another's sight is drawn only what each of its seats is (Graview HQ feature:f-seat-bounded-by-another-seat).
  if (isBounded(principal)) return seatsOf(principal).every((seat) => seesByRole(roles, seat));
  if (isSystem(principal)) return true;
  const held = actingAs(principal).roles ?? [];
  if (roles.some((role) => held.includes(role))) return true;
  return roles.includes(VISITOR_SEAT) && isVisitorSeat(principal);
}

/**
 * THE ROLES A KIND'S OWN LIST IS DRAWN FOR (Graview HQ
 * feature:f-kind-list-roles): `pages.lists.<kind>.roles`, when it says them
 * as a list of names; everybody where unsaid. The page alone: its records
 * are the sights' to show.
 */
export function listRolesOf(pages: { readonly lists?: Readonly<Record<string, { readonly roles?: readonly string[] } | undefined>> } | undefined, kind: string): readonly string[] | undefined {
  const roles: unknown = pages?.lists?.[kind]?.roles;
  return Array.isArray(roles) && roles.every((one) => typeof one === "string") ? (roles as readonly string[]) : undefined;
}

/** Whether a seat is drawn a kind's own list — offered it on the bar and among the places, and its address lands — as `seesByRole` judges a lens. */
export function listSeenBy(pages: Parameters<typeof listRolesOf>[0], kind: string, principal: Principal | undefined): boolean {
  return seesByRole(listRolesOf(pages, kind), principal);
}

/**
 * What a seat is drawn by, said once: what `seesByRole` reads of it, so a host that hands an equal seat as a new
 * object each time is drawn the same registry, never one made again (and every view on it drawn afresh).
 */
export function roleSeatKey(principal: Principal | undefined): string {
  if (!principal) return "";
  if (principal === NO_SEAT) return "\u0000no-seat";
  if (isBounded(principal)) return seatsOf(principal).map(roleSeatKey).join("|within:");
  const acting = actingAs(principal);
  return JSON.stringify([isSystem(principal), isVisitorSeat(principal), [...(acting.roles ?? [])].sort()]);
}

const fallbacks = (fidelity: Fidelity): readonly Fidelity[] => [fidelity, ...FIDELITIES.filter((one) => one !== fidelity)];

/**
 * THE REGISTRY AS ONE SEAT IS DRAWN IT: every registration, place and home
 * said for roles the seat holds none of taken out, each cell falling back to
 * what the kind drew before. The registry itself is untouched; one where
 * nothing says roles is answered as it is. Pure: every face reads the same
 * answer.
 */
export function viewsSeenBy<S extends AnySchema, V>(registry: ViewRegistry<S, V>, principal: Principal | undefined): ViewRegistry<S, V> {
  const said = registry.registrations().some((one) => one.roles !== undefined) || (registry.homes?.() ?? []).some((one) => one.roles !== undefined);
  if (!said) return registry;
  const unseen = (one: { readonly roles?: readonly string[] } | undefined): boolean => one !== undefined && !seesByRole(one.roles, principal);
  const homes = (): readonly HomeRegistration<V>[] => (registry.homes?.() ?? []).filter((one) => !unseen(one));
  /* What a cell draws when the seat is not drawn what won it: the last registration that would have, as the registry decides. */
  const exact = (kind: string, cardinality: ViewCell["cardinality"], fidelity: Fidelity): ViewRegistration<V> | undefined =>
    [...registry.registrations()].reverse().find((one) => one.kind === kind && one.cardinality === cardinality && one.fidelity === fidelity && !one.beside && !one.hidden && !unseen(one) && registry.tidied?.(one) !== true);
  const cellOf = (kind: string, cell: ViewCell): ViewRegistration<V> | undefined => {
    for (const fidelity of fallbacks(cell.fidelity)) {
      const found = exact(kind, cell.cardinality, fidelity);
      if (found) return found;
    }
    if (cell.cardinality === "one") {
      for (const fidelity of fallbacks(cell.fidelity)) {
        const found = exact(kind, "many", fidelity);
        if (found) return found;
      }
    }
    return undefined;
  };
  const seen: ViewRegistry<S, V> = {
    ...registry,
    register(kind, cell, view, meta) {
      registry.register(kind, cell, view, meta);
      return seen;
    },
    ...(registry.home
      ? {
          home(view: V | undefined, meta?: { readonly name?: string; readonly roles?: readonly string[] }) {
            registry.home!(view, meta);
            return seen;
          },
        }
      : {}),
    ...(registry.homes ? { homes, homeView: () => homes().at(-1)?.view } : {}),
    lookup(kind, cell) {
      return registry.lookup(kind, cell) === undefined ? undefined : exact(kind, cell.cardinality, cell.fidelity)?.view;
    },
    places: () => registry.places().filter((place) => !unseen(place)),
    resolve(kind, cell, as) {
      const found = registry.resolve(kind, cell, as);
      if (!found || !unseen(found)) return found;
      // A place the seat is not drawn is not reached by its name either: the kind's own picture stands there.
      return cellOf(kind, cell);
    },
    all: () => registry.all().filter((one) => !unseen(one)),
    registrations: () => registry.registrations().filter((one) => !unseen(one)),
    kindsWithViews: () => [...new Set(seen.all().map((one) => one.kind))],
    tidied: (one) => unseen(one) || registry.tidied?.(one) === true,
  };
  return seen;
}

/** Every role an app declares: its policy's, those its grants and sights name, and each visitor form's. */
export function declaredRolesOf(app: { readonly policy?: Policy | undefined; readonly forms?: Readonly<Record<string, { readonly role?: string }>> | undefined }): readonly string[] {
  const roles = new Set<string>(app.policy ? rolesOf(app.policy) : []);
  for (const grant of app.policy?.grants ?? []) if (grant.roles !== "*") for (const role of grant.roles) roles.add(role);
  for (const sight of app.policy?.sees ?? []) if (sight.roles !== "*") for (const role of sight.roles) roles.add(role);
  for (const form of Object.values(app.forms ?? {})) if (typeof form.role === "string") roles.add(form.role);
  return [...roles];
}

/** One fault of a roles list, said as the checker says it. */
export interface PlaceRolesFinding {
  readonly severity: "error";
  readonly code: "place-roles-shape" | "place-role-undeclared";
  readonly path: string;
  readonly message: string;
  readonly fix: string;
}

/** What a roles list says wrongly, for the place or view `named` at `path`; empty where it is sound or unsaid. */
export function rolesListFindings(roles: unknown, declared: readonly string[], named: string, path: string): readonly PlaceRolesFinding[] {
  if (roles === undefined) return [];
  if (!Array.isArray(roles) || roles.length === 0 || !roles.every((one) => typeof one === "string" && one.length > 0)) {
    return [{ severity: "error", code: "place-roles-shape", path, message: `${named} says roles ${JSON.stringify(roles)}, which is not a list of role names, so it would be drawn for everybody.`, fix: `Write the roles that see it, ["${declared[0] ?? "member"}"] or ["${VISITOR_SEAT}"], or drop "roles" to draw it for everybody.` }];
  }
  return (roles as string[])
    .filter((role) => role !== VISITOR_SEAT && !declared.includes(role))
    .map((role) => ({
      severity: "error" as const,
      code: "place-role-undeclared" as const,
      path,
      message: `${named} is drawn for the role "${role}", which this app does not declare, so nobody holding it exists to see it.`,
      fix: declared.length > 0 ? `Name one of ${[...declared, VISITOR_SEAT].map((one) => `"${one}"`).join(", ")}, or declare "${role}" in the policy's roles.` : `Declare "${role}" in the policy's roles (or name "${VISITOR_SEAT}"), or drop "roles" to draw it for everybody.`,
    }));
}
