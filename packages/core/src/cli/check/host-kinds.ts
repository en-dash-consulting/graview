import { compiledAsItsHostsOwn } from "../../host/mark.js";
import type { AnySchema } from "../../schema/schema.js";
import type { GraviewApp } from "../../app.js";
import type { Finding } from "./context.js";

/*
 * KINDS THE HOST KEEPS ARE AN APP'S ONLY WHEN ITS HOST MARKED IT AS ITS OWN
 * (Graview HQ feature:f-host-backed-kinds). An app compiled here from a
 * declaration under its host's mark (`compileDocument(raw, { system, app })`) is
 * known by identity; any other — written in code, copied, rebuilt — that
 * says `host` on a kind or an act is refused, so the checker says what a
 * store and a handler do.
 */
export function checkHostKinds<S extends AnySchema>(app: GraviewApp<S>, add: (finding: Finding) => void): void {
  if (compiledAsItsHostsOwn(app)) return;
  const message = "only a declaration its host marked as its own can keep records in the host; this app is not marked";
  const fix = "keep these records in the app: drop host (and by on its acts)";
  for (const definition of app.schema.definitions) if ((definition as { host?: unknown }).host !== undefined) add({ severity: "error", code: "host-kind-not-system", where: `defineNode("${definition.kind}").host`, message, fix });
  for (const mutation of app.mutations ?? []) {
    const said = mutation as { host?: unknown; by?: unknown };
    if (said.host !== undefined || said.by !== undefined) add({ severity: "error", code: "host-kind-not-system", where: `defineMutation("${mutation.name}").host`, message, fix });
  }
}
