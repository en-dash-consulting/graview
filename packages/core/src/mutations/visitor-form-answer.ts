import type { GraviewApp } from "../app.js";
import type { AnySchema } from "../schema/schema.js";
import type { Store } from "../store.js";
import type { VisitorFormAnswer } from "../visitor-form-shape.js";
import { failureWords } from "./words.js";
import { formArgs, type FormField } from "./form.js";
import type { AnyMutationDefinition, MutationCall } from "./types.js";
import { formReceived, formVisitor, visitorForm, type VisitorForm } from "./visitor-form.js";

/** The longest one answer may be, as JSON. */
export const MOST_FORM_BYTES = 64_000;

const holdsFile = (field: FormField): boolean => {
  switch (field.control) {
    case "file":
      return true;
    case "group":
      return field.fields.some(holdsFile);
    case "variant":
      return field.options.some((option) => option.fields.some(holdsFile));
    case "list":
      return holdsFile(field.item);
    default:
      return false;
  }
};

/** One value as a form's field gives it — words, an empty box, a box ticked — read as what the act takes. What is no words is sent as it is. */
function read(field: FormField, value: unknown): unknown {
  if (value === null || (typeof value === "string" && value.trim() === "")) return undefined;
  if (field.control === "boolean" && typeof value === "string") return value === "on" || value === "true" ? true : value === "false" ? false : value;
  if (field.control === "number" && typeof value === "string") return Number.isFinite(Number(value)) ? Number(value) : value;
  if (field.control === "choice" && field.multiple && typeof value === "string") return [value];
  return value;
}

/**
 * A VISITOR'S ANSWER, AS THE ACT ITS FORM RUNS (HQ
 * feature:f-frame-view-window-open-form-file): the values by the form's
 * fields, as a page's own `FormData` gives them, or why they are none, in a
 * sentence. Only the fields the form asks for are taken; a name it does not
 * ask for is refused rather than dropped, and so is a file, which is put on
 * the form's own page. The store judges the rest, as it judges the page's.
 */
export function visitorFormCall<S extends AnySchema>(
  app: GraviewApp<S>,
  name: string,
  values: unknown,
  mutations?: readonly AnyMutationDefinition<S>[],
): { readonly ok: true; readonly form: VisitorForm<S>; readonly call: MutationCall } | { readonly ok: false; readonly sentence: string } {
  const form = Object.hasOwn(app.forms ?? {}, name) ? visitorForm(app, name, mutations ?? app.mutations ?? []) : undefined;
  if (!form) return { ok: false, sentence: "There is no form here by that name." };
  if (typeof values !== "object" || values === null || Array.isArray(values)) return { ok: false, sentence: `“${form.title}” is sent as its fields, by name.` };
  let length: number;
  try {
    length = JSON.stringify(values).length;
  } catch {
    return { ok: false, sentence: `“${form.title}” was sent something that is no plain value.` };
  }
  if (length > MOST_FORM_BYTES) return { ok: false, sentence: `“${form.title}” was sent more than it takes.` };
  const given: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values)) {
    const field = form.fields.find((one) => one.name === key);
    if (!field) return { ok: false, sentence: `“${form.title}” does not ask for “${key.slice(0, 60)}”.` };
    const said = read(field, value);
    if (said === undefined) continue;
    if (holdsFile(field)) return { ok: false, sentence: `A file for “${form.title}” is added on its own page.` };
    given[key] = said;
  }
  const args = Object.fromEntries(Object.entries(formArgs(form.fields, given)).filter(([, value]) => value !== undefined));
  return { ok: true, form, call: { name: form.act.name, args } as MutationCall };
}

/**
 * ONE ANSWER, TAKEN, over a store the page itself holds: the act run as a
 * visitor minted for it (`id`, `"form:<token>"`), as the form's own page
 * runs it, and answered in that page's words. A host that serves its store
 * runs it there (`remoteForms`, `@graview/ship/browser`).
 */
export function runVisitorForm<S extends AnySchema>(options: { readonly app: GraviewApp<S>; readonly store: Store<S>; readonly form: string; readonly values: unknown; readonly id: string; readonly view?: string }): VisitorFormAnswer {
  const { app, store } = options;
  const mutations = store.allMutations() as readonly AnyMutationDefinition<S>[];
  const asked = visitorFormCall(app, options.form, options.values, mutations);
  if (!asked.ok) return asked;
  try {
    store.apply(asked.call as never, { author: formVisitor(app, options.form, options.id), ...(options.view ? { via: `view:${options.view}` } : {}) });
    return { ok: true, ...formReceived(asked.form) };
  } catch (error) {
    return { ok: false, sentence: failureWords(store.schema as never, mutations as never, error) };
  }
}
