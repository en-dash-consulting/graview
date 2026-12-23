import { formReceived, formVisitor, visitorForm, visitorFormCall, type FormField } from "@graview/core/forms";
import type { AnySchema, GraviewApp, Principal, Store, VisitorFormAnswer } from "@graview/core";
import { failureWords } from "@graview/core/words";

/*
 * A VISITOR FORM, ANSWERED ONCE AND NOT KEPT (HQ
 * feature:f-frame-view-window-open-form-file): the answer a check gives a
 * form a view sends, judged as the host judges a person's and rehearsed
 * over the seed as a visitor, with nothing written.
 */

/** A value a person might give a form's field, or undefined where the check has none. */
function sample(field: FormField, store: Store<AnySchema>, visitor: Principal): unknown {
  switch (field.control) {
    case "text":
      return field.holds === "duration" ? "30m" : field.holds === "phone" ? "+1 555 123 4567" : "Sample";
    case "date":
      return field.time ? `2030-01-02T09:00${field.instant ? ":00Z" : ""}` : "2030-01-02";
    case "time":
      return "09:00";
    case "number":
      return Math.max(field.min ?? 1, Math.min(1, field.max ?? 1));
    case "boolean":
      return true;
    case "choice":
      return field.multiple ? field.options?.slice(0, 1) : field.options?.[0];
    case "node":
      return field.kinds.flatMap((kind) => store.seenBy(visitor).graph.nodesOfKind(kind as never).map((node) => (node as { id: string }).id))[0];
    default:
      return undefined;
  }
}

/** One answer to the form, judged and rehearsed as its page's would be. */
export function rehearseForm(app: GraviewApp, store: Store<AnySchema>, form: string, values: unknown, view: string): VisitorFormAnswer {
  const mutations = store.allMutations() as never;
  const asked = visitorFormCall(app, form, values, mutations);
  if (!asked.ok) return asked;
  try {
    store.previewAll([asked.call], { author: formVisitor(app, form, "form:graview-view-check"), via: `view:${view}` });
    return { ok: true, ...formReceived(asked.form) };
  } catch (error) {
    return { ok: false, sentence: failureWords(store.schema, mutations, error) };
  }
}

/** What a person might answer the form with, by its fields. */
export function sampleAnswer(app: GraviewApp, store: Store<AnySchema>, form: string): Readonly<Record<string, unknown>> {
  const asked = Object.hasOwn(app.forms ?? {}, form) ? visitorForm(app, form, store.allMutations() as never) : undefined;
  if (!asked) return {};
  const visitor = formVisitor(app, form, "form:graview-view-check");
  return Object.fromEntries(asked.fields.flatMap((field) => ((value) => (value === undefined ? [] : [[field.name, value]]))(sample(field, store, visitor))));
}
