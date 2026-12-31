import type { AnySchema } from "../schema/schema.js";
import type { GraviewApp } from "../app.js";
import { keptShapeOf } from "./port-store.js";
import { compareShapes, type PortShapeCompared } from "./shape-compare.js";

export type { PortShapeChange, PortShapeCompared } from "./shape-compare.js";

/*
 * WHAT A PORT IS WRITTEN UNDER, FROM THE DECLARATION ALONE (docs/storage-port.md,
 * D10). What the kept indexes read of a declaration — its kinds, which are
 * the people, each kind's required fields and their choices, and the fields
 * F keeps (a `where` sight's, a `unique` field's) — is kept with the port
 * the first time it is written (`SHAPE_KEY`), and `openPortStore` refuses a
 * port kept under another. `portShapeOf` says it of a declaration without a
 * port, and `comparePortShapes` says of two whether a port written under
 * the one opens under the other: as it is, once F is built again alone
 * (`rebuildFieldIndex`), or only built again from the log.
 */

/** The shape of an app's declaration as a port keeps it: the text `openPortStore` compares with the one the port was written under. */
export function portShapeOf<S extends AnySchema>(app: Pick<GraviewApp<S>, "schema" | "policy">): string {
  return keptShapeOf(app as never).said;
}

/** Whether a shape kept with a port (`written`, a shape `portShapeOf` said) opens under a declaration whose shape is `now`; each a declaration, or the shape it says. */
export function comparePortShapes<S extends AnySchema>(written: string | Pick<GraviewApp<S>, "schema" | "policy">, now: string | Pick<GraviewApp<S>, "schema" | "policy">): PortShapeCompared {
  return compareShapes(typeof written === "string" ? written : portShapeOf(written), typeof now === "string" ? now : portShapeOf(now));
}
