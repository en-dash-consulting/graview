import { documentOf } from "../../document/to-document.js";
import { findableFindings, findableShapeFindings } from "../../findable.js";
import type { AnySchema } from "../../schema/schema.js";
import type { CheckContext } from "./context.js";

/**
 * HOW AN APP IS FOUND, HELD TO THE DECLARATION (Graview HQ
 * feature:f-app-found-by-search-and-ai): `defineApp({ findable })` is asked
 * what a document's `findable` is asked, in the same words and codes
 * (`findable-kind`, `findable-place`, `findable-property`, `findable-field`,
 * `findable-answer`, `findable-long`). A document's are judged with its own
 * sentences, at its own paths (`compileDocument`), so an app compiled from
 * one is not asked twice.
 */
export function checkFindable<S extends AnySchema>(ctx: CheckContext<S>): void {
  const { app, add } = ctx;
  if (!app.findable || documentOf(app)) return;
  // Its shape first, as a document's is: a type or a key the framework does not know is said, never read.
  const shape = findableShapeFindings(app.findable, "defineApp(…).findable");
  for (const finding of shape) add({ severity: "error", code: "findable-shape", where: finding.path, message: finding.message, fix: finding.fix ?? "See findable in the graview-ship skill: title, description, ai, hide and kinds." });
  if (shape.length > 0) return;
  for (const finding of findableFindings(app.findable, app)) {
    add({ severity: finding.severity, code: finding.code, where: `defineApp(…).findable.${finding.at}`, message: finding.message, fix: finding.fix });
  }
}
