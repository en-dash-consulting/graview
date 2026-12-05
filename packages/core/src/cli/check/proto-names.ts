import { placesOf } from "../../app-places.js";
import type { AnySchema } from "../../schema/schema.js";
import type { CheckContext } from "./context.js";

const PROTO = "__proto__";

/**
 * THE ONE NAME NOTHING MAY HAVE (Graview HQ
 * feature:f-hub-kinds-named-like-object-members). `constructor`,
 * `toString` and every other name an object answers to are ordinary names
 * for a kind, a role or a place, read as such everywhere. Only `__proto__`
 * cannot be: as an object's key it is dropped or taken for the object's
 * prototype rather than kept, so it is refused, by name. A field or a
 * relation is read off the record itself, so it may not take any of them,
 * as a document's may not.
 */
export function checkProtoNames<S extends AnySchema>(ctx: CheckContext<S>): void {
  const { app, add } = ctx;
  const refuse = (what: string, where: string) =>
    add({ severity: "error", code: "proto-name", where, message: `A ${what} is named "${PROTO}", which cannot be a name: an object cannot hold it as a key like any other.`, fix: `Give the ${what} another name.` });
  for (const kind of app.schema.kinds as readonly string[]) {
    if (kind === PROTO) refuse("kind", `defineNode("${PROTO}")`);
    const shape = (app.schema.tryDefinition(kind)?.fields as { readonly shape?: Readonly<Record<string, unknown>> } | undefined)?.shape;
    const edges = (app.schema.tryDefinition(kind) as { readonly edges?: Readonly<Record<string, unknown>> } | undefined)?.edges;
    for (const [what, names, at] of [["field", Object.keys(shape ?? {}), "fields"], ["relation", Object.keys(edges ?? {}), "edges"]] as const) {
      for (const name of names) {
        if (name === PROTO) refuse(what, `defineNode("${kind}").${at}.${PROTO}`);
        // A record's fields and a kind's relations are read by name off the record, where every object already answers to these: as a document's are, they are refused.
        else if (name in Object.prototype)
          add({ severity: "error", code: "inherited-name", where: `defineNode("${kind}").${at}.${name}`, message: `A ${what} of ${kind} is named "${name}", which every object already has: a record without it would still answer to it.`, fix: `Give the ${what} another name.` });
      }
    }
  }
  const policy = app.policy;
  const roles = new Set<string>(policy?.roles ?? []);
  for (const rule of [...(policy?.grants ?? []), ...(policy?.sees ?? [])]) if (rule.roles !== "*") for (const role of rule.roles) roles.add(role);
  if (roles.has(PROTO)) refuse("role", "policy.roles");
  let places: readonly { readonly slug: string }[] = [];
  try {
    places = placesOf(app);
  } catch {
    places = [];
  }
  if (places.some((place) => place.slug === PROTO)) refuse("place", `place "${PROTO}"`);
}
