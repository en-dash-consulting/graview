import { rolesOf } from "../permissions/policy.js";
import type { Policy } from "../permissions/types.js";
import { VISITOR_SEAT } from "../visitor-seat.js";

/*
 * WHAT A ROLES LIST SAYS WRONGLY, as the checker, an edit and a view's host
 * say it: apart from `seen-by-role.ts`, which a page draws with, so none of
 * these sentences ride in its first chunk. On `@graview/core/view-host`.
 */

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
