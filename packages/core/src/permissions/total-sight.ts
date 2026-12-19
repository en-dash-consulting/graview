import { isPlaceless } from "../rooms/kind.js";
import { linkedRelations } from "../schema/linked.js";
import type { AnySchema } from "../schema/schema.js";
import type { Policy } from "./types.js";
import { scopedSight } from "./sight.js";

/**
 * WHETHER EVERY MEMBER OF THE APP SEES EVERY RECORD AND EVERY FIELD OF IT:
 * no sight is declared, or every kind is seen by everybody, whole. A sight
 * that keeps fields (`hide`, or a `fields` list) shows a kind in part, so a
 * kind only such a sight gives everybody is not seen whole.
 *
 * Nor is a record another party answers for, seat by seat: an app with a
 * relation to another app's records, or with a kind its host keeps, reads
 * those as whoever is looking, so its sight is not total, whatever its own
 * policy says. A computed value that walks such a link is read the same way.
 *
 * Where it is not, a worker view's act from its own code is refused, and
 * applies only from a press the host saw, and a frame view's is confirmed by
 * the person in the host's own dialog (`@graview/guest`'s `sightIsTotal`,
 * which asks this). A change to the app that makes it not
 * so says each kept view that acts from its code (`editDocument`'s
 * `notices`).
 */
export function everyKindSeenWhole(app: { readonly schema: AnySchema; readonly policy?: Policy | undefined }): boolean {
  if (app.schema.definitions.some((definition) => !isPlaceless(definition) && readAsTheSeat(definition))) return false;
  const sees = app.policy?.sees ?? [];
  if (sees.length === 0) return true;
  const whole = (sight: (typeof sees)[number]) => sight.fields === undefined && (sight.hide?.length ?? 0) === 0;
  // The framework's own kinds (a room's messages, a conversation with the AI) are never a view's to write.
  return (app.schema.kinds as readonly string[])
    .filter((kind) => !isPlaceless(app.schema.tryDefinition(kind)))
    .every((kind) => sees.some((sight) => sight.roles === "*" && !scopedSight(sight) && whole(sight) && sight.kinds.includes(kind)));
}

/** Whether a kind's records hold what is answered for whoever is looking: kept by the host, or linked in another app. */
const readAsTheSeat = (definition: unknown): boolean => (definition as { readonly host?: unknown }).host !== undefined || linkedRelations(definition as never).size > 0;
