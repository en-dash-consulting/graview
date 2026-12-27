import type { KindSpec } from "./schema.js";
import { defaultLabelField } from "./compiled.js";
import { warning, type Finding } from "./findings.js";

/*
 * A KIND NOTHING NAMES ITS RECORDS BY (Graview HQ
 * feature:f-add-kind-asks-for-a-name-field): no `label`, and no field a
 * record is called by when it says none (`defaultLabelField`: a required
 * text, a `name` or a `title` first, else any string). Each of its records
 * is then shown by its id, and nobody can name one to an act or a search.
 * A warning, not a refusal: a kind may be labeled from the fields it has.
 * Said by the checked compile (`judge.ts`) and on the answer of the edit
 * that adds the kind (`edit.ts`); the edit that answers it rides in
 * `edits`, and the words say it plainly.
 */
export function kindUnnamed(kind: string, spec: KindSpec): Finding | undefined {
  if (spec.label !== undefined || defaultLabelField(spec) !== undefined) return undefined;
  // A field called `name` or `title` a record is not called by (an optional long text, a number): label the kind by it.
  const held = (["name", "title"] as const).find((name) => Object.hasOwn(spec.fields, name));
  if (held) {
    return warning(
      "kind-unnamed",
      `kinds.${kind}`,
      `${kind}'s "${held}" is not a field a record is called by, and ${kind} has no label, so each ${kind} is shown by its id and nobody can name one`,
      `say each is called by its ${held}, with the label "{${held}}"`,
      [{ op: "set-label", kind, label: `{${held}}` }],
    );
  }
  const taken = (name: string) => Object.hasOwn(spec.fields, name) || Object.hasOwn(spec.edges ?? {}, name);
  const free = (["name", "title", "label"] as const).find((name) => !taken(name));
  const first = Object.keys(spec.fields)[0];
  const edits: Record<string, unknown>[] = free ? [{ op: "add-field", kind, field: free, type: "string" }] : first ? [{ op: "set-label", kind, label: `{${first}}` }] : [];
  return warning(
    "kind-unnamed",
    `kinds.${kind}`,
    `${kind} has no name field and no label, so each ${kind} is shown by its id and nobody can name one`,
    free ? `give it a "${free}" field${first ? `, or a label made from what it has, like "{${first}}"` : ""}` : `give it a label made from what it has, like "{${first}}"`,
    edits,
  );
}
