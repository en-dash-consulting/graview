import type { KindSpec } from "./schema.js";
import { defaultLabelField } from "./compiled.js";
import { warning, type Finding } from "./findings.js";

/*
 * A KIND NOTHING NAMES ITS RECORDS BY (Graview HQ
 * feature:f-add-kind-asks-for-a-name-field): no `label`, and no field a
 * record is called by when it says none (`defaultLabelField`: a `name` or a
 * `title`, else the first required text). Each of its records is then shown
 * by its id, and nobody can name one to an act or a search. A warning, not
 * a refusal: a kind may be labeled from the fields it has. Said by the
 * checked compile (`judge.ts`) and on the answer of the edit that adds the
 * kind (`edit.ts`).
 */
export function kindUnnamed(kind: string, spec: KindSpec): Finding | undefined {
  if (spec.label !== undefined || defaultLabelField(spec) !== undefined) return undefined;
  const first = Object.keys(spec.fields)[0];
  const label = first ? ` — or label it by what it has: {"op": "set-label", "kind": "${kind}", "label": "{${first}}"}` : "";
  return warning(
    "kind-unnamed",
    `kinds.${kind}`,
    `${kind} has no name field and no label, so each ${kind} is shown by its id and nobody can name one`,
    `give it a name: {"op": "add-field", "kind": "${kind}", "field": "name", "type": "text", "required": true}${label}`,
    [{ op: "add-field", kind, field: "name", type: "text", required: true }],
  );
}
