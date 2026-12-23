import { documentOf } from "../../document/to-document.js";
import { siteOf } from "../../site.js";
import { isRoomsOwn, talkOfSchema } from "../../rooms/kind.js";
import type { AnySchema } from "../../schema/schema.js";
import type { CheckContext } from "./context.js";

/**
 * WHETHER THE APP SAYS SIGNED-OUT VISITORS COME IN: the host says so
 * (`CheckOptions.visitors`, an app whose link lets people in signed out),
 * or the declaration does — a site, whose visitors get its design
 * (`pages.site`), how the app is found by search, said outright
 * (`findable`), or talk that lets visitors in (`talk.visitors`). A form a
 * visitor answers is its own door, run as a visitor made for the answer.
 */
export function letsVisitorsIn<S extends AnySchema>(app: CheckContext<S>["app"], hostSays?: boolean): boolean {
  if (hostSays !== undefined) return hostSays;
  return (
    siteOf(app.pages) !== undefined ||
    (typeof app.findable === "object" && app.findable !== null) ||
    (talkOfSchema(app.schema)?.visitors ?? false) !== false
  );
}

/**
 * A GRANT TO EVERYBODY NAMES WHO IT REACHES (`everyone-grant-visitors-unsaid`).
 * `roles: "*"` is the app's members; people who came by its link — the seat
 * a host serves every signed-out visitor as, and a person signed in who is
 * not a member — run its acts only where the grant says `visitors: true`. In an app that lets visitors in, a grant to everybody
 * that says neither is asked once which it means: a warning, never a
 * failure, and none for the framework's own grants. A document's finding
 * carries the edits that say `visitors: false` on it, so a host offers it
 * in one press.
 *
 * And `visitors` said where it reaches nobody: on a grant to roles named
 * (`grant-visitors-not-everyone`), which reaches whoever holds them, or with
 * `self`, `ownEnd` or `heldIn` (`grant-visitors-on-their-own`), which hold
 * a grant to a record of the seat's own that a signed-out visitor never has.
 */
export function checkVisitorGrants<S extends AnySchema>(ctx: CheckContext<S>, hostSays?: boolean): void {
  const { app, add } = ctx;
  if (!app.policy) return;
  const document = documentOf(app);
  const at = document ? "policy.grants" : "defineApp(…).policy.grants";
  const lets = letsVisitorsIn(app, hostSays);
  for (const [i, grant] of app.policy.grants.entries()) {
    if (isRoomsOwn(grant)) continue;
    if (grant.visitors !== undefined && grant.roles !== "*") {
      add({
        severity: "warning",
        code: "grant-visitors-not-everyone",
        where: `${at}.${i}.visitors`,
        message: `A grant to ${grant.roles.map((role) => `"${role}"`).join(", ")} says visitors, which only a grant to everyone ("*") reads: it reaches whoever holds those roles, and nobody else who came by the app's link.`,
        fix: `Take visitors off it, or give the acts to everyone ("*") with visitors: true if people who came by the app's link may run them.`,
      });
      continue;
    }
    if (grant.visitors === true && (grant.self || grant.ownEnd || grant.heldIn)) {
      add({
        severity: "warning",
        code: "grant-visitors-on-their-own",
        where: `${at}.${i}.visitors`,
        message: `A grant to everyone held to ${grant.self ? "the seat's own record" : grant.ownEnd ? "the seat's own end of a link" : "a role held in a record"} says visitors: true, and a signed-out visitor has no record of their own here, so it reaches none of them.`,
        fix: "Take visitors off it, or give people who came by the app's link a grant of their own that is not held to their own record.",
      });
      continue;
    }
    // One held to the seat's own record, its own end of a link or a role it holds in a record never reaches the visitor seat: nothing to ask.
    if (!lets || grant.roles !== "*" || grant.visitors !== undefined || grant.self || grant.ownEnd || grant.heldIn) continue;
    const acts = grant.mutations === "*" ? "every act" : grant.mutations.map((name) => `"${name}"`).join(", ");
    const said = document?.policy?.grants?.[i] as Record<string, unknown> | undefined;
    add({
      severity: "warning",
      code: "everyone-grant-visitors-unsaid",
      where: `${at}.${i}`,
      message: `A grant to everyone ("*") of ${acts} reaches the app's members; people who came by its link, signed in or not, only when it says visitors: true.`,
      fix: `Say visitors: true on it if people who came by the app's link may run ${grant.mutations === "*" ? "them" : "it"} too, or visitors: false to keep it to the app's members.`,
      ...(said ? { edits: [{ op: "remove-grant", ...said }, { op: "add-grant", ...said, visitors: false }] } : {}),
    });
  }
}
