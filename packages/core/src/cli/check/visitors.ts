import { documentOf } from "../../document/to-document.js";
import { siteOf } from "../../site.js";
import { isRoomsOwn } from "../../rooms/kind.js";
import type { AnySchema } from "../../schema/schema.js";
import type { CheckContext } from "./context.js";

/**
 * WHETHER THE APP SAYS SIGNED-OUT VISITORS COME IN: the host says so
 * (`CheckOptions.visitors`, an app whose link lets people in signed out),
 * or the declaration does — a site, whose visitors get its design
 * (`pages.site`), or how the app is found by search, said outright
 * (`findable`).
 */
export function letsVisitorsIn<S extends AnySchema>(app: CheckContext<S>["app"], hostSays?: boolean): boolean {
  if (hostSays !== undefined) return hostSays;
  return siteOf(app.pages) !== undefined || (typeof app.findable === "object" && app.findable !== null);
}

/**
 * A GRANT TO EVERYBODY NAMES WHO IT REACHES (`everyone-grant-visitors-unsaid`).
 * `roles: "*"` is everybody signed in; the seat a host serves every
 * signed-out visitor as runs its acts only where the grant says
 * `visitors: true`. In an app that lets visitors in, a grant to everybody
 * that says neither is asked once which it means: a warning, never a
 * failure, and none for the framework's own grants.
 */
export function checkVisitorGrants<S extends AnySchema>(ctx: CheckContext<S>, hostSays?: boolean): void {
  const { app, add } = ctx;
  if (!app.policy || !letsVisitorsIn(app, hostSays)) return;
  const at = documentOf(app) ? "policy.grants" : "defineApp(…).policy.grants";
  for (const [i, grant] of app.policy.grants.entries()) {
    // One held to the seat's own record, its own end of a link or a role it holds in a record never reaches the visitor seat: nothing to ask.
    if (grant.roles !== "*" || grant.visitors !== undefined || grant.self || grant.ownEnd || grant.heldIn || isRoomsOwn(grant)) continue;
    const acts = grant.mutations === "*" ? "every act" : grant.mutations.map((name) => `"${name}"`).join(", ");
    add({
      severity: "warning",
      code: "everyone-grant-visitors-unsaid",
      where: `${at}.${i}`,
      message: `A grant to everyone ("*") of ${acts} reaches everybody signed in, and not signed-out visitors on the app's link.`,
      fix: `Say visitors: true on it if signed-out visitors may run ${grant.mutations === "*" ? "them" : "it"} too, or visitors: false to keep it to people signed in.`,
    });
  }
}
