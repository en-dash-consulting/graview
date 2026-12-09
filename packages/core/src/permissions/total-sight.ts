import { isPlaceless } from "../rooms/kind.js";
import type { AnySchema } from "../schema/schema.js";
import type { Policy } from "./types.js";

/**
 * WHETHER EVERY MEMBER OF THE APP SEES EVERY RECORD AND EVERY FIELD OF IT:
 * no sight is declared, or every kind is seen by everybody, whole. A sight
 * that keeps fields (`hide`, or a `fields` list) shows a kind in part, so a
 * kind only such a sight gives everybody is not seen whole: a view run for
 * a seat that sees those fields could write them where the others read.
 *
 * Where it is not, a worker view's act from its own code is refused, and
 * applies only from a press the host saw (`@graview/guest`'s
 * `sightIsTotal`, which asks this). A change to the app that makes it not
 * so says each kept view that acts from its code (`editDocument`'s
 * `notices`).
 */
export function everyKindSeenWhole(app: { readonly schema: AnySchema; readonly policy?: Policy | undefined }): boolean {
  const sees = app.policy?.sees ?? [];
  if (sees.length === 0) return true;
  const whole = (sight: (typeof sees)[number]) => sight.fields === undefined && (sight.hide?.length ?? 0) === 0;
  // The framework's own kinds (a room's messages, a conversation with the AI) are never a view's to write.
  return (app.schema.kinds as readonly string[])
    .filter((kind) => !isPlaceless(app.schema.tryDefinition(kind)))
    .every((kind) => sees.some((sight) => sight.roles === "*" && !sight.own && !sight.via && sight.where === undefined && sight.unless === undefined && sight.follows === undefined && sight.mine === undefined && whole(sight) && sight.kinds.includes(kind)));
}

/**
 * WHETHER A WORKER VIEW'S SCRIPT ASKS FOR AN ACT FROM ITS OWN CODE:
 * `graview.act(…)`, or `act(…)` taken from the `graview` global. A press
 * bound with `data-act` is the host's, and is not one. Read from the text,
 * so a view is judged before it is drawn.
 */
export function actsFromCode(source: string): boolean {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:\\])\/\/.*$/gm, "$1");
  if (/\bgraview\s*(?:\?\.|\.)\s*act\s*\(/.test(code)) return true;
  // `const { act } = graview`, then `act(…)`.
  return /\{[^{}]*\bact\b[^{}]*\}\s*=\s*graview\b/.test(code) && /(?<![\w$.])act\s*\(/.test(code);
}
