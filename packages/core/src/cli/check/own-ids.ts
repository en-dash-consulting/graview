import { scopedSight } from "../../permissions/sight.js";
import { onPublish } from "../../publish.js";
import { heldRefKinds } from "../../mutations/node-ref.js";
import { isPlaceless } from "../../rooms/kind.js";
import type { Sight } from "../../permissions/types.js";
import type { AnySchema } from "../../schema/schema.js";
import type { CheckContext } from "./context.js";

/*
 * AN ACT THAT TAKES THE ID OF THE RECORD IT MAKES AS AN ARGUMENT OF ITS OWN
 * (`input: z.object({ id: z.string(), … })` and `ctx.addNode({ id: args.id
 * })`), run by a role that does not see every record. Such a seat may make
 * a record only under an id the act mints (`ctx.freshId`) or one of its
 * own, ending in its mark, as an id it asks for beside the act's arguments
 * is held to; any other is refused, whatever holds it. A warning, never an
 * error: the role may be meant to pass only its own ids. Leaving `id` out of
 * the input lets the framework take one (`takesAnId`), minted for each seat.
 */

/** Whether a sight shows every record of `kind` to `role`: none of the kind kept by whose it is, a relation or a test (a field kept is no record kept). */
const showsWhole = (sight: Sight, role: string, kind: string): boolean =>
  sight.kinds.includes(kind) && (sight.roles === "*" || sight.roles.includes(role)) && !sight.own && !sight.via && !scopedSight(sight);

export function checkOwnIds<S extends AnySchema>(ctx: CheckContext<S>): void {
  const { app, add } = ctx;
  const sees = (app.policy?.sees ?? []) as readonly Sight[];
  // A reader of an app that publishes is served what was published, never every record at the head.
  const publishing = onPublish(app.publishing) ? app.publishing : undefined;
  if (!app.policy || (sees.length === 0 && !publishing)) return;
  const kinds = (app.schema.kinds as readonly string[]).filter((kind) => !isPlaceless(app.schema.tryDefinition(kind) as never));
  const limited = (role: string) => (publishing !== undefined && !publishing.working.includes(role)) || (sees.length > 0 && kinds.some((kind) => !sees.some((sight) => showsWhole(sight, role, kind))));
  const named = new Set<string>();
  for (const grant of app.policy.grants) for (const role of grant.roles === "*" ? [] : grant.roles) named.add(role);
  for (const mutation of ctx.declaredMutations) {
    if (!mutation.creates?.length) continue;
    const shape = (mutation.input as { shape?: Record<string, unknown> }).shape;
    // An `id` that names the record the act is on (a document's act: `SUBJECT_ARG`) is no id it makes.
    if (!shape || !("id" in shape) || mutation.subject?.arg === "id" || heldRefKinds(shape["id"]) !== undefined) continue;
    const roles = new Set<string>();
    for (const grant of app.policy.grants) {
      if (grant.mutations !== "*" && !grant.mutations.includes(mutation.name)) continue;
      // A grant to everyone reaches each named role, and a member who holds none ("").
      for (const role of grant.roles === "*" ? [...named, ""] : grant.roles) if (limited(role)) roles.add(role);
    }
    if (roles.size === 0) continue;
    const who = [...roles].sort().map((role) => (role === "" ? "a member with no role" : `"${role}"`)).join(", ");
    add({
      severity: "warning",
      code: "act-takes-its-records-id",
      where: `defineMutation("${mutation.name}").input.id`,
      message: `"${mutation.name}" takes the id of the ${mutation.creates.join(" or ")} it makes as an argument of its own, and ${who} may run it without seeing every record: they may make one only under an id that ends in their own mark and no record holds or held, and any other is refused. An act that makes a record under an id it works out itself, not minted by ctx.freshId, is held to the same.`,
      fix: `Take id out of "${mutation.name}"'s input and make the record under ctx.freshId(label, kind): a caller may still ask for an id beside the act's arguments, held to what it may see.`,
    });
  }
}
