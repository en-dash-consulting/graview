import { fieldOf } from "../../document/field-spec.js";
import { UNIQUE_TYPES } from "../../document/schema.js";
import type { AnySchema } from "../../schema/schema.js";
import { uniqueFieldsOf } from "../../unique.js";
import type { CheckContext } from "./context.js";

/*
 * A FIELD HELD UNIQUE (docs/larger-apps.md, D11): it names one of the
 * kind's own fields, and one that holds a single text, number or date — a
 * list, a choice of several, a yes or no, a file or a place has no one value
 * to hold alone. Records that already share a value are the stored data's
 * to say (`unique-shared`, `validateGraph`), and a migration's preview says
 * them too: the checker reads the declaration, not the records.
 */
export function checkUniqueFields<S extends AnySchema>(ctx: CheckContext<S>): void {
  const { app, add } = ctx;
  for (const definition of app.schema.definitions) {
    const shape = definition.fields.shape as Record<string, unknown>;
    const declared = Object.keys((definition as { readonly unique?: Readonly<Record<string, unknown>> }).unique ?? {});
    const read = new Set(uniqueFieldsOf(definition as never).map((one) => one.field));
    for (const field of declared) {
      const where = `defineNode("${definition.kind}").unique.${field}`;
      if (!read.has(field)) {
        add({ severity: "error", code: "unique-shape", where, message: `Says "${field}" is unique with neither true nor { asWritten: true }.`, fix: `Write { ${field}: true } to compare it as a name, or { ${field}: { asWritten: true } } to compare it as written.` });
        continue;
      }
      if (!Object.hasOwn(shape, field) || field === "id" || field === "kind") {
        add({ severity: "error", code: "unique-unknown-field", where, message: `Holds "${field}" unique, which is not in this kind's fields.`, fix: `Point it at one of: ${Object.keys(shape).filter((name) => name !== "id" && name !== "kind").join(", ")}.` });
        continue;
      }
      const spec = fieldOf(shape[field]);
      if ("spec" in spec && (UNIQUE_TYPES as readonly string[]).includes(spec.spec.type) && !spec.spec.multiple) continue;
      add({
        severity: "error",
        code: "unique-not-one-value",
        where,
        message: `Holds "${field}" unique, and it is ${"spec" in spec ? (spec.spec.multiple ? "a choice of several" : `a ${spec.spec.type}`) : "a field of no one text, number or date"}: only a field that holds one text, number or date can be unique.`,
        fix: `Hold another field unique, or drop "${field}" from unique.`,
      });
    }
  }
}
