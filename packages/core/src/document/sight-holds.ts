import type { FieldSpec } from "./schema.js";

/*
 * WHETHER A FIELD CAN HOLD A VALUE A SIGHT NAMES: read by the checker
 * (`sight-conditions.ts`) and by the compile a page runs, which refuses an
 * `unless` naming a value its field never holds (`sightsThatShowMore`).
 */
/** Whether a field of this spec can hold the value. */
export function holds(spec: FieldSpec, value: unknown): boolean {
  switch (spec.type) {
    case "boolean":
      return typeof value === "boolean";
    case "number":
    case "integer":
    case "duration":
      return typeof value === "number";
    case "enum":
      return typeof value === "string" && (spec.options ?? []).includes(value);
    case "list":
    case "image":
    case "video":
    case "file":
    case "place":
      return false;
    default:
      return typeof value === "string";
  }
}
